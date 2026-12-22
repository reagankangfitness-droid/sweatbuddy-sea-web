// Pure decision logic: given what a post says and what is already on the schedule,
// work out which session rows to create, update or retire. No database or network here.

import { WEEKDAYS } from '@/lib/weekly-sessions'
import { timeConflict } from '@/lib/curation-checks'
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

// Re-check ownership at write time in case a curator acted after the import read its snapshot.
export const mutableImport = { createdBy: 'agent', status: { in: ['LIVE', 'DRAFT'] } }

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

  // A proposed change and its published original can share both a source and a slot.
  // Never treat a pending change as a second event on the next import.
  const sourceRows = existing.filter((s) => s.sourceUrl === postUrl && s.kind === 'ONE_OFF')
  const reserved = sourceRows.filter(
    (s) =>
      s.status !== 'ARCHIVED' &&
      (s.createdBy === 'curator' || s.status === 'HELD' || s.status === 'REJECTED' || (s.status === 'DRAFT' && s.targetId)),
  )
  const imported = sourceRows.filter((s) => s.createdBy === 'agent' && active(s))
  const mine = imported.filter((s) => !reserved.includes(s))
  const pending = new Set(
    existing
      .filter((s) => s.kind === 'ONE_OFF' && s.targetId && ['DRAFT', 'HELD', 'REJECTED'].includes(s.status))
      .map((s) => s.targetId),
  )
  const claimed = new Set<string>()

  const upcoming = args.events.filter((event) => {
    if (event.eventDate >= today) return true
    plan.skipped.push(`"${event.title}" on ${event.eventDate} has already happened`)
    return false
  })
  const slot = (s: Pick<ExistingSession, 'eventDate' | 'startTime'>) => `${s.eventDate}T${s.startTime}`
  // A post may carry several events. Only link a moved, conflicting reading if
  // every other event still matches its original slot.
  const oldSlots = new Set(mine.map(slot))
  const incomingSlots = new Set(upcoming.map(slot))
  const unmatched = mine.filter((s) => !incomingSlots.has(slot(s)))
  const newSlots = [...incomingSlots].filter((key) => !oldSlots.has(key))
  let uncertainMove = false

  for (const event of upcoming) {
    if (!event.startTime) {
      plan.skipped.push(`"${event.title}" on ${event.eventDate} has no start time in the post`)
      continue
    }
    const conflict = timeConflict(event.title, event.startTime)
    const draft: SessionDraft = {
      communitySlug,
      kind: 'ONE_OFF',
      status: conflict || event.confidence === 'low' ? 'DRAFT' : 'LIVE',
      eventDate: event.eventDate,
      startTime: event.startTime,
      endTime: event.endTime,
      title: clip(event.title.trim(), 200),
      place: clip(event.place.trim(), 300),
      note: eventNote(event),
      targetId: null,
      sourceUrl: postUrl,
      reason: conflict
        ? 'The start time in the title disagrees with the schedule. Confirm the correct time with the organiser.'
        : args.reason ?? `Read from ${postUrl} (confidence: ${event.confidence})`,
      ...args.extra,
    }

    const sameSlot = (s: Pick<ExistingSession, 'eventDate' | 'startTime'>) => slot(s) === slot(event)
    if (plan.create.some(sameSlot) || plan.update.some((change) => sameSlot(change.data))) continue
    const exact = mine.find((s) => !claimed.has(s.id) && sameSlot(s))
    const canLinkMove = conflict || (mine.length === 1 && upcoming.length === 1)
    const moved = canLinkMove && unmatched.length === 1 && newSlots.length === 1 ? unmatched[0] : null
    const previous = exact ?? moved
    if (conflict && previous?.status !== 'LIVE') uncertainMove = true
    // A time change cannot bypass an earlier review. In a multi-event post, keep
    // unrelated, identifiable slots editable without guessing which event moved.
    if (reserved.some(sameSlot) || (!exact && reserved.length > 0) || (previous && pending.has(previous.id))) {
      if (previous) claimed.add(previous.id)
      plan.skipped.push(`"${event.title}" has an existing review for this source`)
      continue
    }
    if (previous) {
      claimed.add(previous.id)
      if (conflict && previous.status === 'LIVE') {
        plan.create.push({ ...draft, targetId: previous.id })
        continue
      }
      // A low confidence reading alone should not demote a live event.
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

  // Retire dropped events, but never guess which live event an ambiguous edit replaced.
  for (const stale of imported) {
    if (upcoming.length && (pending.has(stale.id) || reserved.includes(stale))) continue
    if (uncertainMove && stale.status === 'LIVE') continue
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
