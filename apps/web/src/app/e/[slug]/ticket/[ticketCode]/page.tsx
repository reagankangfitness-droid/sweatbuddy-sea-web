import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ArrowUpRight, CalendarDays, Check, Clock, MapPin, ShieldCheck, X } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import {
  computeCancelCutoffState,
  formatSgEventDateTime,
  formatSgd,
  getAppBaseUrl,
} from '@/lib/hosted-events'
import { getWaitlistPosition, reconcileAndBackfillEvent } from '@/lib/hosted-event-waitlist'
import { hasHostedEventEnded } from '@/lib/hosted-event-time'
import { isPosterCover } from '@/lib/poster-studio'
import { GuestHeader } from '@/components/events/GuestHeader'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import { TicketQrCard } from '@/components/events/TicketQrCard'
import { getRecapNext } from '@/lib/recap-next'
import { hasRecapPhoto } from '@/lib/recap-photo'
import { SessionRecap } from '@/components/events/SessionRecap'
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

  // Opening a historical receipt should never backfill a waitlist.
  if (
    ['WAITLISTED', 'OFFERED', 'PENDING_PAYMENT'].includes(rsvp.status) &&
    rsvp.hostedEvent.status === 'PUBLISHED' &&
    !hasHostedEventEnded(rsvp.hostedEvent)
  ) {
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
    rsvp.status === 'WAITLISTED' &&
    rsvp.hostedEvent.status === 'PUBLISHED' &&
    !hasHostedEventEnded(rsvp.hostedEvent)
      ? await getWaitlistPosition(rsvp.hostedEventId, rsvp.createdAt, rsvp.id, rsvp.groupLabel)
      : null

  const event = rsvp.hostedEvent
  const account = await getCurrentHost()
  const ownsTicket = account?.email.trim().toLowerCase() === rsvp.email.trim().toLowerCase()
  const feedback =
    ownsTicket && rsvp.checkedInAt && rsvp.status === 'CONFIRMED' && event.status !== 'CANCELLED'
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

  const isPoster = isPosterCover(event.coverImage)
  const sessionCancelled = event.status === 'CANCELLED'
  const now = new Date()
  const sessionEnded = hasHostedEventEnded(event, now)
  const held = rsvp.status === 'OFFERED' || rsvp.status === 'PENDING_PAYMENT'
  const status =
    held && (!rsvp.expiresAt || rsvp.expiresAt <= now)
      ? 'EXPIRED'
      : event.status === 'ARCHIVED' && !sessionEnded && rsvp.status !== 'CANCELLED'
        ? 'UNAVAILABLE'
        : rsvp.status
  const confirmed = !sessionCancelled && status === 'CONFIRMED'
  const attended = confirmed && Boolean(rsvp.checkedInAt)
  const canAttend = confirmed && !sessionEnded
  const inHistory =
    sessionCancelled || sessionEnded || ['CANCELLED', 'EXPIRED', 'UNAVAILABLE'].includes(status)
  const passesHref = inHistory
    ? '/me?view=history'
    : ['WAITLISTED', 'OFFERED'].includes(status)
      ? '/me?view=waitlist'
      : '/me'
  const currentTitles: Record<string, string> = {
    CONFIRMED: attended ? 'You’re checked in' : 'You’re in!',
    WAITLISTED: 'You’re on the waitlist',
    OFFERED: 'A spot opened up!',
    PENDING_PAYMENT: 'Confirming payment',
    EXPIRED: 'Your hold expired',
    UNAVAILABLE: 'Session unavailable',
  }
  const title = sessionCancelled
    ? 'Session cancelled'
    : status === 'CANCELLED'
      ? 'Spot released'
      : sessionEnded
        ? attended
          ? 'You attended'
          : 'Session ended'
        : (currentTitles[status] ?? 'Spot released')
  const StatusIcon =
    canAttend || attended
      ? Check
      : sessionCancelled || ['CANCELLED', 'EXPIRED', 'UNAVAILABLE'].includes(status)
        ? X
        : sessionEnded
          ? CalendarDays
          : Clock

  const ticketCard = (
    <TicketQrCard
      key={`${status}-${event.startsAt}-${event.endsAt}`}
      slug={event.slug}
      ticketCode={rsvp.ticketCode}
      status={status}
      sessionCancelled={sessionCancelled}
      sessionEnded={sessionEnded}
      timing={{ startsAt: event.startsAt, endsAt: event.endsAt }}
      attendeeName={rsvp.name}
      groupLabel={rsvp.groupLabel}
      qrValue={canAttend ? qrValue : ''}
      priceCents={rsvp.status === 'CONFIRMED' ? rsvp.amountCents : event.priceCents}
      checkedInAt={rsvp.checkedInAt ? rsvp.checkedInAt.toISOString() : null}
      expiresAt={rsvp.expiresAt ? rsvp.expiresAt.toISOString() : null}
      waitlistPosition={waitlistPosition}
      promotedFromWaitlist={Boolean(rsvp.promotedAt)}
      cancelCutoffHours={event.cancelCutoffHours}
      isPastCancelCutoff={event.status !== 'CANCELLED' && cutoff.isPastCutoff}
      refundPending={Boolean(rsvp.refundRequestedAt && !rsvp.refundedAt)}
      refundStatus={rsvp.refundedAt ? 'succeeded' : rsvp.stripeRefundStatus}
    />
  )
  const receipt = (
    <dl className="space-y-2.5 border-t border-black/10 pt-4 text-sm">
      <div className="flex justify-between gap-3">
        <dt className="text-[#585953]">Guest</dt>
        <dd className="text-right font-medium">{rsvp.name}</dd>
      </div>
      {rsvp.groupLabel && (
        <div className="flex justify-between gap-3">
          <dt className="text-[#585953]">Group</dt>
          <dd className="text-right font-medium">{rsvp.groupLabel}</dd>
        </div>
      )}
      <div className="flex justify-between gap-3">
        <dt className="text-[#585953]">Ticket price</dt>
        <dd className="font-medium">{formatSgd(rsvp.amountCents)}</dd>
      </div>
      <div className="flex items-start justify-between gap-3 text-[13px] text-[#585953]">
        <dt className="flex items-start gap-1.5">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>Waiver signed{rsvp.waiverSignedName ? ` by ${rsvp.waiverSignedName}` : ''}</span>
        </dt>
        <dd className="shrink-0">
          {rsvp.waiverAcceptedAt.toLocaleDateString('en-SG', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            timeZone: 'Asia/Singapore',
          })}
        </dd>
      </div>
    </dl>
  )
  const feedbackProps = {
    slug: event.slug,
    hostedEventId: event.id,
    hostId: event.host.id,
    eventTitle: event.title,
    hostName,
    ticketCode: rsvp.ticketCode,
    attendeeEmail: rsvp.email,
    initialFeedback: feedback,
  }
  if (
    sessionEnded &&
    attended &&
    ownsTicket &&
    (event.status === 'PUBLISHED' || event.status === 'ARCHIVED')
  ) {
    const [hasPhoto, next] = await Promise.all([
      hasRecapPhoto(event.id),
      getRecapNext(event, rsvp.email).catch(() => null),
    ])
    return (
      <div className="min-h-screen bg-[#FAF9F6] text-[#0A0A0A]">
        <GuestHeader backHref={`/e/${event.slug}`} backLabel="Session" passesHref={passesHref} />
        <SessionRecap
          session={{
            attendanceLabel: title,
            passportStart:
              account?.id === event.host.id ? undefined : new Date(event.startsAt).toISOString(),
            dateLabel,
            timeLabel,
            locationName: event.locationName,
            coverImage: event.coverImage,
            category: event.category,
          }}
          feedback={feedbackProps}
          hasPhoto={hasPhoto}
          next={next}
        >
          {receipt}
          {ticketCard}
        </SessionRecap>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#0A0A0A]">
      <GuestHeader backHref={`/e/${event.slug}`} backLabel="Session" passesHref={passesHref} />

      <main className="mx-auto w-full max-w-[540px] px-[5%] pb-12 pt-6 [overflow-wrap:anywhere] sm:px-6 md:max-w-[990px] md:px-10 md:pb-20 md:pt-10">
        {/* Session pass */}
        <h1
          className="mb-5 flex items-center gap-3 text-[clamp(30px,8.8vw,38px)] font-semibold leading-[1.1] tracking-[-0.055em] md:mb-8 md:gap-4 md:text-[48px]"
          aria-live="polite"
        >
          <span
            className={`flex size-9 shrink-0 items-center justify-center rounded-full sm:size-11 ${canAttend || attended ? 'bg-[#F4EB7A]' : 'bg-black/[0.07]'}`}
          >
            <StatusIcon className="size-[21px] sm:size-6" strokeWidth={2.4} aria-hidden />
          </span>
          {title}
        </h1>

        <div className="grid min-w-0 items-start gap-y-5 md:grid-cols-[minmax(0,1.12fr)_minmax(300px,0.88fr)] md:grid-rows-[auto_1fr] md:gap-x-10 md:gap-y-6 lg:gap-x-14">
          <section aria-labelledby="ticket-session" className="min-w-0">
            <div className="flex items-center gap-4 md:block">
              <div className="size-[78px] shrink-0 overflow-hidden rounded-2xl bg-black/5 sm:size-24 md:aspect-[1.9/1] md:h-auto md:w-full md:rounded-[22px]">
                {isPoster && (
                  <EventCoverVisual
                    coverImage={event.coverImage}
                    title={event.title}
                    category={event.category}
                    size="thumb"
                    className="md:hidden"
                  />
                )}
                <EventCoverVisual
                  coverImage={event.coverImage}
                  title={event.title}
                  category={event.category}
                  subtitle={event.locationName}
                  dateLabel={dateLabel}
                  size="poster"
                  className={isPoster ? 'hidden md:flex' : undefined}
                />
              </div>
              <div className="min-w-0 md:mt-5">
                <h2
                  id="ticket-session"
                  className="text-balance text-[23px] font-semibold leading-[1.09] tracking-[-0.042em] sm:text-[27px] md:text-[32px]"
                >
                  {event.title}
                </h2>
                <p className="mt-1.5 text-[13px] text-[#585953] md:mt-2 md:text-[15px]">
                  Hosted by {hostName}
                </p>
              </div>
            </div>
            <ul className="mt-5 space-y-3 text-[14px] leading-snug md:mt-6 md:space-y-4 md:text-base">
              <li className="flex items-start gap-3">
                <CalendarDays className="mt-0.5 size-[18px] shrink-0" aria-hidden />
                <div>
                  <p className="font-medium">{dateLabel}</p>
                  <p className="mt-0.5 text-[#585953]">{timeLabel}</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <MapPin className="mt-0.5 size-[18px] shrink-0" aria-hidden />
                <div className="min-w-0">
                  <p className="font-medium">{event.locationName}</p>
                  {!inHistory && (
                    <a
                      href={mapsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-[13px] font-medium text-[#52534e] underline decoration-black/40 underline-offset-4 hover:text-black md:text-sm"
                    >
                      Get directions
                      <ArrowUpRight className="size-3.5" aria-hidden />
                    </a>
                  )}
                </div>
              </li>
            </ul>
          </section>

          <div className="min-w-0 md:col-start-2 md:row-span-2 md:row-start-1">{ticketCard}</div>
          <div className="min-w-0 md:col-start-1 md:row-start-2">{receipt}</div>
        </div>
        <div className="mx-auto max-w-lg">
          {attended && ownsTicket && (
            <div className="mt-5 border-t border-black/15 pt-5">
              <SessionFeedbackCard {...feedbackProps} />
            </div>
          )}

          {attended && !ownsTicket && (
            <section id="feedback" className="mt-5">
              <p className="mb-3 text-sm text-[#525252]">
                Sign in with the email used for this ticket{' '}
                {sessionEnded
                  ? 'to see your recap and leave feedback.'
                  : 'to leave or edit your feedback.'}
              </p>
              <HostLoginForm
                variant="account"
                next={`/e/${event.slug}/ticket/${rsvp.ticketCode}#feedback`}
              />
            </section>
          )}
        </div>
      </main>
    </div>
  )
}
