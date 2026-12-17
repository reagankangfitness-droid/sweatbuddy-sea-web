'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { PassportLink } from '@/components/passport/PassportLink'
import * as Dialog from '@radix-ui/react-dialog'
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Download,
  Expand,
  ReceiptText,
  X,
} from 'lucide-react'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import {
  SessionFeedbackCard,
  type SessionFeedbackCardProps,
} from '@/components/events/SessionFeedbackCard'
import { SafetyReportButton } from '@/components/trust/SafetyReportButton'
import { formatSgd, formatSgEventDateTime } from '@/lib/hosted-events'
import type { RecapNext } from '@/lib/recap-next'

type RecapProps = {
  session: {
    attendanceLabel: string
    passportStart?: string
    category: string
    coverImage: string | null
    dateLabel: string
    timeLabel: string
    locationName: string
  }
  feedback: SessionFeedbackCardProps
  next: RecapNext | null
  hasPhoto: boolean
  children: ReactNode
}

function GroupPhoto({
  session,
  feedback,
  hasPhoto,
}: Pick<RecapProps, 'session' | 'feedback' | 'hasPhoto'>) {
  const [failed, fail] = useState(false)
  const [open, setOpen] = useState(false)
  const url = '/api/events/' + encodeURIComponent(feedback.slug) + '/recap-photo'
  const alt = 'Group photo from ' + feedback.eventTitle
  const download = (
    <a
      href={url + '?download=1'}
      download={feedback.slug + '-group.jpg'}
      className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-white px-4 text-[14px] font-semibold tracking-[-.015em] text-[#11120F] hover:bg-[#F4EB7A]"
    >
      <Download className="size-[17px]" aria-hidden />
      Save photo
    </a>
  )
  if (!hasPhoto || failed)
    return (
      <div>
        <div className="aspect-[1.7] overflow-hidden rounded-[22px] bg-black/5 lg:aspect-[1.35] lg:rounded-[28px]">
          <EventCoverVisual
            coverImage={session.coverImage}
            title={feedback.eventTitle}
            category={session.category}
            size="poster"
            subtitle={feedback.hostName}
            dateLabel={session.dateLabel}
          />
        </div>
        <p className="mt-2.5 text-[13px] leading-snug text-[#60615B]">
          {failed
            ? 'The group photo is unavailable. Showing the session cover.'
            : 'Session cover · No group photo yet'}
        </p>
      </div>
    )
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <div className="relative isolate aspect-[1.52] overflow-hidden rounded-[22px] bg-black/5 sm:aspect-[1.6] lg:aspect-[1.3] lg:rounded-[28px]">
        <Dialog.Trigger
          aria-label="View group photo"
          className="group absolute inset-0 size-full overflow-hidden rounded-[inherit] focus-visible:outline-offset-[-4px]"
        >
          {/* The photo endpoint checks the viewer's session on each request. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            fetchPriority="high"
            alt={alt}
            onError={() => fail(true)}
            className="absolute inset-0 size-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.025]"
          />
          <span
            className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/50 to-transparent"
            aria-hidden
          />
          <span className="absolute bottom-3 right-3 grid size-11 place-items-center rounded-full bg-black/55 text-white backdrop-blur-md group-hover:bg-black/80 lg:bottom-5 lg:right-5">
            <Expand className="size-[19px]" aria-hidden />
          </span>
        </Dialog.Trigger>
        <div className="absolute bottom-3 left-3 lg:bottom-5 lg:left-5">{download}</div>
      </div>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-[#10110F]" />
        <Dialog.Content className="fixed inset-0 z-[61] mx-auto flex h-dvh max-w-[1240px] flex-col gap-4 overflow-y-auto bg-[#10110F] px-[4%] pb-[max(20px,env(safe-area-inset-bottom))] pt-[max(12px,env(safe-area-inset-top))] text-white">
          <div className="flex items-center justify-between">
            <Dialog.Title className="text-lg font-semibold tracking-tight">
              Group photo
            </Dialog.Title>
            <Dialog.Close
              aria-label="Close photo"
              className="-mr-2 grid size-11 place-items-center rounded-full hover:bg-white/10"
            >
              <X className="size-6" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="relative min-h-40 flex-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={alt}
              className="absolute inset-0 size-full rounded-[14px] object-contain"
              onError={() => {
                setOpen(false)
                fail(true)
              }}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <Dialog.Description asChild>
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="text-[17px] font-semibold tracking-tight">{feedback.eventTitle}</p>
                <p className="mt-1 text-sm text-white/70">{session.dateLabel}</p>
              </div>
            </Dialog.Description>
            {download}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

const action =
  'mt-4 flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-[#F4EB7A] px-5 text-[16px] font-semibold tracking-[-.018em] text-black hover:bg-[#EDE269] sm:mt-5 sm:min-h-14'

function NextSession({
  next,
  hostName,
  again,
}: {
  next: RecapNext | null
  hostName: string
  again?: boolean
}) {
  if (!next || (!next.passHref && again === false)) {
    return (
      <section>
        <h2 className="text-[23px] font-semibold leading-tight tracking-[-.043em] sm:text-[27px]">
          {again === false ? 'Try something different' : 'What’s next?'}
        </h2>
        {again !== false && (
          <p className="mt-2 text-[15px] leading-snug text-[#555751]">
            No upcoming sessions with {hostName} yet.
          </p>
        )}
        <Link className={action} href="/">
          Explore sessions
          <ArrowRight className="size-[19px]" aria-hidden />
        </Link>
      </section>
    )
  }
  const { dateLabel, timeLabel } = formatSgEventDateTime(next.startsAt, next.endsAt)
  const time = timeLabel.split(/\s+[–-]\s+/)[0].replace(/ SGT$/, '')
  const booked = next.passStatus
  const cta =
    booked === 'CONFIRMED'
      ? 'View my pass'
      : booked === 'WAITLISTED'
        ? 'View waitlist spot'
        : booked === 'OFFERED'
          ? 'Review offer'
          : booked === 'PENDING_PAYMENT'
            ? 'Check payment'
            : next.isFull
              ? 'View waitlist'
              : 'View next session'
  return (
    <section>
      <h2 className="text-[22px] font-semibold leading-[1.15] tracking-[-.043em] sm:text-[26px]">
        Next with {hostName}
      </h2>
      <div className="mt-3.5 flex items-center gap-3.5 sm:mt-5 sm:gap-4">
        <div className="size-[84px] shrink-0 overflow-hidden rounded-[16px] bg-black/5 max-[360px]:size-[70px] sm:size-[104px]">
          <EventCoverVisual
            coverImage={next.coverImage}
            title={next.title}
            category={next.category}
            size="thumb"
          />
        </div>
        <div className="min-w-0">
          <p className="text-[13px] font-medium leading-snug tracking-[-.01em] text-[#474943] sm:text-[14px]">
            {dateLabel.replace(/ \d{4}$/, '')} · {time}
          </p>
          <h3 className="mt-0.5 text-[18px] font-semibold leading-tight tracking-[-.038em] sm:mt-1 sm:text-[22px]">
            {next.title}
          </h3>
          <p className="mt-1 text-[13px] leading-snug text-[#565851] sm:text-[14px]">
            {next.locationName}
          </p>
          <p className="mt-1 text-[13px] font-semibold text-[#245C3C] sm:text-[14px]">
            {booked === 'CONFIRMED'
              ? 'You’re in'
              : booked === 'WAITLISTED'
                ? 'On the waitlist'
                : booked === 'OFFERED'
                  ? 'Spot offered'
                  : booked === 'PENDING_PAYMENT'
                    ? 'Payment pending'
                    : next.isFull
                      ? 'Waitlist open'
                      : formatSgd(next.priceCents)}
          </p>
        </div>
      </div>
      <Link
        href={next.passHref || '/e/' + encodeURIComponent(next.slug)}
        prefetch={false}
        className={action}
      >
        {cta}
        <ArrowRight className="size-[19px]" aria-hidden />
      </Link>
    </section>
  )
}

export function SessionRecap({ session, feedback, next, hasPhoto, children }: RecapProps) {
  const [again, setAgain] = useState(feedback.initialFeedback?.wouldJoinAgain)
  return (
    <main className="mx-auto grid w-full max-w-[620px] grid-cols-[minmax(0,1fr)] items-start gap-y-[18px] px-[5%] pb-10 pt-[18px] text-[#11120F] [overflow-wrap:anywhere] sm:gap-y-7 sm:px-8 sm:pt-8 lg:max-w-[1200px] lg:grid-cols-[minmax(0,1.23fr)_minmax(0,1fr)] lg:gap-x-[clamp(48px,6vw,92px)] lg:px-12 lg:pt-[clamp(36px,6vh,72px)]">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-[#276444] sm:text-sm">
          <CheckCircle2 className="size-[16px]" aria-hidden />
          {session.attendanceLabel}
          <span className="font-normal text-[#585A54]">· &nbsp;{session.dateLabel}</span>
        </p>
        <h1 className="mt-1.5 text-balance text-[clamp(32px,9.3vw,42px)] font-semibold leading-[1.06] tracking-[-.055em] lg:mt-2.5 lg:text-[clamp(43px,4.1vw,56px)]">
          {feedback.eventTitle}
        </h1>
        <p className="mb-4 mt-1.5 text-[15px] leading-snug tracking-[-.016em] text-[#54564F] sm:mb-6 sm:mt-2 sm:text-[17px]">
          with {feedback.hostName}
        </p>
        <GroupPhoto session={session} feedback={feedback} hasPhoto={hasPhoto} />
        {session.passportStart && (
          <PassportLink
            role="attended"
            className="mt-4"
            stamp={{
              id: feedback.hostedEventId,
              category: session.category,
              title: feedback.eventTitle,
              startsAt: session.passportStart,
            }}
          />
        )}
      </div>
      <div className="min-w-0 lg:pt-9">
        <SessionFeedbackCard {...feedback} onSaved={setAgain} />
        <div className="mt-4 border-y border-black/15 py-4 sm:mt-7 sm:py-7">
          <NextSession next={next} hostName={feedback.hostName} again={again} />
        </div>
        <details className="group">
          <summary className="flex min-h-[50px] cursor-pointer list-none items-center gap-2.5 text-[14px] font-semibold tracking-[-.015em] [&::-webkit-details-marker]:hidden sm:min-h-16 sm:text-[15px]">
            <ReceiptText className="size-[18px]" aria-hidden />
            Session details &amp; receipt
            <ChevronDown className="ml-auto size-[18px] group-open:rotate-180" aria-hidden />
          </summary>
          <div className="mb-5 space-y-3.5">
            <div className="text-sm">
              <p className="font-medium">{session.locationName}</p>
              <p className="mt-1 text-[#55574F]">
                {session.dateLabel} · {session.timeLabel}
              </p>
            </div>
            {children}
          </div>
        </details>
        <div className="flex items-center justify-between gap-3">
          <SafetyReportButton
            hostedEventId={feedback.hostedEventId}
            hostId={feedback.hostId}
            targetLabel={feedback.eventTitle}
            defaultEmail={feedback.attendeeEmail}
            label="Report a safety issue"
          />
          {feedback.preview && <span className="text-xs text-[#696A65]">Local preview</span>}
        </div>
      </div>
    </main>
  )
}
