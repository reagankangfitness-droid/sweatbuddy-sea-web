'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { QRCodeSVG } from 'qrcode.react'
import {
  CalendarPlus,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  Lock,
  ScanLine,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { hasHostedEventEnded } from '@/lib/hosted-event-time'
import { formatSgd } from '@/lib/hosted-events'

interface TicketQrCardProps {
  slug: string
  ticketCode: string
  status: string
  sessionCancelled?: boolean
  sessionEnded?: boolean
  timing?: { startsAt: Date | string; endsAt: Date | string | null }
  attendeeName: string
  groupLabel?: string | null
  qrValue: string
  priceCents: number
  checkedInAt: string | null
  expiresAt: string | null
  waitlistPosition: number | null
  promotedFromWaitlist: boolean
  cancelCutoffHours?: number | null
  isPastCancelCutoff?: boolean
  refundPending?: boolean
  refundStatus?: string | null
}

function formatRemaining(expiresAtIso: string | null, nowMs: number): string | null {
  if (!expiresAtIso) return null
  const diffSec = Math.max(0, Math.floor((new Date(expiresAtIso).getTime() - nowMs) / 1000))
  const mins = Math.floor(diffSec / 60)
  const secs = diffSec % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

function bookingHistory(status: string, checkedInAt: string | null) {
  switch (status) {
    case 'CONFIRMED': {
      if (!checkedInAt)
        return { label: 'Past booking', message: 'No check-in was recorded for this session.' }
      const checkIn = new Date(checkedInAt).toLocaleTimeString('en-SG', {
        timeZone: 'Asia/Singapore',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
      return { label: 'Checked in', message: `You checked in at ${checkIn} SGT.` }
    }
    case 'WAITLISTED':
      return {
        label: 'Waitlist closed',
        message: 'The session ended before a spot opened for you.',
      }
    case 'PENDING_PAYMENT':
      return {
        label: 'Payment unconfirmed',
        message: 'If you paid but didn’t receive confirmation, contact the host with your receipt.',
      }
    case 'CANCELLED':
      return { label: 'Spot released', message: 'Your booking was cancelled.' }
    default:
      return {
        label: 'Hold expired',
        message: 'Your reservation expired without a confirmed spot.',
      }
  }
}

export function TicketQrCard({
  slug,
  ticketCode,
  status,
  sessionCancelled = false,
  sessionEnded = false,
  timing,
  attendeeName,
  groupLabel = null,
  qrValue,
  priceCents,
  checkedInAt,
  expiresAt,
  waitlistPosition,
  promotedFromWaitlist,
  cancelCutoffHours = null,
  isPastCancelCutoff = false,
  refundPending = false,
  refundStatus = null,
}: TicketQrCardProps) {
  const router = useRouter()
  const [polls, setPolls] = useState(0)
  const [nowMs, setNowMs] = useState<number | null>(null)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [claiming, setClaiming] = useState(false)

  const [endedWhileOpen, setEndedWhileOpen] = useState(false)
  const ended = sessionEnded || endedWhileOpen
  const inactive = sessionCancelled || ended

  // A pass left open overnight should turn into a receipt, even before a refresh completes.
  useEffect(() => {
    if (inactive || !timing) return
    function checkEnd() {
      if (!timing || !hasHostedEventEnded(timing)) return
      setEndedWhileOpen(true)
      router.refresh()
    }
    checkEnd()
    const timer = window.setInterval(checkEnd, 30_000)
    document.addEventListener('visibilitychange', checkEnd)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', checkEnd)
    }
  }, [timing, inactive, router])

  // If user just returned from Stripe/PayNow and webhook is still settling, poll gently
  useEffect(() => {
    if (inactive || status !== 'PENDING_PAYMENT' || polls >= 10) return
    const timer = window.setTimeout(() => {
      setPolls((n) => n + 1)
      router.refresh()
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [inactive, status, polls, router])

  // Live 1-second countdown while OFFERED
  useEffect(() => {
    if (inactive || status !== 'OFFERED' || !expiresAt) return
    const interval = window.setInterval(() => {
      const current = Date.now()
      setNowMs(current)
      if (current >= new Date(expiresAt).getTime()) {
        window.clearInterval(interval)
        router.refresh()
      }
    }, 1000)
    return () => window.clearInterval(interval)
  }, [inactive, status, expiresAt, router])

  const isConfirmed = !inactive && status === 'CONFIRMED'
  const isPending = !inactive && status === 'PENDING_PAYMENT'
  const isWaitlisted = !inactive && status === 'WAITLISTED'
  const isOffered = !inactive && status === 'OFFERED'
  const refundNeedsAttention =
    refundPending && (refundStatus === 'failed' || refundStatus === 'canceled')
  const remainingLabel = isOffered && nowMs !== null ? formatRemaining(expiresAt, nowMs) : null

  async function handleReleaseSpot() {
    setCancelling(true)
    try {
      const response = await fetch(
        `/api/events/${encodeURIComponent(slug)}/rsvp/${encodeURIComponent(ticketCode)}/cancel`,
        { method: 'POST' },
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        toast.error(data.error || 'Could not release spot right now.')
        if (refundPending || data.refundPending) router.refresh()
        return
      }
      if (isWaitlisted) {
        toast.success('Removed from waitlist')
      } else if (data.refunded) {
        toast.success(
          data.promotedCount > 0
            ? 'Spot released · full refund issued & waitlist notified'
            : 'Spot released · full refund issued to your original payment method',
        )
      } else if (data.promotedCount > 0) {
        toast.success('Spot released — next person on the waitlist has been notified!')
      } else {
        toast.success('Your spot has been released')
      }
      setConfirmCancel(false)
      router.refresh()
    } catch {
      toast.error('Network error while releasing spot.')
    } finally {
      setCancelling(false)
    }
  }

  async function handleClaimOffer() {
    setClaiming(true)
    try {
      const response = await fetch(
        `/api/events/${encodeURIComponent(slug)}/rsvp/${encodeURIComponent(ticketCode)}/claim`,
        { method: 'POST' },
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        toast.error(data.error || 'Could not claim spot.')
        router.refresh()
        return
      }
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl
        return
      }
      if (data.awaitingPayment) {
        toast.info(
          'Your payment is still being confirmed. We’ll update your pass when it finishes.',
        )
        router.refresh()
        return
      }
      toast.success('Spot confirmed!')
      router.refresh()
    } catch {
      toast.error('Network error while opening checkout.')
    } finally {
      setClaiming(false)
    }
  }
  const inProgress = claiming || cancelling
  const primary =
    'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#F4EB7A] px-5 py-3 text-[15px] font-semibold tracking-[-0.015em] text-[#0A0A0A] transition-colors hover:bg-[#EDE264] disabled:opacity-60'
  const quiet =
    'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-2 text-sm font-medium text-[#585953] underline-offset-4 hover:text-black hover:underline disabled:opacity-60'
  const history =
    status === 'UNAVAILABLE'
      ? {
          label: 'Session unavailable',
          message: 'Contact the host if you have questions about this booking.',
        }
      : ended && !sessionCancelled
        ? bookingHistory(status, checkedInAt)
        : null
  const statusTitle =
    history?.label ??
    (isConfirmed
      ? checkedInAt
        ? 'Checked in'
        : promotedFromWaitlist
          ? 'Confirmed from waitlist'
          : 'Entry pass'
      : isOffered
        ? 'Spot on hold'
        : isWaitlisted
          ? 'Waitlist'
          : isPending
            ? 'Payment pending'
            : sessionCancelled
              ? 'Session cancelled'
              : status === 'EXPIRED'
                ? 'Hold expired'
                : 'Spot released')
  const Icon = history
    ? status === 'CONFIRMED' && checkedInAt
      ? CheckCircle2
      : History
    : isConfirmed
      ? checkedInAt
        ? CheckCircle2
        : ScanLine
      : isOffered || isWaitlisted
        ? Clock
        : isPending
          ? Loader2
          : XCircle

  return (
    <section
      aria-label="Your reservation"
      className="min-w-0 overflow-hidden rounded-[24px] border border-black/10 bg-white shadow-[0_6px_26px_#18191a09] [overflow-wrap:anywhere]"
    >
      <header className="flex items-center justify-between gap-4 bg-[#0A0A0A] px-5 py-[15px] text-white sm:px-6">
        <div className="flex min-w-0 items-center gap-2 text-[14px] font-medium">
          <Icon
            className={`size-[18px] shrink-0 text-[#F4EB7A] ${isPending ? 'motion-safe:animate-spin' : ''}`}
            aria-hidden
          />
          {statusTitle}
        </div>
        <span className="shrink-0 font-mono text-[13px] font-medium tracking-wider">
          {ticketCode}
        </span>
      </header>

      <div className="px-5 pb-3 pt-5 text-center sm:px-6 sm:pt-6">
        {isConfirmed ? (
          <>
            <p className="text-[17px] font-semibold leading-snug tracking-tight">{attendeeName}</p>
            {groupLabel && <p className="mt-1 text-sm text-[#585953]">{groupLabel}</p>}
            <div className="mx-auto flex w-fit max-w-full justify-center p-4 sm:p-5">
              <QRCodeSVG
                role="img"
                aria-label={`Check-in QR code for ${attendeeName}`}
                value={qrValue}
                size={200}
                className="h-auto w-[170px] max-w-full sm:w-[200px]"
                level="M"
                bgColor="#FFFFFF"
                fgColor="#0A0A0A"
              />
            </div>
            <p className="text-[13px] leading-relaxed text-[#585953] sm:text-sm">
              {checkedInAt
                ? 'Your host has checked you in.'
                : 'Show your host this code at check-in.'}
            </p>
            <div
              aria-hidden
              className="relative -mx-5 my-4 border-t border-dashed border-black/20 before:absolute before:-left-2 before:-top-2 before:size-4 before:rounded-full before:border before:border-black/10 before:bg-[#FAF9F6] after:absolute after:-right-2 after:-top-2 after:size-4 after:rounded-full after:border after:border-black/10 after:bg-[#FAF9F6] sm:-mx-6 sm:my-5"
            />
            <a
              href={`/api/events/${encodeURIComponent(slug)}/ics`}
              download={`${slug}.ics`}
              className={primary}
            >
              <CalendarPlus className="size-[18px]" aria-hidden /> Add to calendar
            </a>
          </>
        ) : isOffered ? (
          <>
            <p className="font-mono text-[34px] font-semibold leading-none tracking-tight tabular-nums">
              {remainingLabel ?? 'Spot held'}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[#585953]">
              {priceCents > 0
                ? 'Pay by card or PayNow before your hold ends to confirm your spot.'
                : 'Claim the spot before your hold ends.'}{' '}
              After that, it goes to the next guest.
            </p>
            <button
              type="button"
              onClick={handleClaimOffer}
              disabled={inProgress || remainingLabel === '0:00'}
              className={`mt-6 ${primary}`}
            >
              {priceCents > 0 && <Lock className="size-4" aria-hidden />}
              {claiming
                ? 'Claiming…'
                : priceCents > 0
                  ? `Claim and pay ${formatSgd(priceCents)}`
                  : 'Claim my spot'}
            </button>
          </>
        ) : isWaitlisted ? (
          <>
            {waitlistPosition !== null && (
              <p className="text-[16px] font-medium">
                Your position{' '}
                <span className="mt-1 block text-5xl font-semibold tracking-[-0.055em]">
                  #{waitlistPosition}
                </span>
              </p>
            )}
            <p className="mx-auto mt-3 text-sm leading-relaxed text-[#585953]">
              {priceCents > 0
                ? 'If a spot opens, we’ll email you a link. You’ll have 15 minutes to pay and confirm.'
                : 'If a spot opens, we’ll confirm it automatically and email you a QR ticket.'}
            </p>
            <button type="button" onClick={() => router.refresh()} className={`mt-5 ${primary}`}>
              Refresh status
            </button>
          </>
        ) : isPending ? (
          <>
            <p className="text-sm leading-relaxed text-[#585953]" role="status">
              {polls < 10
                ? 'We’re checking for your payment. Your QR ticket will appear here once it’s confirmed.'
                : 'Still waiting for confirmation. If you already paid, refresh to check the latest status.'}
            </p>
            <button
              type="button"
              onClick={handleClaimOffer}
              disabled={claiming}
              className={`mt-5 ${primary}`}
            >
              {claiming ? 'Opening checkout…' : 'Continue payment'}
            </button>
            <button type="button" onClick={() => router.refresh()} className={quiet}>
              Refresh status
            </button>
          </>
        ) : (
          <div className="pb-2">
            {refundPending && (
              <h2 className="mb-2 text-lg font-semibold leading-tight tracking-tight">
                {refundNeedsAttention ? 'Your refund needs attention' : 'Your refund is pending'}
              </h2>
            )}
            <p className="text-sm leading-relaxed text-[#585953]">
              {refundNeedsAttention
                ? 'The refund did not go through. Try again below or contact the host if you need help.'
                : refundPending
                  ? 'Your refund is being processed. You can check its progress here.'
                  : refundStatus === 'succeeded'
                    ? 'Your refund has been issued to your original payment method.'
                    : sessionCancelled
                      ? 'The host cancelled this session. This pass is no longer valid.'
                      : history
                        ? history.message
                        : status === 'CANCELLED'
                          ? 'Your booking was cancelled. You can return to the session page to check availability.'
                          : 'Return to the session page to check for open spots or join the waitlist. Payments completed after the hold expires will be refunded.'}
            </p>
            {refundPending && (
              <button
                type="button"
                onClick={handleReleaseSpot}
                disabled={cancelling}
                className={`mt-5 ${primary}`}
              >
                {cancelling
                  ? 'Checking refund…'
                  : refundNeedsAttention || !refundStatus
                    ? 'Retry refund'
                    : 'Check refund status'}
              </button>
            )}
            {history && status === 'CONFIRMED' && checkedInAt ? (
              <a href="#feedback" className={`mt-5 ${primary}`}>
                Session feedback
              </a>
            ) : (
              <Link
                href={history ? '/me?view=history' : `/e/${slug}`}
                className={refundPending ? quiet : `mt-5 ${primary}`}
              >
                {history ? 'Past bookings' : 'Back to session'}
              </Link>
            )}
          </div>
        )}

        {((isConfirmed && !checkedInAt) || isOffered || isWaitlisted) &&
          (isConfirmed && isPastCancelCutoff && priceCents > 0 ? (
            <p className="my-3 text-[13px] leading-relaxed text-[#585953]">
              The {cancelCutoffHours ? `${cancelCutoffHours}-hour ` : ''}cancellation deadline has
              passed. Contact your host if you can’t attend.
            </p>
          ) : confirmCancel ? (
            <div className="mb-2 mt-4 rounded-2xl bg-[#FAF9F6] p-4 text-left">
              <p className="text-sm font-semibold">
                {isWaitlisted
                  ? 'Leave the waitlist?'
                  : isOffered
                    ? 'Pass this spot to the next person?'
                    : 'Release your spot?'}
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-[#585953]">
                {isWaitlisted
                  ? 'You’ll lose your current position.'
                  : 'Another guest may take your place.'}
                {isConfirmed &&
                  priceCents > 0 &&
                  ' Eligible refunds go back to your original payment method.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  disabled={inProgress}
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-[#0A0A0A] px-3 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {isWaitlisted ? 'Stay on list' : 'Keep spot'}
                </button>
                <button
                  type="button"
                  onClick={handleReleaseSpot}
                  disabled={inProgress}
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-black/15 bg-white px-3 text-sm font-medium disabled:opacity-60"
                >
                  {cancelling
                    ? 'Updating…'
                    : isWaitlisted
                      ? 'Yes, leave'
                      : isOffered
                        ? 'Pass spot'
                        : 'Release spot'}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={inProgress}
              className={`mt-1 ${quiet}`}
              onClick={() => setConfirmCancel(true)}
            >
              {isWaitlisted
                ? 'Leave waitlist'
                : isOffered
                  ? 'Pass to the next guest'
                  : 'Release my spot'}
            </button>
          ))}
      </div>
    </section>
  )
}
