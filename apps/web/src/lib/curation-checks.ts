import type { CurationSession, ReviewFlag } from './curation-types'
import { curationBar, hostRuleKey } from './ingest/curation-bar'
import {
  formatSessionTime,
  isValidDate,
  isValidTime,
  SG_HOLIDAYS,
  sgToday,
  WEEKDAYS,
} from './weekly-sessions'

/** A source is a link for an editor to inspect. Its presence is not proof of verification. */
export function safeSourceUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string' || !/^https?:\/\/[^/\s\\]/i.test(raw.trim())) return null
  try {
    const url = new URL(raw.trim())
    return url.hostname && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

// With a shared suffix ("5–7pm") use the first hour. Do not guess across noon ("11–1pm").
function titleTime(title: string): string | null {
  const twelve = title.match(
    /\b(?:(1[0-2]|0?[1-9])(?:[:.]([0-5]\d))?\s*(?:[-–—]|to)\s*)?(1[0-2]|0?[1-9])(?:[:.]([0-5]\d))?\s*([ap])\.?m\b/i,
  )
  if (twelve) {
    const [, first, minutes, last, endMinutes, suffix] = twelve
    if (first && Number(first) % 12 > Number(last) % 12) return null
    const hour = (Number(first || last) % 12) + (suffix.toLowerCase() === 'p' ? 12 : 0)
    return String(hour).padStart(2, '0') + ':' + ((first ? minutes : endMinutes) || '00')
  }
  const clock = title.match(/\b([01]\d|2[0-3]):[0-5]\d\b(?!\s*(?:\/|min|pace|per\b|km\b))/i)
  return clock?.[0] ?? null
}

export function timeConflict(title: string, startTime: string | null): boolean {
  const time = titleTime(title)
  return !!time && isValidTime(startTime) && time !== startTime
}

const validDay = (day: string | null): day is string =>
  isValidDate(day) && new Date(day).toISOString().slice(0, 10) === day
const weekday = (date: string) => WEEKDAYS[new Date(date).getUTCDay()]
const sameHost = (a: CurationSession, b: CurationSession) =>
  a.communitySlug === b.communitySlug &&
  (a.communitySlug !== 'unlisted' ||
    (!!a.hostName && !!b.hostName && hostRuleKey(a.hostName) === hostRuleKey(b.hostName)))

function occursOn(s: CurationSession, date: string, live: CurationSession[]) {
  if (s.kind !== 'RECURRING') return s.eventDate === date
  return (
    s.weekday === weekday(date) &&
    (!s.pausedUntil || date >= s.pausedUntil) &&
    !live.some((c) => c.kind === 'CANCELLATION' && c.targetId === s.id && c.eventDate === date)
  )
}

function duplicate(s: CurationSession, live: CurationSession[], today: string) {
  return live.find((other) => {
    if (other.id === s.id || other.id === s.targetId || other.kind === 'CANCELLATION') return false
    if (!sameHost(s, other) || other.startTime !== s.startTime) return false
    if (s.eventDate) return occursOn(other, s.eventDate, live)
    if (other.eventDate) return other.eventDate >= today && occursOn(s, other.eventDate, live)
    return other.weekday === s.weekday
  })
}

type Flag = (code: string, label: string, detail: string) => void

function checkAccess(s: CurationSession, flag: Flag) {
  const note = (s.note ?? '').replace(/https?:\/\/\S+/gi, '')
  const text = [s.title, s.hostName, note].join(' ')
  const members =
    /\b(?:members?['’]?[- ]only|membership required|by invitation only|private group|invite[- ]only)\b/i.test(
      text.replace(/\bno membership required\b/gi, ''),
    )
  const open =
    /\b(?:open to (?:all|everyone|anyone)|non[- ]?members? welcome|no membership required)\b/i.test(text)
  const amount = text.match(/(?:s?\$|\bsgd)\s*(\d+(?:\.\d+)?)/i)
  const paid = amount
    ? Number(amount[1]) > 0
    : /\b(?:paid|fee applies|payment required|ticketed)\b/i.test(text)
  const bar = curationBar({ title: s.title, hostName: s.hostName, priceText: null })
  const noteBar = curationBar({ title: note, hostName: null, priceText: null })
  if ((bar.ok && bar.caution) || (noteBar.ok && noteBar.caution))
    flag(
      'brand',
      'Check brand involvement',
      'If a brand runs this event, confirm that it is free and open to everyone.',
    )
  else if (!bar.ok && s.communitySlug === 'unlisted' && !members) {
    flag(
      'eligibility',
      'Check eligibility',
      'Possible curation issue (' + bar.rule + '). Verify the organiser and event format.',
    )
  }
  if (members)
    flag(
      'access',
      'Check guest access',
      'The listing mentions restricted access. Check if a newcomer can join without membership.',
    )
  else if (paid && !amount)
    flag(
      'price',
      'Price missing',
      'The listing suggests a fee. Confirm the price and whether guests can book without a membership.',
    )
  else if (paid && !open)
    flag(
      'access',
      'Check guest access',
      'The listing shows a fee. Confirm that non-members can book at the stated price.',
    )
}

function checkWeekly(s: CurationSession, today: string, live: CurationSession[], flag: Flag) {
  const nextWeek = new Date(Date.parse(today) + 7 * 86_400_000).toISOString().slice(0, 10)
  for (const [day, holiday] of Object.entries(SG_HOLIDAYS)) {
    if (day >= today && day < nextWeek && occursOn(s, day, live)) {
      flag(
        'holiday',
        'Holiday check',
        `This session falls on ${holiday} (${day}). Check for a change to the usual schedule.`,
      )
    }
  }
  if (s.status !== 'LIVE') return
  const stamp = s.confirmedAt ? new Date(s.confirmedAt) : null
  const last = stamp && Number.isFinite(stamp.getTime()) ? sgToday(stamp) : null
  if (!last || Date.parse(today) - Date.parse(last) >= 30 * 86_400_000) {
    flag(
      'stale',
      'Check schedule',
      (last ? `Last confirmed on ${last}. ` : 'No confirmation recorded. ') +
        'Verify the current time and meeting point.',
    )
  }
}

/** Only flags generated from the supplied records. No external I/O or publishing side effects. */
export function reviewSession(
  s: CurationSession,
  { today, live }: { today: string; live: CurationSession[] },
): ReviewFlag[] {
  if (s.hostedEventId || (s.status !== 'DRAFT' && s.status !== 'LIVE')) return []
  const flags: ReviewFlag[] = []
  const flag: Flag = (code, label, detail) => flags.push({ code, label, detail })
  const weekly = s.kind === 'RECURRING'
  const cancel = s.kind === 'CANCELLATION'
  const date = s.eventDate
  if (weekly ? !WEEKDAYS.some((d) => d === s.weekday) : !validDay(date)) {
    flag('invalid_date', 'Check date', 'Use a valid Singapore date or weekly day.')
  } else if (date && date < today) {
    flag(
      'past_event',
      'Past date',
      'This date has passed in Singapore. Check for a more recent announcement.',
    )
  }

  if (cancel || (s.status === 'DRAFT' && s.targetId)) {
    const target = live.find((row) => row.id === s.targetId)
    if (
      !target ||
      !sameHost(s, target) ||
      target.hostedEventId ||
      (cancel
        ? target.kind !== 'RECURRING' ||
          (!!s.startTime && s.startTime !== target.startTime) ||
          !validDay(date) ||
          !occursOn(
            target,
            date,
            live.filter((c) => c.id !== s.id),
          )
        : target.kind !== s.kind)
    ) {
      flag(
        'target',
        'Check original',
        'No matching active directory session. Check the organiser, date and original listing.',
      )
    } else if (cancel && s.status === 'DRAFT') {
      flag(
        'cancellation',
        'Confirm cancellation',
        'Check that the organiser cancelled this specific date. Other weeks should stay listed.',
      )
    }
  }
  if (!cancel) {
    const time = titleTime(s.title)
    if (!isValidTime(s.startTime)) {
      flag('missing_time', 'Start time missing', 'Check the start time with the organiser.')
    } else if (time && time !== s.startTime) {
      flag(
        'time_conflict',
        'Time conflict',
        `The title suggests ${formatSessionTime(time)}. The schedule says ${formatSessionTime(s.startTime)}. Confirm the start time.`,
      )
    }
    if (weekly) checkWeekly(s, today, live, flag)
    const match = s.startTime && duplicate(s, live, today)
    if (match)
      flag(
        'duplicate',
        'Possible duplicate',
        `“${match.title}” is listed for the same organiser and time. Check before publishing a second listing.`,
      )
    if (
      !s.place.trim() ||
      /^(?:tba|tbd|tbc|to be (?:announced|confirmed)|location visible to members)$/i.test(s.place.trim())
    ) {
      flag('missing_place', 'Meeting point missing', 'Confirm where a newcomer should meet the group.')
    }
    checkAccess(s, flag)
  }
  if (!safeSourceUrl(s.sourceUrl)) {
    flag('missing_source', 'Check source', 'Add a direct link to the organiser’s announcement or schedule.')
  }
  return flags
}
