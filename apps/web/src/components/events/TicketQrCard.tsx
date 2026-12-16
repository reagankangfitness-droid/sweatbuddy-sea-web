'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { QRCodeSVG } from 'qrcode.react'
import { CalendarPlus, CheckCircle2, Clock, Loader2, Lock, Sparkles, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { formatSgd } from '@/lib/hosted-events'

interface TicketQrCardProps {
  slug: string
  ticketCode: string
  status: string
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

export function TicketQrCard({
  slug,
  ticketCode,
  status,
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
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [claiming, setClaiming] = useState(false)

  // If user just returned from Stripe/PayNow and webhook is still settling, poll gently
  useEffect(() => {
    if (status !== 'PENDING_PAYMENT' || polls >= 10) return
    const timer = window.setTimeout(() => {
      setPolls((n) => n + 1)
      router.refresh()
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [status, polls, router])

  // Live 1-second countdown while OFFERED
  useEffect(() => {
    if (status !== 'OFFERED' || !expiresAt) return
    const interval = window.setInterval(() => {
      const current = Date.now()
      setNowMs(current)
      if (current >= new Date(expiresAt).getTime()) {
        router.refresh()
      }
    }, 1000)
    return () => window.clearInterval(interval)
  }, [status, expiresAt, router])

  const isConfirmed = status === 'CONFIRMED'
  const isPending = status === 'PENDING_PAYMENT'
  const isWaitlisted = status === 'WAITLISTED'
  const isOffered = status === 'OFFERED'
  const refundNeedsAttention =
    refundPending && (refundStatus === 'failed' || refundStatus === 'canceled')
  const remainingLabel = isOffered ? formatRemaining(expiresAt, nowMs) : null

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

  return (
    <div className="overflow-hidden rounded-3xl border border-black/15 bg-white shadow-[0_12px_40px_rgba(10,10,10,0.08)]">
      <div className="flex items-center justify-between border-b border-black/10 bg-[#0A0A0A] px-6 py-4 text-white">
        <div className="flex items-center gap-2 text-xs font-semibold">
          {isConfirmed ? (
            <>
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {checkedInAt
                  ? 'Checked in'
                  : promotedFromWaitlist
                    ? 'Confirmed from waitlist'
                    : 'Spot confirmed'}
                {groupLabel ? ` · ${groupLabel}` : ''}
              </span>
            </>
          ) : isOffered ? (
            <>
              <Sparkles className="h-4 w-4" />
              <span>Spot held for you{remainingLabel ? ` · ${remainingLabel} left` : ''}</span>
            </>
          ) : isWaitlisted ? (
            <>
              <Clock className="h-4 w-4" />
              <span>Waitlist {waitlistPosition ? `#${waitlistPosition}` : 'active'}</span>
            </>
          ) : isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Confirming payment...</span>
            </>
          ) : (
            <>
              <XCircle className="h-4 w-4" />
              <span>{status === 'EXPIRED' ? 'Hold expired' : 'Spot released'}</span>
            </>
          )}
        </div>
        <span className="font-mono text-xs font-bold tracking-wider">{ticketCode}</span>
      </div>

      <div className="flex flex-col items-center px-6 py-8 text-center">
        {isConfirmed ? (
          <>
            <div className="rounded-2xl border border-black/10 bg-white p-4 shadow-sm">
              <QRCodeSVG value={qrValue} size={196} level="M" bgColor="#FFFFFF" fgColor="#0A0A0A" />
            </div>
            <p className="mt-4 font-mono text-sm font-bold tracking-widest text-[#0A0A0A]">
              {ticketCode}
            </p>
            <p className="mt-1 text-sm text-[#525252]">
              Show this QR code to the host at check-in ({attendeeName})
            </p>
          </>
        ) : isOffered ? (
          <div className="w-full py-2">
            <div className="mx-auto inline-flex items-center gap-2 rounded-full bg-[#F6F6F5] px-4 py-1.5 font-mono text-xs font-semibold text-[#0A0A0A]">
              <Clock className="h-3.5 w-3.5" />
              {remainingLabel ? `Expires in ${remainingLabel}` : '15-minute exclusive hold'}
            </div>
            <h2 className="mt-4 text-xl font-semibold tracking-tight text-[#0A0A0A]">
              A spot just opened for you!
            </h2>
            <p className="mx-auto mt-2 max-w-xs text-sm text-[#525252]">
              Complete payment via Card or PayNow before the timer ends, or the spot passes
              automatically to the next person in line.
            </p>

            <button
              type="button"
              onClick={handleClaimOffer}
              disabled={claiming}
              className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-85 disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              {claiming
                ? 'Opening Stripe Checkout...'
                : `Claim & Pay ${formatSgd(priceCents)} · Card or PayNow`}
            </button>

            <button
              type="button"
              onClick={handleReleaseSpot}
              disabled={cancelling}
              className="mt-3 inline-flex h-10 w-full items-center justify-center rounded-full border border-black/15 px-4 text-xs font-semibold text-[#525252] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A] disabled:opacity-50"
            >
              {cancelling ? 'Passing spot...' : "Can't make it — pass to next person"}
            </button>
          </div>
        ) : isWaitlisted ? (
          <div className="w-full py-3">
            <p className="font-mono text-4xl font-bold tracking-tight text-[#0A0A0A]">
              #{waitlistPosition ?? '—'}
            </p>
            <p className="mt-2 text-base font-semibold text-[#0A0A0A]">
              You&apos;re on the auto-waitlist
            </p>
            <p className="mx-auto mt-1.5 max-w-xs text-sm text-[#525252]">
              {priceCents > 0
                ? "If a spot opens, we'll email you a private 15-minute link to claim and pay."
                : "If anyone releases their spot, we'll confirm you automatically and email your QR ticket."}
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => router.refresh()}
                className="inline-flex h-10 items-center justify-center rounded-full bg-[#0A0A0A] px-5 text-xs font-semibold text-white hover:bg-[#262626]"
              >
                Refresh status
              </button>
              <button
                type="button"
                onClick={handleReleaseSpot}
                disabled={cancelling}
                className="inline-flex h-10 items-center justify-center rounded-full border border-black/15 px-5 text-xs font-semibold text-[#525252] hover:border-[#0A0A0A] hover:text-[#0A0A0A] disabled:opacity-50"
              >
                {cancelling ? 'Leaving...' : 'Leave waitlist'}
              </button>
            </div>
          </div>
        ) : isPending ? (
          <div className="py-6">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#0A0A0A]" />
            <p className="mt-4 text-base font-semibold text-[#0A0A0A]">
              Waiting for payment confirmation
            </p>
            <p className="mt-1.5 max-w-xs text-sm text-[#525252]">
              PayNow and card confirmations usually finish within a few seconds. This page updates
              automatically.
            </p>
            <button
              type="button"
              onClick={handleClaimOffer}
              disabled={claiming}
              className="mt-5 inline-flex h-11 items-center justify-center rounded-full bg-[#0A0A0A] px-5 text-xs font-semibold text-white disabled:opacity-50"
            >
              {claiming ? 'Opening checkout...' : 'Continue payment'}
            </button>
            <button
              type="button"
              onClick={() => router.refresh()}
              className="mt-5 rounded-full border border-black/15 px-4 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
            >
              Refresh status
            </button>
          </div>
        ) : (
          <div className="py-6">
            <p className="text-base font-semibold text-[#0A0A0A]">
              {refundNeedsAttention
                ? 'Your refund needs attention'
                : refundPending
                  ? 'Your refund is pending'
                : status === 'CANCELLED'
                  ? 'Your spot has been released'
                  : 'This hold has expired'}
            </p>
            <p className="mt-1.5 max-w-xs text-sm text-[#525252]">
              {refundNeedsAttention
                ? 'Your spot is released, but the refund did not complete. Retry your refund below. If it still fails, contact the host for help.'
                : refundPending
                  ? 'Your spot is released and your refund is being processed. Check its status below.'
                : status === 'CANCELLED'
                ? 'Thanks for letting the crew know early—if anyone was on the waitlist, they were notified automatically.'
                : 'Your reservation hold ended. Head back to the event page to grab an open spot or rejoin the waitlist. A payment completed after the hold ends will be refunded.'}
            </p>
            {refundPending && (
              <button
                type="button"
                onClick={handleReleaseSpot}
                disabled={cancelling}
                className="mt-4 rounded-full bg-[#0A0A0A] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {cancelling
                  ? 'Checking refund...'
                  : refundNeedsAttention || !refundStatus
                    ? 'Retry refund'
                    : 'Check refund status'}
              </button>
            )}
            <Link
              href={`/e/${slug}`}
              className="mt-5 inline-flex h-10 items-center justify-center rounded-full bg-[#0A0A0A] px-5 text-xs font-semibold text-white hover:bg-[#262626]"
            >
              Back to event page
            </Link>
          </div>
        )}

        {isConfirmed && (
          <div className="mt-6 w-full space-y-3 border-t border-black/10 pt-5">
            <a
              href={`/api/events/${encodeURIComponent(slug)}/ics`}
              download={`${slug}.ics`}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-85"
            >
              <CalendarPlus className="h-4 w-4" />
              Add to calendar (.ics)
            </a>

            {!checkedInAt &&
              (isPastCancelCutoff && priceCents > 0 ? (
                <p className="rounded-xl border border-black/10 bg-[#F6F6F5] px-3.5 py-2.5 text-center text-xs text-[#525252]">
                  The {cancelCutoffHours}h cancellation cutoff has passed for paid tickets. Message
                  the host if you can&apos;t attend.
                </p>
              ) : !confirmCancel ? (
                <button
                  type="button"
                  onClick={() => setConfirmCancel(true)}
                  className="inline-flex h-10 w-full items-center justify-center rounded-full border border-black/15 px-4 text-xs font-semibold text-[#525252] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
                >
                  Can&apos;t make it? Release my spot
                </button>
              ) : (
                <div className="rounded-2xl border border-black/15 bg-[#F6F6F5] p-4 text-left">
                  <p className="text-xs font-semibold text-[#0A0A0A]">
                    Release your spot for the next person on the waitlist?
                  </p>
                  {priceCents > 0 && (
                    <p className="mt-1 text-[11px] leading-relaxed text-[#525252]">
                      Releasing immediately opens your spot to the waitlist. Reach out to the host
                      if a refund applies under their policy.
                    </p>
                  )}
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleReleaseSpot}
                      disabled={cancelling}
                      className="inline-flex h-9 flex-1 items-center justify-center rounded-full bg-[#0A0A0A] px-3 text-xs font-semibold text-white hover:bg-[#262626] disabled:opacity-50"
                    >
                      {cancelling ? 'Releasing...' : 'Yes, release spot'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(false)}
                      disabled={cancelling}
                      className="inline-flex h-9 items-center justify-center rounded-full border border-black/15 bg-white px-4 text-xs font-semibold text-[#0A0A0A]"
                    >
                      Keep spot
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  )
}
