import { prisma } from '@/lib/prisma'
import { hasHostedEventEnded } from '@/lib/hosted-event-time'
import { getWaitlistPosition } from '@/lib/hosted-event-waitlist'

export interface MyTicketItem {
  id: string
  ticketCode: string
  attendeeName: string
  status: string
  amountCents: number
  goingSolo: boolean
  groupLabel: string | null
  waitlistPosition: number | null
  expiresAt: string | null
  checkedInAt: string | null
  hasFeedback: boolean
  event: {
    id: string
    slug: string
    title: string
    category: string
    startsAt: string
    endsAt: string | null
    locationName: string
    latitude: number | null
    longitude: number | null
    coverImage: string | null
    status: string
    hostName: string
    hostHandle: string | null
    priceCents: number
  }
}

function active(status: string) {
  return status !== 'CANCELLED' && status !== 'EXPIRED'
}

/**
 * The caller supplies the verified session email, never a query parameter.
 * Reading the wallet must not promote anyone, send email or mutate reservations.
 */
export async function getMyPasses(email: string, now = new Date()): Promise<MyTicketItem[]> {
  const owner = email.trim().toLowerCase()
  if (!owner) return []

  // Select the account's pass fields only. A shared limit across old and new
  // reservations can silently drop the next pass for a frequent guest.
  const rows = await prisma.eventRsvp.findMany({
    where: {
      email: { equals: owner, mode: 'insensitive' },
      status: {
        in: ['CONFIRMED', 'OFFERED', 'WAITLISTED', 'PENDING_PAYMENT', 'CANCELLED', 'EXPIRED'],
      },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: {
      id: true,
      email: true,
      name: true,
      ticketCode: true,
      status: true,
      amountCents: true,
      groupLabel: true,
      goingSolo: true,
      expiresAt: true,
      checkedInAt: true,
      createdAt: true,
      feedback: { select: { id: true } },
      hostedEvent: {
        select: {
          id: true,
          slug: true,
          title: true,
          category: true,
          startsAt: true,
          endsAt: true,
          locationName: true,
          latitude: true,
          longitude: true,
          coverImage: true,
          status: true,
          priceCents: true,
          host: { select: { name: true, clubName: true, handle: true } },
        },
      },
    },
  })

  // A retry, cancellation or walk-in can leave several RSVPs for one event.
  // Keep the latest live reservation, or the last closed one if there is no live pass.
  const byEvent = new Map<string, (typeof rows)[number]>()
  for (const row of rows) {
    // A case-insensitive database match is not sufficient proof for a private ticket.
    if (row.email.trim().toLowerCase() !== owner) continue
    const hold = row.status === 'OFFERED' || row.status === 'PENDING_PAYMENT'
    const status = hold && (!row.expiresAt || row.expiresAt <= now) ? 'EXPIRED' : row.status
    const current = byEvent.get(row.hostedEvent.id)
    if (!current || (!active(current.status) && active(status))) {
      byEvent.set(row.hostedEvent.id, { ...row, status })
    }
  }

  return Promise.all(
    Array.from(byEvent.values(), async (row) => {
      const event = row.hostedEvent
      const waitlistPosition =
        row.status === 'WAITLISTED' &&
        event.status === 'PUBLISHED' &&
        !hasHostedEventEnded(event, now)
          ? await getWaitlistPosition(event.id, row.createdAt, row.id, row.groupLabel)
          : null
      return {
        id: row.id,
        ticketCode: row.ticketCode,
        attendeeName: row.name,
        status: row.status,
        amountCents: row.amountCents,
        goingSolo: row.goingSolo,
        groupLabel: row.groupLabel,
        waitlistPosition,
        expiresAt: row.expiresAt?.toISOString() ?? null,
        checkedInAt: row.checkedInAt?.toISOString() ?? null,
        hasFeedback: Boolean(row.feedback),
        event: {
          id: event.id,
          slug: event.slug,
          title: event.title,
          category: event.category,
          startsAt: event.startsAt.toISOString(),
          endsAt: event.endsAt?.toISOString() ?? null,
          locationName: event.locationName,
          latitude: event.latitude,
          longitude: event.longitude,
          coverImage: event.coverImage,
          status: event.status,
          priceCents: event.priceCents,
          hostName: event.host.clubName || event.host.name || 'Community Host',
          hostHandle: event.host.handle,
        },
      }
    }),
  )
}
