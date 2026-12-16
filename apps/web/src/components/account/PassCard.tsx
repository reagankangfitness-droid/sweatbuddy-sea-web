'use client'

import Link from 'next/link'
import * as Dialog from '@radix-ui/react-dialog'
import { QRCodeSVG } from 'qrcode.react'
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  MapPin,
  QrCode,
  UsersRound,
  X,
} from 'lucide-react'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import { isPosterCover } from '@/lib/poster-studio'
import type { MyTicketItem } from '@/lib/my-passes'
import {
  directionsFor,
  offerDeadline,
  passPath,
  passTime,
  type Pass,
  type PassState,
} from '@/lib/pass-state'

const pill =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-4 text-[14px] font-semibold leading-tight tracking-[-0.015em] sm:px-6 sm:text-[15px]'
const primary = pill + ' bg-[#F4EB7A] text-[#131410] hover:bg-[#EBE063]'
const secondary = pill + ' border border-black/20 bg-white hover:border-black/50 hover:bg-[#FAF9F6]'
const labels: Record<PassState, string> = {
  confirmed: 'Confirmed',
  'checked-in': 'Checked in',
  pending: 'Payment pending',
  offered: 'Spot offered',
  waiting: 'Waitlisted',
  attended: 'Attended',
  ended: 'Session ended',
  closed: 'Booking closed',
  cancelled: 'Session cancelled',
  released: 'Spot released',
  expired: 'Hold expired',
  unavailable: 'Unavailable',
}
function Divider() {
  return (
    <div
      aria-hidden
      className="relative border-t border-dashed border-black/20 before:absolute before:-left-[10px] before:-top-[10px] before:size-[19px] before:rounded-full before:border before:border-black/10 before:bg-[#FAF9F6] after:absolute after:-right-[10px] after:-top-[10px] after:size-[19px] after:rounded-full after:border after:border-black/10 after:bg-[#FAF9F6]"
    />
  )
}

function QuickPass({
  ticket,
  origin,
  now,
  compact,
}: {
  ticket: MyTicketItem
  origin: string
  now: number
  compact: boolean
}) {
  const { event } = ticket
  const { date, time } = passTime(ticket, now)
  const path = passPath(ticket)
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button
          type="button"
          aria-label={`Show QR for ${event.title}`}
          className={compact ? secondary + ' min-h-11' : primary + ' flex-1'}
        >
          <QrCode className="size-[19px] shrink-0" aria-hidden /> Show QR
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[65] bg-black/65 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[66] max-h-[94dvh] w-[min(91vw,416px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-[26px] bg-white text-center text-[#11120F] shadow-2xl outline-none [overflow-wrap:anywhere]">
          <div className="flex items-center justify-between gap-3 bg-[#10110F] py-2 pl-5 pr-2.5 text-white">
            <div className="flex items-center gap-2.5 text-[15px] font-medium">
              <QrCode className="size-[19px] text-[#F4EB7A]" aria-hidden />
              Check-in pass
            </div>
            <Dialog.Close
              aria-label="Close QR"
              className="grid size-11 place-items-center rounded-full hover:bg-white/15"
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="px-5 pt-6">
            <Dialog.Title className="text-balance text-[25px] font-semibold leading-[1.1] tracking-[-0.045em]">
              {event.title}
            </Dialog.Title>
            <p className="mt-2 text-[14px] text-[#555650]">
              {date} · {time}
            </p>
            <div className="mx-auto my-3 grid w-fit max-w-full place-items-center rounded-2xl bg-white p-4">
              <QRCodeSVG
                role="img"
                aria-label={`Check-in QR code for ${ticket.attendeeName}`}
                value={origin + path}
                size={256}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#0A0A0A"
                className="h-auto w-[min(56vw,32dvh,248px)] max-w-full"
              />
            </div>
            <p className="text-[19px] font-semibold tracking-[-0.035em]">{ticket.attendeeName}</p>
            {ticket.groupLabel && (
              <p className="mt-1 text-sm text-[#585953]">{ticket.groupLabel}</p>
            )}
            <p className="mt-1 font-mono text-[13px] font-medium tracking-[0.12em] text-[#52534C]">
              {ticket.ticketCode}
            </p>
            <Dialog.Description className="mb-5 mt-3 text-[14px] text-[#585953]">
              Show this code at check-in.
            </Dialog.Description>
          </div>
          <Divider />
          <div className="p-4">
            <Dialog.Close className={primary + ' w-full'}>Done</Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function Status({ pass, overlay = false }: { pass: Pass; overlay?: boolean }) {
  const { state, ticket } = pass
  const ok = state === 'confirmed' || state === 'checked-in' || state === 'attended'
  const waiting = state === 'offered' || state === 'waiting' || state === 'pending'
  const Icon = ok ? Check : waiting ? Clock3 : null
  return (
    <span
      className={`inline-flex w-fit items-center gap-1.5 text-[13px] font-medium tracking-[-0.01em] ${overlay ? 'rounded-full bg-[#10110F]/85 px-3 py-1.5 text-white backdrop-blur-md' : ok ? 'text-[#246344]' : waiting ? 'text-[#80551D]' : 'text-[#696B62]'}`}
    >
      {Icon && (
        <Icon
          aria-hidden
          strokeWidth={2.4}
          className={`size-4 ${overlay ? 'text-[#F4EB7A]' : ''}`}
        />
      )}
      {!overlay && state === 'waiting' && ticket.waitlistPosition
        ? `Waitlist · #${ticket.waitlistPosition}`
        : labels[state]}
    </span>
  )
}

function Host({ ticket }: { ticket: MyTicketItem }) {
  const { hostHandle, hostName } = ticket.event
  return (
    <p className="mt-1.5 text-[14px] text-[#5C5E57]">
      Hosted by{' '}
      {hostHandle ? (
        <Link
          href={`/h/${hostHandle}`}
          className="font-medium text-[#252621] underline-offset-4 hover:underline"
        >
          {hostName}
        </Link>
      ) : (
        hostName
      )}
    </p>
  )
}

function PassActions({
  pass,
  origin,
  now,
  compact,
}: {
  pass: Pass
  origin: string
  now: number
  compact: boolean
}) {
  const { ticket, state } = pass
  const path = passPath(ticket)
  const qr = state === 'confirmed'
  const waiting = state === 'waiting' || state === 'offered' || state === 'pending'
  const attended = state === 'attended'
  const action =
    state === 'waiting'
      ? 'Manage waitlist'
      : state === 'offered'
        ? 'Review offer'
        : state === 'pending'
          ? 'Check payment'
          : state === 'cancelled' && ticket.amountCents > 0
            ? 'View refund details'
            : 'Details'
  return (
    <>
      {qr && <QuickPass ticket={ticket} now={now} origin={origin} compact={compact} />}
      {attended && (
        <>
          <Link href={path} prefetch={false} className={primary}>
            View recap
          </Link>
          <Link
            href={path + '#feedback'}
            prefetch={false}
            className="inline-flex min-h-11 items-center gap-1 px-1 text-[14px] font-medium hover:underline"
          >
            {ticket.hasFeedback ? 'View feedback' : 'Leave feedback'}
          </Link>
        </>
      )}
      {!attended && (
        <Link
          href={path}
          prefetch={false}
          aria-label={action + ' for ' + ticket.event.title}
          className={
            waiting
              ? primary + ' w-full sm:w-auto'
              : compact
                ? 'inline-flex min-h-11 items-center justify-center gap-1 px-2 text-[14px] font-medium hover:underline'
                : secondary + (!qr ? ' w-full' : '')
          }
        >
          {action}
          {(waiting || compact || !qr) && <ChevronRight className="size-4" aria-hidden />}
        </Link>
      )}
    </>
  )
}

type Props = { pass: Pass; now: number; origin: string }

export function FeaturedPass({ pass, now, origin }: Props) {
  const { ticket, state } = pass
  const { event } = ticket
  const { relative, date, time } = passTime(ticket, now)
  const poster = isPosterCover(event.coverImage)
  const wait = state === 'waiting'
  return (
    <article className="isolate grid min-w-0 overflow-hidden rounded-[25px] border border-[#E2E2DA] bg-white shadow-[0_3px_14px_#28282105] [overflow-wrap:anywhere] md:grid-cols-[minmax(0,0.96fr)_minmax(0,1.04fr)] md:rounded-[28px]">
      <div
        className={`relative min-w-0 overflow-hidden bg-black/5 ${poster ? 'aspect-square md:aspect-auto md:min-h-[340px]' : 'aspect-[1.92] sm:aspect-[2.05] md:aspect-auto md:min-h-[322px] lg:min-h-[342px]'}`}
      >
        <div className="absolute inset-0" aria-hidden>
          <EventCoverVisual
            coverImage={event.coverImage}
            title={event.title}
            category={event.category}
            dateLabel={date}
            size="poster"
            subtitle={event.locationName}
          />
        </div>
        {!poster && (
          <div className="absolute left-4 top-4 lg:left-5 lg:top-5">
            <Status pass={pass} overlay />
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-col justify-between">
        <div className="flex flex-1 flex-col justify-center px-[18px] py-5 sm:px-6 md:py-6 lg:px-8 lg:py-7">
          {(poster || relative) && (
            <div className="mb-2 flex flex-wrap items-center gap-3 text-[14px] font-medium tracking-[-0.01em] text-[#5E6058]">
              {poster && <Status pass={pass} />}
              {relative && <span>{relative}</span>}
            </div>
          )}
          <h2 className="text-balance text-[clamp(23px,6.9vw,30px)] font-semibold leading-[1.08] tracking-[-0.048em] lg:text-[35px]">
            <Link
              href={passPath(ticket)}
              prefetch={false}
              className="hover:underline hover:decoration-2 hover:underline-offset-4"
            >
              {event.title}
            </Link>
          </h2>
          <Host ticket={ticket} />
          <div className="mt-5 space-y-3 text-[14px] leading-snug tracking-[-0.01em] sm:text-[15px]">
            <div className="flex items-start gap-2.5">
              <CalendarDays className="mt-px size-[17px] shrink-0" aria-hidden />
              <span>
                {date} · <span className="inline-block">{time}</span>
              </span>
            </div>
            <a
              href={directionsFor(ticket)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={'Directions to ' + event.locationName}
              className="flex w-fit items-start gap-2.5 underline-offset-4 hover:underline"
            >
              <MapPin className="mt-px size-[17px] shrink-0" aria-hidden />
              <span>
                {event.locationName}
                {'\u00a0'}
                <ArrowUpRight aria-hidden className="inline size-3.5 align-[-2px]" />
              </span>
            </a>
            {ticket.groupLabel && (
              <div className="flex gap-2.5">
                <UsersRound aria-hidden className="mt-px size-[17px] shrink-0" />
                {ticket.groupLabel}
              </div>
            )}
          </div>
          {wait && (
            <p className="mt-5 rounded-2xl bg-[#F6F5EA] p-4 text-[14px] leading-relaxed text-[#45473F]">
              {ticket.waitlistPosition ? (
                <strong className="mb-0.5 block text-[16px] font-semibold tracking-tight text-[#161713]">
                  You’re #{ticket.waitlistPosition} on the waitlist
                </strong>
              ) : null}
              {event.priceCents > 0
                ? 'If a spot opens up, we’ll email you a time-limited offer to book it.'
                : 'If a spot opens up for you, we’ll confirm it automatically and email you a QR pass.'}
            </p>
          )}
          {state === 'offered' && ticket.expiresAt && (
            <p className="mt-4 rounded-xl bg-[#FBF5D5] p-3 text-sm font-medium">
              Claim your spot by {offerDeadline(ticket.expiresAt, now)}.
            </p>
          )}
          {state === 'pending' && (
            <p className="mt-4 text-sm text-[#5C5D55]">
              Your QR code will appear once payment is confirmed.
            </p>
          )}
        </div>
        <Divider />
        <div className="flex flex-wrap items-center gap-2.5 px-[18px] py-4 sm:px-6 lg:px-8 lg:py-5">
          <PassActions pass={pass} origin={origin} now={now} compact={false} />
        </div>
      </div>
    </article>
  )
}

export function PassRow({ pass, now, origin }: Props) {
  const { ticket, state } = pass
  const { event } = ticket
  const { date, time } = passTime(ticket, now)
  return (
    <article className="grid min-w-0 grid-cols-[76px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 border-b border-black/10 py-5 first:pt-0 last:border-b-0 sm:grid-cols-[108px_minmax(0,1fr)] sm:gap-x-5 md:grid-cols-[120px_minmax(0,1fr)_auto] md:py-6">
      <div
        className="aspect-square w-full self-start overflow-hidden rounded-[16px] bg-black/5 md:aspect-[1.15]"
        aria-hidden
      >
        <EventCoverVisual
          coverImage={event.coverImage}
          title={event.title}
          category={event.category}
          size="thumb"
        />
      </div>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <Status pass={pass} />
        <h3 className="mt-1 text-[19px] font-semibold leading-[1.15] tracking-[-0.04em] sm:text-[23px]">
          <Link href={passPath(ticket)} prefetch={false} className="hover:underline">
            {event.title}
          </Link>
        </h3>
        <p className="mt-1.5 text-[13px] leading-snug text-[#585A53] sm:text-sm">
          {date} · {time}
        </p>
        <p className="mt-1 text-[13px] leading-snug text-[#585A53] sm:text-sm">
          {event.locationName}
          {ticket.groupLabel ? ' · ' + ticket.groupLabel : ''}
        </p>
        {state === 'offered' && ticket.expiresAt && (
          <p className="mt-1 text-sm font-medium">
            Claim by {offerDeadline(ticket.expiresAt, now)}
          </p>
        )}
      </div>
      <div className="col-span-2 flex flex-wrap items-center gap-2 md:col-span-1 md:justify-self-end">
        <PassActions pass={pass} origin={origin} now={now} compact />
      </div>
    </article>
  )
}
