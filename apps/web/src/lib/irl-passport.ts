import { toSGDateStr } from '@/lib/event-dates'
import { prisma } from '@/lib/prisma'

export type PassportRole = 'attended' | 'hosted'
export type PassportStamp = {
  id: string
  title: string
  category: string
  club: string
  location: string
  coverImage: string | null
  recapPhotoUrl: string | null
  startsAt: string
  endsAt: string
  estimatedEnd: boolean
  checkedInAt: string | null
  minutes: number
  guests: number
}

export type PassportMonth = {
  month: string
  minutes: number
  clubs: number
  people: number
  returning: number
  checkIns: number
  stamps: PassportStamp[]
}

export type IrlPassportData = {
  currentMonth: string
  attended: PassportMonth[]
  hosted: PassportMonth[]
}

type Account = { id: string; email: string }
type MonthBucket = {
  stamps: PassportStamp[]
  clubs: Set<string>
  visits: Map<string, number>
  durationMs: number
}

export function passportMonthKey(date: Date): string {
  return toSGDateStr(date).slice(0, 7)
}

// Match the default end used by the calendar, pass and session recap.
const defaultDuration = 60 * 60_000
const eligibleStatuses = ['PUBLISHED', 'ARCHIVED']
const minutes = (ms: number) => Math.round(ms / 60_000)

function readEvents(account: Account, role: PassportRole, now: Date) {
  const hosting = role === 'hosted'
  const checkIn = {
    status: 'CONFIRMED',
    checkedInAt: { not: null, lte: now },
    ...(!hosting && { email: { equals: account.email, mode: 'insensitive' as const } }),
  }
  return prisma.hostedEvent.findMany({
    where: {
      hostId: hosting ? account.id : { not: account.id },
      status: { in: eligibleStatuses },
      startsAt: { lte: now },
      OR: [
        { endsAt: { lte: now } },
        { endsAt: null, startsAt: { lte: new Date(+now - defaultDuration) } },
      ],
      rsvps: { some: checkIn },
    },
    select: {
      id: true,
      slug: true,
      status: true,
      title: true,
      category: true,
      startsAt: true,
      endsAt: true,
      locationName: true,
      coverImage: true,
      hostId: true,
      host: { select: { clubName: true } },
      recapPhoto: { select: { hostedEventId: true } },
      rsvps: {
        where: checkIn,
        select: { email: true, status: true, checkedInAt: true },
      },
    },
  })
}

export type PassportEvent = Awaited<ReturnType<typeof readEvents>>[number]

export function buildPassportMonths(
  account: Account,
  role: PassportRole,
  events: readonly PassportEvent[],
  now = new Date(),
): PassportMonth[] {
  const owner = account.email.trim().toLowerCase()
  if (!owner || !account.id.trim()) return []
  const hosting = role === 'hosted'
  const months = new Map<string, MonthBucket>()
  const intervals: { start: number; end: number; bucket: MonthBucket }[] = []
  const newestFirst = [...events].sort(
    (a, b) => +b.startsAt - +a.startsAt || b.id.localeCompare(a.id),
  )
  for (const event of newestFirst) {
    if ((event.hostId === account.id) !== hosting || !eligibleStatuses.includes(event.status))
      continue
    const start = +event.startsAt
    const end = event.endsAt ? +event.endsAt : start + defaultDuration
    if (!(start < end && end <= +now)) continue

    // Database email matching can be broader than the verified account address.
    // Keep the first scan per person when a retry created multiple reservations.
    const scans = new Map<string, Date>()
    for (const row of event.rsvps) {
      const email = row.email.trim().toLowerCase()
      if (!email || (hosting ? email === owner : email !== owner)) continue
      const scan = row.checkedInAt
      if (row.status !== 'CONFIRMED' || !scan || !(scan <= now)) continue
      const first = scans.get(email)
      if (!first || scan < first) scans.set(email, scan)
    }
    if (!scans.size) continue

    // An overnight session belongs to the Singapore month it started in.
    const key = passportMonthKey(event.startsAt)
    let bucket = months.get(key)
    if (!bucket) {
      bucket = { stamps: [], clubs: new Set(), visits: new Map(), durationMs: 0 }
      months.set(key, bucket)
    }
    bucket.clubs.add(event.hostId)
    if (hosting) {
      for (const email of scans.keys()) {
        bucket.visits.set(email, (bucket.visits.get(email) ?? 0) + 1)
      }
    }
    const scan = hosting ? null : scans.get(owner)!
    const creditedStart = scan ? Math.min(end, Math.max(start, +scan)) : start
    intervals.push({ start: creditedStart, end, bucket })
    bucket.stamps.push({
      id: event.id,
      title: event.title,
      category: event.category,
      club: event.host.clubName?.trim() || 'Community host',
      location: event.locationName,
      coverImage: event.coverImage,
      recapPhotoUrl: !event.recapPhoto
        ? null
        : hosting
          ? '/api/host/events/' + encodeURIComponent(event.id) + '/recap-photo'
          : '/api/events/' + encodeURIComponent(event.slug) + '/recap-photo',
      startsAt: event.startsAt.toISOString(),
      endsAt: new Date(end).toISOString(),
      estimatedEnd: !event.endsAt,
      checkedInAt: scan?.toISOString() ?? null,
      minutes: minutes(end - creditedStart),
      guests: hosting ? scans.size : 0,
    })
  }

  // Keep each stamp's own estimate, but credit a minute only once, even if
  // overlapping sessions started on opposite sides of a month boundary.
  let coveredUntil = -Infinity
  for (const { start, end, bucket } of intervals.sort((a, b) => a.start - b.start)) {
    bucket.durationMs += Math.max(0, end - Math.max(start, coveredUntil))
    coveredUntil = Math.max(coveredUntil, end)
  }
  return Array.from(months, ([month, bucket]) => ({
    month,
    minutes: minutes(bucket.durationMs),
    clubs: bucket.clubs.size,
    people: bucket.visits.size,
    returning: Array.from(bucket.visits.values()).filter((count) => count > 1).length,
    checkIns: bucket.stamps.reduce((n, stamp) => n + (hosting ? stamp.guests : 1), 0),
    stamps: bucket.stamps,
  }))
}

/** Pass only the account returned by getCurrentHost(). Guest identities stay on the server. */
export async function getIrlPassport(account: Account, now = new Date()): Promise<IrlPassportData> {
  const currentMonth = passportMonthKey(now)
  const owner = { id: account.id, email: account.email.trim().toLowerCase() }
  if (!owner.id.trim() || !owner.email) return { currentMonth, attended: [], hosted: [] }
  const [attended, hosted] = await Promise.all([
    readEvents(owner, 'attended', now),
    readEvents(owner, 'hosted', now),
  ])
  return {
    currentMonth,
    attended: buildPassportMonths(owner, 'attended', attended, now),
    hosted: buildPassportMonths(owner, 'hosted', hosted, now),
  }
}
