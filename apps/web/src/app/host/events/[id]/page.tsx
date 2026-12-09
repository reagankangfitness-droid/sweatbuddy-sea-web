import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, Calendar, MapPin } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getCategoryLabel } from '@/lib/directory-constants'
import { getCurrentHost } from '@/lib/host-auth'
import { formatSgEventDateTime, formatSgd, getAppBaseUrl } from '@/lib/hosted-events'
import { reconcileAndBackfillEvent } from '@/lib/hosted-event-waitlist'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { EventRosterClient, type RosterRsvpItem } from '@/components/host/EventRosterClient'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Event Roster & Check-In — SweatBuddies Host',
}

interface PageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ created?: string }>
}

export default async function HostEventRosterPage({ params, searchParams }: PageProps) {
  const [{ id }, query, host] = await Promise.all([params, searchParams, getCurrentHost()])

  if (!host) {
    redirect(`/host?next=${encodeURIComponent(`/host/events/${id}`)}`)
  }

  const event = await prisma.hostedEvent.findUnique({
    where: { id },
  })

  if (!event || event.hostId !== host.id) {
    notFound()
  }

  // Expire any stale unpaid holds/offers and auto-promote waitlisted guests before loading roster
  await reconcileAndBackfillEvent(event.id, getAppBaseUrl())

  const rsvps = await prisma.eventRsvp.findMany({
    where: { hostedEventId: event.id },
    orderBy: [{ createdAt: 'desc' }],
  })

  const serializedRsvps: RosterRsvpItem[] = rsvps.map((r) => ({
    id: r.id,
    ticketCode: r.ticketCode,
    name: r.name,
    email: r.email,
    phone: r.phone,
    status: r.status,
    amountCents: r.amountCents,
    paidAt: r.paidAt ? r.paidAt.toISOString() : null,
    waiverAcceptedAt: r.waiverAcceptedAt.toISOString(),
    promotedAt: r.promotedAt ? r.promotedAt.toISOString() : null,
    cancelledAt: r.cancelledAt ? r.cancelledAt.toISOString() : null,
    expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
    checkedInAt: r.checkedInAt ? r.checkedInAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  }))

  const { dateLabel, timeLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)

  return (
    <div className="flex min-h-screen flex-col text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-8 lg:pt-12">
        <div className="mb-6 flex items-center justify-between gap-4 border-b border-black/20 pb-3">
          <Link
            href="/host"
            className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:text-[#0038FF]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All hosted events
          </Link>
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#525252]">
            {'// DOOR CHECK-IN ROSTER'}
          </span>
        </div>

        <div className="mb-6 border-b-2 border-[#0A0A0A] pb-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-[2px] border border-[#0A0A0A] bg-[#0A0A0A] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#CCFF00]">
              [{getCategoryLabel(event.category)}]
            </span>
            <span className="rounded-[2px] border border-[#0A0A0A] bg-[#CCFF00] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#0A0A0A]">
              {formatSgd(event.priceCents)}
            </span>
          </div>

          <h1 className="mt-3 text-2xl font-bold uppercase tracking-[-0.03em] text-[#0A0A0A] sm:text-3xl">
            {event.title}
          </h1>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-[#404040]">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-[#0A0A0A]" />
              {dateLabel} · {timeLabel}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-[#0A0A0A]" />
              {event.locationName}
            </span>
          </div>
        </div>

        <EventRosterClient
          eventId={event.id}
          slug={event.slug}
          title={event.title}
          capacity={event.capacity}
          priceCents={event.priceCents}
          publicPath={`/e/${event.slug}`}
          initialRsvps={serializedRsvps}
          justCreated={query.created === '1'}
        />
      </main>

      <SiteFooter />
    </div>
  )
}
