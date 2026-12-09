import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowUpRight, Calendar, Clock, MapPin, ShieldCheck } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import {
  formatSgEventDateTime,
  formatSgd,
  getAppBaseUrl,
} from '@/lib/hosted-events'
import {
  getWaitlistPosition,
  reconcileAndBackfillEvent,
} from '@/lib/hosted-event-waitlist'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { TicketQrCard } from '@/components/events/TicketQrCard'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: Promise<{ slug: string; ticketCode: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { ticketCode } = await params
  return {
    title: `Ticket ${ticketCode}`,
    robots: { index: false, follow: false },
  }
}

export default async function TicketConfirmationPage({ params }: PageProps) {
  const { slug, ticketCode } = await params

  let rsvp = await prisma.eventRsvp.findUnique({
    where: { ticketCode },
    include: {
      hostedEvent: {
        include: {
          host: { select: { name: true, clubName: true } },
        },
      },
    },
  })

  if (!rsvp || rsvp.hostedEvent.slug !== slug) {
    notFound()
  }

  // Reconcile expired holds/offers so waitlisted or offered guests always see live truth
  if (['WAITLISTED', 'OFFERED', 'PENDING_PAYMENT'].includes(rsvp.status)) {
    await reconcileAndBackfillEvent(rsvp.hostedEventId, getAppBaseUrl())
    const fresh = await prisma.eventRsvp.findUnique({
      where: { ticketCode },
      include: {
        hostedEvent: {
          include: {
            host: { select: { name: true, clubName: true } },
          },
        },
      },
    })
    if (fresh) rsvp = fresh
  }

  const waitlistPosition =
    rsvp.status === 'WAITLISTED'
      ? await getWaitlistPosition(rsvp.hostedEventId, rsvp.createdAt, rsvp.id)
      : null

  const event = rsvp.hostedEvent
  const { dateLabel, timeLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
  const hostName = event.host.clubName || event.host.name || 'Community Host'
  const mapsHref =
    event.locationUrl ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${event.locationName} Singapore`)}`
  const qrValue = `${getAppBaseUrl()}/e/${event.slug}/ticket/${rsvp.ticketCode}`

  return (
    <div className="flex min-h-screen flex-col text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-lg flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
        <Link
          href={`/e/${event.slug}`}
          className="mb-5 inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:text-[#0038FF]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to event details
        </Link>

        <TicketQrCard
          slug={event.slug}
          ticketCode={rsvp.ticketCode}
          status={rsvp.status}
          attendeeName={rsvp.name}
          qrValue={qrValue}
          priceCents={event.priceCents}
          checkedInAt={rsvp.checkedInAt ? rsvp.checkedInAt.toISOString() : null}
          expiresAt={rsvp.expiresAt ? rsvp.expiresAt.toISOString() : null}
          waitlistPosition={waitlistPosition}
          promotedFromWaitlist={Boolean(rsvp.promotedAt)}
        />

        {/* Event summary stub */}
        <div className="zine-box mt-5 p-5">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#525252]">
            {'// SESSION DETAILS'}
          </p>
          <h1 className="mt-1 text-lg font-bold uppercase tracking-tight text-[#0A0A0A]">
            {event.title}
          </h1>
          <p className="mt-0.5 font-mono text-[11px] uppercase text-[#525252]">
            Hosted by {hostName}
          </p>

          <dl className="mt-4 space-y-2.5 border-t border-black/10 pt-4 text-sm">
            <div className="flex items-start gap-2.5">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#525252]" />
              <div>
                <p className="font-medium text-[#0A0A0A]">{dateLabel}</p>
                <p className="flex items-center gap-1 text-xs text-[#525252]">
                  <Clock className="h-3.5 w-3.5" />
                  {timeLabel}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#525252]" />
              <div className="min-w-0">
                <p className="font-medium text-[#0A0A0A]">{event.locationName}</p>
                <a
                  href={mapsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A0A0A] underline underline-offset-2"
                >
                  Open in Google Maps
                  <ArrowUpRight className="h-3 w-3" />
                </a>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-black/10 pt-3 text-xs text-[#525252]">
              <span>Attendee</span>
              <span className="font-semibold text-[#0A0A0A]">{rsvp.name}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-[#525252]">
              <span>Amount</span>
              <span className="font-semibold text-[#0A0A0A]">{formatSgd(rsvp.amountCents)}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-[#525252]">
              <span className="flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0A0A0A]" />
                Waiver signed
              </span>
              <span className="font-mono text-[11px] text-[#0A0A0A]">
                {rsvp.waiverAcceptedAt.toLocaleDateString('en-SG', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  timeZone: 'Asia/Singapore',
                })}
              </span>
            </div>
          </dl>
        </div>
      </main>

      <SiteFooter />
    </div>
  )
}
