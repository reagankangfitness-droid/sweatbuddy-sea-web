import { customAlphabet } from 'nanoid'
import { prisma } from '@/lib/prisma'

export const PENDING_HOLD_MINUTES = 15
export const PENDING_HOLD_MS = PENDING_HOLD_MINUTES * 60 * 1000

export const DEFAULT_WAIVER_TEXT = [
  'By checking this box and participating in this fitness session, I acknowledge that physical exercise involves inherent risks of personal injury or property loss.',
  'I confirm that I am physically fit to participate, will exercise at my own pace, and release the session host and SweatBuddies from liability for any injury, loss, or damage arising from my participation, except where prohibited by Singapore law.',
].join(' ')

const ticketNano = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 6)
const slugNano = customAlphabet('abcdefghjkmnpqrstuvwxyz23456789', 4)

export function generateTicketCode(): string {
  return `SB-${ticketNano()}`
}

export function generateEventSlug(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return `${base || 'session'}-${slugNano()}`
}

export function formatSgd(priceCents: number): string {
  if (!priceCents || priceCents <= 0) return 'Free'
  const dollars = priceCents / 100
  return dollars % 1 === 0 ? `S$${dollars.toFixed(0)}` : `S$${dollars.toFixed(2)}`
}

export function formatSgEventDateTime(startsAt: Date | string, endsAt?: Date | string | null) {
  const start = new Date(startsAt)
  const end = endsAt ? new Date(endsAt) : null

  const dateLabel = start.toLocaleDateString('en-SG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Singapore',
  })

  const startTimeLabel = start.toLocaleTimeString('en-SG', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Singapore',
  })

  const endTimeLabel = end
    ? end.toLocaleTimeString('en-SG', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: 'Asia/Singapore',
      })
    : null

  return {
    dateLabel,
    timeLabel: endTimeLabel ? `${startTimeLabel} – ${endTimeLabel} SGT` : `${startTimeLabel} SGT`,
  }
}

export function computeCapacityStats(
  capacity: number | null,
  activeCount: number,
): {
  activeCount: number
  spotsLeft: number | null
  isFull: boolean
} {
  if (capacity === null || capacity <= 0) {
    return { activeCount, spotsLeft: null, isFull: false }
  }
  const spotsLeft = Math.max(0, capacity - activeCount)
  return {
    activeCount,
    spotsLeft,
    isFull: spotsLeft === 0,
  }
}

export function getAppBaseUrl(requestUrl?: string): string {
  if (process.env.NEXT_PUBLIC_APP_URL?.trim()) {
    return process.env.NEXT_PUBLIC_APP_URL.trim().replace(/\/+$/, '')
  }
  if (requestUrl) {
    try {
      return new URL(requestUrl).origin
    } catch {
      // fall through
    }
  }
  return 'https://sweatbuddy.vercel.app'
}

export function extractSgDateAndTimes(
  startsAt: Date | string,
  endsAt?: Date | string | null,
): { date: string; startTime: string; endTime: string } {
  const start = new Date(startsAt)
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Singapore',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(start)

  const year = dateParts.find((p) => p.type === 'year')?.value ?? '2026'
  const month = dateParts.find((p) => p.type === 'month')?.value ?? '01'
  const day = dateParts.find((p) => p.type === 'day')?.value ?? '01'

  const format24h = (d: Date) => {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Singapore',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(d)
    const hh = parts.find((p) => p.type === 'hour')?.value ?? '07'
    const mm = parts.find((p) => p.type === 'minute')?.value ?? '30'
    return `${hh}:${mm}`
  }

  return {
    date: `${year}-${month}-${day}`,
    startTime: format24h(start),
    endTime: endsAt ? format24h(new Date(endsAt)) : '',
  }
}

export function sanitizeCoverImageUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('/images/') && !trimmed.includes('..')) {
    return trimmed
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      new URL(trimmed)
      return trimmed
    } catch {
      return null
    }
  }
  return null
}

export interface PublicHostedEventBeacon {
  status: 'ON_DRY' | 'SHELTERED' | 'DELAYED'
  note: string | null
  reportedBy: string
  createdAt: string
}

export interface PublicHostedEventView {
  id: string
  slug: string
  title: string
  description: string | null
  category: string
  communitySlug: string | null
  startsAt: string
  endsAt: string | null
  locationName: string
  locationUrl: string | null
  latitude: number | null
  longitude: number | null
  coverImage: string | null
  listedOnMap: boolean
  sweatTags: string[]
  paceOrLevel: string | null
  wetWeatherPlan: string | null
  soloFriendly: boolean
  seriesId: string | null
  capacity: number | null
  priceCents: number
  currency: string
  waiverText: string
  status: string
  hostName: string
  hostHandle: string | null
  confirmedCount: number
  soloCount: number
  recentAttendees: Array<{ firstName: string; goingSolo: boolean }>
  pendingCount: number
  offeredCount: number
  waitlistCount: number
  spotsLeft: number | null
  isFull: boolean
  latestBeacon: PublicHostedEventBeacon | null
}

export async function getPublicHostedEventBySlug(
  slug: string,
): Promise<PublicHostedEventView | null> {
  const now = new Date()

  const event = await prisma.hostedEvent.findUnique({
    where: { slug },
    include: {
      host: {
        select: { name: true, clubName: true, email: true, handle: true },
      },
      rsvps: {
        where: {
          OR: [
            { status: 'CONFIRMED' },
            { status: 'WAITLISTED' },
            { status: { in: ['PENDING_PAYMENT', 'OFFERED'] }, expiresAt: { gt: now } },
          ],
        },
        orderBy: { createdAt: 'desc' },
        select: { status: true, name: true, goingSolo: true },
      },
    },
  })

  if (!event || event.status === 'ARCHIVED') return null

  const sixHoursAgo = new Date(now.getTime() - 6 * 60 * 60 * 1000)
  const latestBeaconRow = await prisma.sessionStatusBeacon
    .findFirst({
      where: {
        occurrenceKey: `hosted-${event.id}`,
        createdAt: { gte: sixHoursAgo },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        status: true,
        note: true,
        reportedBy: true,
        createdAt: true,
      },
    })
    .catch(() => null)

  const confirmedRows = event.rsvps.filter((r) => r.status === 'CONFIRMED')
  const confirmedCount = confirmedRows.length
  const soloCount = confirmedRows.filter((r) => r.goingSolo).length
  const recentAttendees = confirmedRows.slice(0, 8).map((r) => ({
    firstName: r.name.trim().split(/\s+/)[0] || 'SweatBuddy',
    goingSolo: r.goingSolo,
  }))
  const pendingCount = event.rsvps.filter((r) => r.status === 'PENDING_PAYMENT').length
  const offeredCount = event.rsvps.filter((r) => r.status === 'OFFERED').length
  const waitlistCount = event.rsvps.filter((r) => r.status === 'WAITLISTED').length
  const { spotsLeft, isFull } = computeCapacityStats(
    event.capacity,
    confirmedCount + pendingCount + offeredCount,
  )

  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    description: event.description,
    category: event.category,
    communitySlug: event.communitySlug,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt ? event.endsAt.toISOString() : null,
    locationName: event.locationName,
    locationUrl: event.locationUrl,
    latitude: event.latitude,
    longitude: event.longitude,
    coverImage: event.coverImage,
    listedOnMap: event.listedOnMap,
    sweatTags: event.sweatTags,
    paceOrLevel: event.paceOrLevel,
    wetWeatherPlan: event.wetWeatherPlan,
    soloFriendly: event.soloFriendly,
    seriesId: event.seriesId,
    capacity: event.capacity,
    priceCents: event.priceCents,
    currency: event.currency,
    waiverText: event.waiverText,
    status: event.status,
    hostName: event.host.clubName || event.host.name || 'Community Host',
    hostHandle: event.host.handle ?? null,
    confirmedCount,
    soloCount,
    recentAttendees,
    pendingCount,
    offeredCount,
    waitlistCount,
    spotsLeft,
    isFull,
    latestBeacon: latestBeaconRow
      ? {
          status: latestBeaconRow.status as PublicHostedEventBeacon['status'],
          note: latestBeaconRow.note,
          reportedBy: latestBeaconRow.reportedBy,
          createdAt: latestBeaconRow.createdAt.toISOString(),
        }
      : null,
  }
}
