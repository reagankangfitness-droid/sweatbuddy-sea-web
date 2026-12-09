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
  capacity: number | null
  priceCents: number
  currency: string
  waiverText: string
  status: string
  hostName: string
  confirmedCount: number
  pendingCount: number
  offeredCount: number
  waitlistCount: number
  spotsLeft: number | null
  isFull: boolean
}

export async function getPublicHostedEventBySlug(
  slug: string,
): Promise<PublicHostedEventView | null> {
  const now = new Date()

  const event = await prisma.hostedEvent.findUnique({
    where: { slug },
    include: {
      host: {
        select: { name: true, clubName: true, email: true },
      },
      rsvps: {
        where: {
          OR: [
            { status: 'CONFIRMED' },
            { status: 'WAITLISTED' },
            { status: { in: ['PENDING_PAYMENT', 'OFFERED'] }, expiresAt: { gt: now } },
          ],
        },
        select: { status: true },
      },
    },
  })

  if (!event || event.status === 'ARCHIVED') return null

  const confirmedCount = event.rsvps.filter((r) => r.status === 'CONFIRMED').length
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
    capacity: event.capacity,
    priceCents: event.priceCents,
    currency: event.currency,
    waiverText: event.waiverText,
    status: event.status,
    hostName: event.host.clubName || event.host.name || 'Community Host',
    confirmedCount,
    pendingCount,
    offeredCount,
    waitlistCount,
    spotsLeft,
    isFull,
  }
}
