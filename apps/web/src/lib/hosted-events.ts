import { customAlphabet } from 'nanoid'
import { prisma } from '@/lib/prisma'
import { parsePosterCover } from '@/lib/poster-studio'
import { getHostTrustSummary, type HostTrustSummary } from '@/lib/host-trust'
import { getAuthOrigin } from '@/lib/auth-origin'
import { hasApprovedCommunityOwnership } from '@/lib/community-ownership'

export const PENDING_HOLD_MINUTES = 15
export const PENDING_HOLD_MS = PENDING_HOLD_MINUTES * 60 * 1000
// Stripe Checkout requires at least 30 minutes. Waitlist offers remain 15 minutes.
export const CHECKOUT_HOLD_MINUTES = 30
export const CHECKOUT_HOLD_MS = CHECKOUT_HOLD_MINUTES * 60 * 1000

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
  // Ticket emails and checkout callbacks carry private capabilities too: use
  // the same trusted production origin as sign-in emails.
  return getAuthOrigin(requestUrl || 'https://www.sweatbuddies.co')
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
  if (trimmed.startsWith('poster:')) {
    const parsed = parsePosterCover(trimmed)
    return parsed ? `poster:${parsed.theme.id}:${parsed.fontStyle}` : null
  }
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

export interface EventGroupBucket {
  label: string
  capacity: number | null
}

export interface EventGroupBucketStat extends EventGroupBucket {
  confirmedCount: number
  activeCount: number
  waitlistCount: number
  spotsLeft: number | null
  isFull: boolean
}

export const DEFAULT_GROUP_TEMPLATES: Record<string, EventGroupBucket[]> = {
  running: [
    { label: '5K Chill', capacity: 15 },
    { label: '5K Steady', capacity: 15 },
    { label: '10K Tempo', capacity: 10 },
  ],
  'racquet-sports': [
    { label: 'Beginner', capacity: 8 },
    { label: 'Intermediate', capacity: 8 },
    { label: 'Advanced', capacity: 8 },
  ],
  pilates: [
    { label: 'Wave 1 (Early)', capacity: 15 },
    { label: 'Wave 2', capacity: 15 },
  ],
  'social-fitness': [
    { label: 'Chill / Beginner', capacity: 15 },
    { label: 'Open Pace', capacity: 15 },
  ],
}

export function parseEventGroupBuckets(raw: unknown): EventGroupBucket[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const buckets: EventGroupBucket[] = []

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const obj = item as { label?: unknown; capacity?: unknown }
    const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 48) : ''
    if (!label) continue
    const dedupeKey = label.toLowerCase()
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)

    let capacity: number | null = null
    if (typeof obj.capacity === 'number' && Number.isInteger(obj.capacity) && obj.capacity > 0) {
      capacity = Math.min(5000, obj.capacity)
    } else if (typeof obj.capacity === 'string' && obj.capacity.trim() !== '') {
      const parsed = Number(obj.capacity)
      if (Number.isInteger(parsed) && parsed > 0) {
        capacity = Math.min(5000, parsed)
      }
    }

    buckets.push({ label, capacity })
    if (buckets.length >= 6) break
  }

  return buckets
}

export function computeGroupBucketStats(
  buckets: EventGroupBucket[],
  rsvps: Array<{
    groupLabel?: string | null
    status: string
    expiresAt?: Date | string | null
  }>,
  now: Date = new Date(),
): EventGroupBucketStat[] {
  const nowMs = now.getTime()
  return buckets.map((bucket) => {
    const key = bucket.label.toLowerCase()
    let confirmedCount = 0
    let activeCount = 0
    let waitlistCount = 0

    for (const rsvp of rsvps) {
      if ((rsvp.groupLabel ?? '').trim().toLowerCase() !== key) continue
      if (rsvp.status === 'CONFIRMED') {
        confirmedCount++
        activeCount++
      } else if (
        (rsvp.status === 'PENDING_PAYMENT' || rsvp.status === 'OFFERED') &&
        rsvp.expiresAt &&
        new Date(rsvp.expiresAt).getTime() > nowMs
      ) {
        activeCount++
      } else if (rsvp.status === 'WAITLISTED') {
        waitlistCount++
      }
    }

    const { spotsLeft, isFull } = computeCapacityStats(bucket.capacity, activeCount)
    return {
      ...bucket,
      confirmedCount,
      activeCount,
      waitlistCount,
      spotsLeft,
      isFull,
    }
  })
}

export interface CancelCutoffState {
  hasCutoff: boolean
  cutoffHours: number | null
  cutoffAt: string | null
  isPastCutoff: boolean
  label: string | null
}

export function computeCancelCutoffState(
  startsAt: Date | string,
  cancelCutoffHours: number | null | undefined,
  now: Date = new Date(),
): CancelCutoffState {
  if (!cancelCutoffHours || cancelCutoffHours <= 0) {
    return {
      hasCutoff: false,
      cutoffHours: null,
      cutoffAt: null,
      isPastCutoff: false,
      label: null,
    }
  }
  const startMs = new Date(startsAt).getTime()
  const cutoffMs = startMs - cancelCutoffHours * 60 * 60 * 1000
  return {
    hasCutoff: true,
    cutoffHours: cancelCutoffHours,
    cutoffAt: new Date(cutoffMs).toISOString(),
    isPastCutoff: now.getTime() > cutoffMs,
    label: `Cancel up to ${cancelCutoffHours}h before start`,
  }
}

export type AttendeeReliabilityTier = 'regular' | 'returning' | 'flake' | 'first_timer'

export interface AttendeeReliability {
  attendedCount: number
  noShowCount: number
  tier: AttendeeReliabilityTier
  badgeLabel: string
}

/**
 * Compute per-email attendance reliability across a host's past published events
 * (excluding the current event). Past cutoff = 2h after startsAt so in-progress
 * sessions never falsely count as no-shows.
 */
export function computeAttendeeReliabilityMap(
  pastRsvps: Array<{
    email: string
    status: string
    checkedInAt: Date | string | null
    eventStartsAt: Date | string
  }>,
  now: Date = new Date(),
): Record<string, AttendeeReliability> {
  const twoHoursAgoMs = now.getTime() - 2 * 60 * 60 * 1000
  const stats = new Map<string, { attended: number; noShow: number }>()

  for (const row of pastRsvps) {
    if (row.status !== 'CONFIRMED') continue
    const emailKey = row.email.trim().toLowerCase()
    if (!emailKey) continue
    const entry = stats.get(emailKey) ?? { attended: 0, noShow: 0 }
    if (row.checkedInAt) {
      entry.attended++
    } else if (new Date(row.eventStartsAt).getTime() < twoHoursAgoMs) {
      entry.noShow++
    }
    stats.set(emailKey, entry)
  }

  const out: Record<string, AttendeeReliability> = {}
  for (const [email, counts] of stats.entries()) {
    const totalPast = counts.attended + counts.noShow
    let tier: AttendeeReliabilityTier
    let badgeLabel: string
    if (counts.attended >= 3 && counts.noShow === 0) {
      tier = 'regular'
      badgeLabel = `${counts.attended}/${totalPast} attended · Regular`
    } else if (counts.attended >= 3 && counts.attended > counts.noShow) {
      tier = 'regular'
      badgeLabel = `${counts.attended}/${totalPast} attended · Regular`
    } else if (counts.noShow >= 2 && counts.noShow >= counts.attended) {
      tier = 'flake'
      badgeLabel = `${counts.attended}/${totalPast} attended`
    } else if (counts.attended >= 1) {
      tier = 'returning'
      badgeLabel = `${counts.attended}/${totalPast} attended`
    } else if (counts.noShow >= 1) {
      tier = 'flake'
      badgeLabel = `0/${totalPast} attended`
    } else {
      tier = 'first_timer'
      badgeLabel = 'First-timer'
    }
    out[email] = {
      attendedCount: counts.attended,
      noShowCount: counts.noShow,
      tier,
      badgeLabel,
    }
  }
  return out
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
  routeUrl: string | null
  latitude: number | null
  longitude: number | null
  coverImage: string | null
  listedOnMap: boolean
  sweatTags: string[]
  paceOrLevel: string | null
  wetWeatherPlan: string | null
  soloFriendly: boolean
  requireEmergencyContact: boolean
  cancelCutoffHours: number | null
  groupBuckets: EventGroupBucketStat[]
  seriesId: string | null
  capacity: number | null
  priceCents: number
  currency: string
  waiverText: string
  status: string
  hostId: string
  hostName: string
  hostHandle: string | null
  hostTrust: HostTrustSummary | null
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
        select: { status: true, name: true, goingSolo: true, groupLabel: true, expiresAt: true },
      },
    },
  })

  if (!event || event.status === 'ARCHIVED') return null

  const sixHoursAgo = new Date(now.getTime() - 6 * 60 * 60 * 1000)
  const [latestBeaconRow, hostTrust, approvedClub] = await Promise.all([
    prisma.sessionStatusBeacon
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
      .catch(() => null),
    getHostTrustSummary(event.hostId, { publicOnly: true }).catch(() => null),
    event.communitySlug
      ? hasApprovedCommunityOwnership(event.host, event.communitySlug).catch(() => false)
      : false,
  ])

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

  const parsedBuckets = parseEventGroupBuckets(event.groupBuckets)
  const groupBucketStats = computeGroupBucketStats(parsedBuckets, event.rsvps, now)

  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    description: event.description,
    category: event.category,
    communitySlug: approvedClub ? event.communitySlug : null,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt ? event.endsAt.toISOString() : null,
    locationName: event.locationName,
    locationUrl: event.locationUrl,
    routeUrl: event.routeUrl,
    latitude: event.latitude,
    longitude: event.longitude,
    coverImage: event.coverImage,
    listedOnMap: event.listedOnMap,
    sweatTags: event.sweatTags,
    paceOrLevel: event.paceOrLevel,
    wetWeatherPlan: event.wetWeatherPlan,
    soloFriendly: event.soloFriendly,
    requireEmergencyContact: event.requireEmergencyContact,
    cancelCutoffHours: event.cancelCutoffHours,
    groupBuckets: groupBucketStats,
    seriesId: event.seriesId,
    capacity: event.capacity,
    priceCents: event.priceCents,
    currency: event.currency,
    waiverText: event.waiverText,
    status: event.status,
    hostId: event.hostId,
    hostName: event.host.clubName || event.host.name || 'Community Host',
    hostHandle: event.host.handle ?? null,
    hostTrust,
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
