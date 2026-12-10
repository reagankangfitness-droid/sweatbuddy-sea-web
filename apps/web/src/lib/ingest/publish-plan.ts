// Pure decision logic: given what a post says and what is already on the schedule,
// work out which session rows to create, update or retire. No database or network here.

import { WEEKDAYS } from '@/lib/weekly-sessions'
import type { ExtractedCancellation, ExtractedEvent } from './extract-events'

export interface ExistingSession {
  id: string
  communitySlug: string
  kind: string
  status: string
  weekday: string | null
  eventDate: string | null
  startTime: string | null
  targetId: string | null
  sourceUrl: string | null
  createdBy: string
}

export interface SessionDraft {
  communitySlug: string
  kind: 'ONE_OFF' | 'CANCELLATION'
  status: 'LIVE' | 'DRAFT'
  eventDate: string
  startTime: string | null
  endTime: string | null
  title: string
  place: string
  note: string | null
  targetId: string | null
  sourceUrl: string
  reason: string
  hostName?: string | null
  category?: string | null
}

/** Sessions from organisers that are not listed communities all share this slug. */
export const UNLISTED_SLUG = 'unlisted'


export interface PublishPlan {
  create: SessionDraft[]
  update: { id: string; data: SessionDraft }[]
  archive: string[] // session ids to retire
  skipped: string[] // human-readable reasons, kept for the run report
}

const clip = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1)}…` : value)

export function weekdayOf(date: string): string {
  return WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]
}

function eventNote(event: ExtractedEvent): string | null {
  const parts = [event.note?.trim(), event.signupUrl ? `Sign up: ${event.signupUrl.trim()}` : null].filter(Boolean)
  return parts.length ? clip(parts.join(' · '), 300) : null
}

/**
 * @param existing every session row for this community, any status
 * @param today    Singapore date YYYY-MM-DD; events before it are ignored
 */
export function planPublish(args: {
  communitySlug: string
  postUrl: string
  events: ExtractedEvent[]
  cancellations: ExtractedCancellation[]
  existing: ExistingSession[]
  today: string
  /** Extra columns for every row this call writes (organiser name and category for unlisted hosts). */
  extra?: { hostName?: string | null; category?: string | null }
  /** Overrides the "Read from ..." line shown to the admin. */
  reason?: string
}): PublishPlan {
  const { communitySlug, postUrl, existing, today } = args
  const plan: PublishPlan = { create: [], update: [], archive: [], skipped: [] }
  const active = (s: ExistingSession) => s.status === 'LIVE' || s.status === 'DRAFT'

  // Rows this same post produced on an earlier run. An edited post updates them in place.
  const mine = existing.filter(
    (s) => s.sourceUrl === postUrl && s.createdBy === 'agent' && s.kind === 'ONE_OFF' && active(s),
  )
  const claimed = new Set<string>()

  const upcoming = args.events.filter((event) => {
    if (event.eventDate >= today) return true
    plan.skipped.push(`"${event.title}" on ${event.eventDate} has already happened`)
    return false
  })

  for (const event of upcoming) {
    if (!event.startTime) {
      plan.skipped.push(`"${event.title}" on ${event.eventDate} has no start time in the post`)
      continue
    }
    const draft: SessionDraft = {
      communitySlug,
      kind: 'ONE_OFF',
      // Auto-publish, except where the model itself was unsure of the details.
      status: event.confidence === 'low' ? 'DRAFT' : 'LIVE',
      eventDate: event.eventDate,
      startTime: event.startTime,
      endTime: event.endTime,
      title: clip(event.title.trim(), 200),
      place: clip(event.place.trim(), 300),
      note: eventNote(event),
      targetId: null,
      sourceUrl: postUrl,
      reason: args.reason ?? `Read from ${postUrl} (confidence: ${event.confidence})`,
      ...args.extra,
    }

    const sameSlot = (s: ExistingSession) => s.eventDate === event.eventDate && s.startTime === event.startTime
    const exact = mine.find((s) => !claimed.has(s.id) && sameSlot(s))
    // One row before and one event now: the organiser changed the date or time.
    const moved = !exact && mine.length === 1 && upcoming.length === 1 && !claimed.has(mine[0].id) ? mine[0] : null
    const previous = exact ?? moved
    if (previous) {
      claimed.add(previous.id)
      // Keep an admin's approval of a draft, and never demote a row that is already live.
      plan.update.push({ id: previous.id, data: { ...draft, status: previous.status === 'LIVE' ? 'LIVE' : draft.status } })
      continue
    }

    // Someone else already listed this slot (an admin, another post, or a rejected draft).
    const taken = existing.find((s) => s.kind === 'ONE_OFF' && sameSlot(s) && !mine.includes(s))
    if (taken) {
      plan.skipped.push(`"${event.title}" on ${event.eventDate} ${event.startTime} is already listed (${taken.status.toLowerCase()})`)
      continue
    }
    // The weekly schedule already shows this session; a one-off would double it up.
    const weekly = existing.find(
      (s) =>
        s.kind === 'RECURRING' &&
        s.status === 'LIVE' &&
        s.weekday === weekdayOf(event.eventDate) &&
        s.startTime === event.startTime,
    )
    if (weekly) {
      plan.skipped.push(`"${event.title}" matches the weekly ${weekly.weekday} ${weekly.startTime} session`)
      continue
    }
    plan.create.push(draft)
  }

  // Events the post no longer mentions.
  for (const stale of mine) {
    if (!claimed.has(stale.id) && (stale.eventDate ?? '') >= today) plan.archive.push(stale.id)
  }

  for (const cancellation of args.cancellations) {
    if (cancellation.eventDate < today) continue
    const timeMatches = (s: ExistingSession) => !cancellation.startTime || s.startTime === cancellation.startTime

    const oneOffs = existing.filter(
      (s) =>
        s.kind === 'ONE_OFF' &&
        active(s) &&
        s.createdBy === 'agent' &&
        s.eventDate === cancellation.eventDate &&
        timeMatches(s) &&
        !claimed.has(s.id),
    )
    for (const session of oneOffs) if (!plan.archive.includes(session.id)) plan.archive.push(session.id)

    const weekly = existing.filter(
      (s) =>
        s.kind === 'RECURRING' && s.status === 'LIVE' && s.weekday === weekdayOf(cancellation.eventDate) && timeMatches(s),
    )
    if (weekly.length === 1) {
      const target = weekly[0]
      // Any earlier cancellation of this slot counts, including one an admin rejected.
      const already = existing.some(
        (s) => s.kind === 'CANCELLATION' && s.targetId === target.id && s.eventDate === cancellation.eventDate,
      )
      if (!already) {
        plan.create.push({
          communitySlug,
          kind: 'CANCELLATION',
          status: 'LIVE',
          eventDate: cancellation.eventDate,
          startTime: target.startTime,
          endTime: null,
          title: 'Cancelled',
          place: '',
          note: clip(cancellation.reason.trim(), 300) || null,
          targetId: target.id,
          sourceUrl: postUrl,
          reason: `Cancellation read from ${postUrl}`,
        })
      }
    } else if (weekly.length > 1) {
      plan.skipped.push(`Cancellation on ${cancellation.eventDate} matches ${weekly.length} weekly sessions; left for review`)
    } else if (oneOffs.length === 0) {
      plan.skipped.push(`Cancellation on ${cancellation.eventDate} matches nothing on the schedule`)
    }
  }

  return plan
}
