import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowUpRight, Calendar, Clock, MapPin, ShieldCheck } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import {
  computeCancelCutoffState,
  formatSgEventDateTime,
  formatSgd,
  getAppBaseUrl,
} from '@/lib/hosted-events'
import { getWaitlistPosition, reconcileAndBackfillEvent } from '@/lib/hosted-event-waitlist'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { TicketQrCard } from '@/components/events/TicketQrCard'
import { SessionFeedbackCard } from '@/components/events/SessionFeedbackCard'
import { HostLoginForm } from '@/components/host/HostLoginForm'
import { getCurrentHost } from '@/lib/host-auth'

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
          host: { select: { id: true, name: true, clubName: true } },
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
            host: { select: { id: true, name: true, clubName: true } },
          },
        },
      },
    })
    if (fresh) rsvp = fresh
  }

  const waitlistPosition =
    rsvp.status === 'WAITLISTED'
      ? await getWaitlistPosition(rsvp.hostedEventId, rsvp.createdAt, rsvp.id, rsvp.groupLabel)
      : null

  const event = rsvp.hostedEvent
  const account = await getCurrentHost()
  const ownsTicket = account?.email.trim().toLowerCase() === rsvp.email.trim().toLowerCase()
  const feedback = ownsTicket
    ? await prisma.eventFeedback.findUnique({
        where: { rsvpId: rsvp.id },
        select: { wouldJoinAgain: true, vibeTags: true, privateNote: true },
      })
    : null
  const cutoff = computeCancelCutoffState(event.startsAt, event.cancelCutoffHours)
  const { dateLabel, timeLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
  const hostName = event.host.clubName || event.host.name || 'Community Host'
  const mapsHref =
    event.locationUrl ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${event.locationName} Singapore`)}`
  const qrValue = `${getAppBaseUrl()}/e/${event.slug}/ticket/${rsvp.ticketCode}`

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F6F5] text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-lg flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
        <Link
          href={`/e/${event.slug}`}
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-[#525252] transition-colors hover:text-[#0A0A0A]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to event details
        </Link>

        <TicketQrCard
          slug={event.slug}
          ticketCode={rsvp.ticketCode}
          status={rsvp.status}
          attendeeName={rsvp.name}
          groupLabel={rsvp.groupLabel}
          qrValue={qrValue}
          priceCents={event.priceCents}
          checkedInAt={rsvp.checkedInAt ? rsvp.checkedInAt.toISOString() : null}
          expiresAt={rsvp.expiresAt ? rsvp.expiresAt.toISOString() : null}
          waitlistPosition={waitlistPosition}
          promotedFromWaitlist={Boolean(rsvp.promotedAt)}
          cancelCutoffHours={event.cancelCutoffHours}
          isPastCancelCutoff={event.status !== 'CANCELLED' && cutoff.isPastCutoff}
          refundPending={Boolean(rsvp.refundRequestedAt && !rsvp.refundedAt)}
          refundStatus={rsvp.stripeRefundStatus}
        />

        {rsvp.status === 'CONFIRMED' && rsvp.checkedInAt && ownsTicket && (
          <SessionFeedbackCard
            slug={event.slug}
            hostedEventId={event.id}
            hostId={event.host.id}
            eventTitle={event.title}
            hostName={hostName}
            ticketCode={rsvp.ticketCode}
            attendeeEmail={rsvp.email}
            initialFeedback={feedback}
          />
        )}

        {rsvp.status === 'CONFIRMED' && rsvp.checkedInAt && !ownsTicket && (
          <section id="feedback" className="mt-5">
            <p className="mb-3 text-sm text-[#525252]">
              Sign in with the email used for this ticket to leave or edit your feedback.
            </p>
            <HostLoginForm
              variant="account"
              next={`/e/${event.slug}/ticket/${rsvp.ticketCode}#feedback`}
            />
          </section>
        )}

        {/* Event summary card */}
        <div className="mt-5 rounded-2xl border border-black/10 bg-white p-5">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
            Session details
          </p>
          <h1 className="mt-1 text-lg font-semibold tracking-tight text-[#0A0A0A]">
            {event.title}
          </h1>
          <p className="mt-0.5 text-xs text-[#525252]">Hosted by {hostName}</p>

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
            {rsvp.groupLabel && (
              <div className="flex items-center justify-between text-xs text-[#525252]">
                <span>Group</span>
                <span className="rounded-full bg-[#F6F6F5] px-2.5 py-0.5 font-semibold text-[#0A0A0A]">
                  {rsvp.groupLabel}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between text-xs text-[#525252]">
              <span>Amount</span>
              <span className="font-semibold text-[#0A0A0A]">{formatSgd(rsvp.amountCents)}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-[#525252]">
              <span className="flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0A0A0A]" />
                Waiver signed{rsvp.waiverSignedName ? ` (${rsvp.waiverSignedName})` : ''}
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
