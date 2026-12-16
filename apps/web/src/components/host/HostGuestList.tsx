'use client'

import { useId, useState } from 'react'
import { Check, ChevronDown, ShieldBan, Undo2, UserMinus, UserPlus } from 'lucide-react'
import { formatSgd } from '@/lib/hosted-events'
import type { RosterRsvpItem } from './EventRosterClient'

type GuestAction = (guest: RosterRsvpItem) => void

interface HostGuestListProps {
  guests: RosterRsvpItem[]
  waitlistPositions: Map<string, number>
  blockedEmails: Set<string>
  blockBusyEmail: string | null
  busyId: string | null
  isCancelled: boolean
  priceCents: number
  onToggleCheckIn: GuestAction
  onRelease: GuestAction
  onPromote: GuestAction
  onToggleBlock: GuestAction
}

const columns =
  'min-w-0 grid-cols-[minmax(0,1fr)_auto_2.5rem] items-center sm:grid-cols-[minmax(0,1fr)_8rem_6.5rem_6.75rem_2.75rem] lg:grid-cols-[minmax(0,1fr)_10rem_9rem_7rem_2.75rem]'
const buttonStyle =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border px-3.5 py-2 text-[13px] font-medium transition-colors hover:border-black/40 disabled:cursor-wait disabled:opacity-50'
const quietButton = `${buttonStyle} border-black/15 bg-white`
const avatarTones = ['bg-[#EDE4BB]', 'bg-[#DDE4D2]', 'bg-[#E9DECF]', 'bg-[#DDDFE9]', 'bg-[#F0D9CE]']
const time = new Intl.DateTimeFormat('en-SG', {
  timeZone: 'Asia/Singapore',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

function guestAvatar(name: string) {
  const words = name.trim().split(/\s+/)
  const initials = (words[0][0] ?? '') + (words.length > 1 ? words[words.length - 1][0] : '')
  const tone = Array.from(name).reduce((sum, letter) => sum + letter.charCodeAt(0), 0)
  return (
    <span
      aria-hidden
      className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold text-[#393A34] sm:size-10 sm:text-[13px] ${avatarTones[tone % avatarTones.length]}`}
    >
      {initials.toUpperCase()}
    </span>
  )
}

function bookingLabel(status: string, position?: number) {
  switch (status) {
    case 'CONFIRMED':
      return 'Confirmed'
    case 'WAITLISTED':
      return position ? `Waitlist #${position}` : 'Waitlist'
    case 'PENDING_PAYMENT':
      return 'Payment pending'
    case 'OFFERED':
      return 'Offer sent'
    case 'EXPIRED':
      return 'Expired'
    case 'CANCELLED':
      return 'Cancelled'
    default:
      return status.toLowerCase().replaceAll('_', ' ')
  }
}

function GuestRow({
  guest,
  waitlistPositions,
  blockedEmails,
  blockBusyEmail,
  busyId,
  isCancelled,
  priceCents,
  onToggleCheckIn,
  onPromote,
  onRelease,
  onToggleBlock,
}: Omit<HostGuestListProps, 'guests'> & { guest: RosterRsvpItem }) {
  const [expanded, setExpanded] = useState(false)
  const detailsId = useId()
  const emailKey = guest.email.trim().toLowerCase()
  const blocked = blockedEmails.has(emailKey)
  const busy = busyId === guest.id
  const confirmed = guest.status === 'CONFIRMED'
  const waiting = guest.status === 'WAITLISTED'
  const offered = guest.status === 'OFFERED'
  const pending = guest.status === 'PENDING_PAYMENT'
  const arrived = confirmed && Boolean(guest.checkedInAt)
  const booking = bookingLabel(guest.status, waitlistPositions.get(guest.id))
  const canCheckIn = confirmed && !isCancelled
  const canRelease = !isCancelled && ((confirmed && !arrived) || offered || waiting)
  const bookingTone = confirmed
    ? 'text-[#464840]'
    : waiting || pending || offered
      ? 'text-[#855219]'
      : 'text-[#686963]'
  const paid = guest.amountCents > 0
  const paymentLabel = !paid
    ? 'Free'
    : confirmed
      ? `Paid ${formatSgd(guest.amountCents)}`
      : pending
        ? 'Pending'
        : '—'
  const releaseLabel = offered ? 'Pass to next' : waiting ? 'Remove from waitlist' : 'Release spot'

  return (
    <li className="min-w-0">
      <div
        className={`${columns} relative grid py-3 transition-colors hover:bg-black/[0.018] sm:py-3.5`}
      >
        <div className="flex min-w-0 items-center gap-2 pr-1.5 sm:gap-3 sm:pr-3">
          {guestAvatar(guest.name)}
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold tracking-[-0.02em]">{guest.name}</p>
            <p className="mt-0.5 truncate text-xs text-[#62635D] sm:text-[13px]">
              {guest.groupLabel && <>{guest.groupLabel} · </>}
              {guest.ticketCode}
              {guest.goingSolo && ' · Solo'}
            </p>
            {blocked && <p className="mt-0.5 text-xs font-medium text-red-800">Blocked</p>}
          </div>
        </div>
        <span className={`hidden text-[13px] font-medium sm:block ${bookingTone}`}>{booking}</span>
        <span className="hidden text-[13px] tabular-nums text-[#51524C] sm:block">
          {paymentLabel}
        </span>
        <div className="flex items-center justify-center">
          {canCheckIn && !arrived ? (
            <button
              type="button"
              aria-label={`Check in ${guest.name}`}
              disabled={busy}
              onClick={() => onToggleCheckIn(guest)}
              className="relative z-[1] inline-flex min-h-10 min-w-[82px] items-center justify-center rounded-full bg-[#121310] px-3 text-[13px] font-semibold text-white transition-colors hover:bg-[#33342F] disabled:cursor-wait disabled:opacity-60 sm:min-w-[100px]"
            >
              {busy ? 'Saving…' : 'Check in'}
            </button>
          ) : arrived ? (
            <span className="inline-flex min-h-10 items-center justify-center gap-1 whitespace-nowrap text-[12px] font-semibold text-[#186247] sm:gap-1.5 sm:text-[13px]">
              <Check aria-hidden className="size-4" strokeWidth={2.5} />{' '}
              {busy ? 'Saving…' : 'Checked in'}
            </span>
          ) : (
            <>
              <span
                className={`max-w-[96px] text-right text-[13px] font-medium leading-snug sm:hidden ${bookingTone}`}
              >
                {isCancelled ? 'Cancelled' : booking}
              </span>
              <span className="hidden text-sm text-[#777872] sm:block">—</span>
            </>
          )}
        </div>

        {/* The disclosure covers the row, except for the independent check-in button. */}
        <button
          type="button"
          aria-label={`${expanded ? 'Hide' : 'Show'} details for ${guest.name}`}
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => setExpanded(!expanded)}
          className="inline-flex size-10 items-center justify-center rounded-full text-[#565851] before:absolute before:inset-0 hover:text-black sm:size-11"
        >
          <ChevronDown
            aria-hidden
            className={`size-[17px] transition-transform motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`}
          />
        </button>
      </div>
      <div id={detailsId} hidden={!expanded}>
        {expanded && (
          <div className="mb-4 rounded-2xl border border-black/10 bg-white px-4 py-4 [overflow-wrap:anywhere] sm:px-5 sm:py-5">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="text-[15px] font-semibold tracking-tight">{guest.name}</p>
              <p className="text-[13px] font-medium text-[#555750]">
                {booking} · {guest.ticketCode}
              </p>
            </div>
            <dl className="grid min-w-0 gap-x-6 gap-y-3.5 text-sm leading-snug text-[#232520] sm:grid-cols-2 lg:grid-cols-3 [&_dt]:mb-1 [&_dt]:text-xs [&_dt]:font-medium [&_dt]:text-[#62635D]">
              <div>
                <dt>Contact</dt>
                <dd>{guest.email}</dd>
                {guest.phone && <dd>{guest.phone}</dd>}
              </div>
              {(guest.emergencyContactName || guest.emergencyContactPhone) && (
                <div>
                  <dt>Emergency contact</dt>
                  {guest.emergencyContactName && <dd>{guest.emergencyContactName}</dd>}
                  {guest.emergencyContactPhone && <dd>{guest.emergencyContactPhone}</dd>}
                </div>
              )}
              <div>
                <dt>Liability waiver</dt>
                <dd>
                  {guest.waiverSignedName ? `Signed by ${guest.waiverSignedName}` : 'Accepted'}
                </dd>
                <dd>{time.format(new Date(guest.waiverAcceptedAt))} SGT</dd>
              </div>
              <div>
                <dt>Attendance history</dt>
                <dd>{guest.reliability.badgeLabel}</dd>
                {guest.goingSolo && <dd>Coming solo</dd>}
              </div>
              <div>
                <dt>Booking details</dt>
                {guest.groupLabel && <dd>{guest.groupLabel}</dd>}
                <dd>Booked {time.format(new Date(guest.createdAt))} SGT</dd>
                {guest.checkedInAt && (
                  <dd>Checked in {time.format(new Date(guest.checkedInAt))} SGT</dd>
                )}
                {(offered || pending) && guest.expiresAt && (
                  <dd>Held until {time.format(new Date(guest.expiresAt))} SGT</dd>
                )}
                {guest.cancelledAt && (
                  <dd>Cancelled {time.format(new Date(guest.cancelledAt))} SGT</dd>
                )}
              </div>
              <div>
                <dt>Ticket price</dt>
                <dd>{formatSgd(guest.amountCents)}</dd>
                {paid && guest.paidAt && <dd>Paid {time.format(new Date(guest.paidAt))} SGT</dd>}
                {paid && !guest.paidAt && confirmed && <dd>Paid</dd>}
              </div>
            </dl>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-black/10 pt-4">
              {canCheckIn && arrived && (
                <button
                  type="button"
                  className={quietButton}
                  disabled={busy}
                  onClick={() => onToggleCheckIn(guest)}
                >
                  <Undo2 className="size-4" aria-hidden />
                  Undo check-in
                </button>
              )}
              {!isCancelled && waiting && (
                <button
                  type="button"
                  className={`${buttonStyle} border-transparent bg-[#F4EB7A] text-black hover:bg-[#EBE063]`}
                  disabled={busy}
                  onClick={() => onPromote(guest)}
                >
                  <UserPlus className="size-4" aria-hidden />
                  {priceCents > 0 ? 'Send offer' : 'Promote'}
                </button>
              )}
              {canRelease && (
                <button
                  type="button"
                  className={quietButton}
                  disabled={busy}
                  onClick={() => onRelease(guest)}
                >
                  <UserMinus className="size-4" aria-hidden />
                  {releaseLabel}
                </button>
              )}
              <button
                type="button"
                className={`${quietButton} text-[#8F3330] sm:ml-auto`}
                aria-label={`${blocked ? 'Unblock' : 'Block'} ${guest.name}`}
                disabled={blockBusyEmail === emailKey}
                onClick={() => onToggleBlock(guest)}
              >
                <ShieldBan aria-hidden className="size-4" />
                {blocked ? 'Unblock guest' : 'Block future bookings'}
              </button>
            </div>
          </div>
        )}
      </div>
    </li>
  )
}

export function HostGuestList({ guests, ...controls }: HostGuestListProps) {
  return (
    <div className="min-w-0">
      <div
        aria-hidden
        className={`${columns} hidden pb-2.5 text-xs font-medium text-[#666861] sm:grid`}
      >
        <span>Guest</span>
        <span>Booking</span>
        <span>Payment</span>
        <span className="text-center">Check-in</span>
      </div>
      <ul
        aria-label="Guest list"
        className="min-w-0 divide-y divide-black/10 border-y border-black/10"
      >
        {guests.map((guest) => (
          <GuestRow key={guest.id} guest={guest} {...controls} />
        ))}
      </ul>
    </div>
  )
}
