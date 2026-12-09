'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { QRCodeSVG } from 'qrcode.react'
import {
  CalendarPlus,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  Sparkles,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { formatSgd } from '@/lib/hosted-events'

interface TicketQrCardProps {
  slug: string
  ticketCode: string
  status: string
  attendeeName: string
  qrValue: string
  priceCents: number
  checkedInAt: string | null
  expiresAt: string | null
  waitlistPosition: number | null
  promotedFromWaitlist: boolean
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
  qrValue,
  priceCents,
  checkedInAt,
  expiresAt,
  waitlistPosition,
  promotedFromWaitlist,
}: TicketQrCardProps) {
  const router = useRouter()
  const [polls, setPolls] = useState(0)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [claiming, setClaiming] = useState(false)

  useEffect(() => {
    if (status !== 'PENDING_PAYMENT' || polls >= 10) return
    const timer = window.setTimeout(() => {
      setPolls((n) => n + 1)
      router.refresh()
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [status, polls, router])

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
        return
      }
      if (isWaitlisted) {
        toast.success('REMOVED FROM WAITLIST')
      } else if (data.promotedCount > 0) {
        toast.success('SPOT RELEASED — NEXT IN LINE NOTIFIED!')
      } else {
        toast.success('SPOT RELEASED')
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
      toast.success('SPOT CONFIRMED!')
      router.refresh()
    } catch {
      toast.error('Network error while opening checkout.')
    } finally {
      setClaiming(false)
    }
  }

  return (
    <div className="zine-box-lg overflow-hidden">
      {/* Y2K Race Bib / Boarding Pass Top Bar */}
      <div className="flex items-center justify-between border-b-2 border-[#0A0A0A] bg-[#0A0A0A] px-5 py-3.5 text-white">
        <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider">
          {isConfirmed ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-[#CCFF00]" />
              <span className="text-[#CCFF00]">
                {checkedInAt
                  ? 'Checked in'
                  : promotedFromWaitlist
                    ? 'Confirmed from waitlist'
                    : 'Spot confirmed'}
              </span>
            </>
          ) : isOffered ? (
            <>
              <Sparkles className="h-4 w-4 text-[#CCFF00]" />
              <span className="text-[#CCFF00]">
                Spot held{remainingLabel ? ` · ${remainingLabel}` : ''}
              </span>
            </>
          ) : isWaitlisted ? (
            <>
              <Clock className="h-4 w-4 text-[#CCFF00]" />
              <span>Waitlist {waitlistPosition ? `#${waitlistPosition}` : 'active'}</span>
            </>
          ) : isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-[#CCFF00]" />
              <span>Confirming payment...</span>
            </>
          ) : (
            <>
              <XCircle className="h-4 w-4 text-white/70" />
              <span>{status === 'EXPIRED' ? 'Hold expired' : 'Spot released'}</span>
            </>
          )}
        </div>
        <span className="rounded-[2px] bg-[#CCFF00] px-2 py-0.5 font-mono text-xs font-bold tracking-widest text-[#0A0A0A]">
          {ticketCode}
        </span>
      </div>

      {/* Technical Coordinate Sub-strip */}
      <div className="flex items-center justify-between border-b border-black/15 bg-[#EBEAE4] px-5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#404040]">
        <span>SWEATBUDDIES // SG PASS</span>
        <span>01°21&apos;N 103°49&apos;E</span>
      </div>

      {/* Main Pass Body */}
      <div className="flex flex-col items-center px-6 py-7 text-center">
        {isConfirmed ? (
          <>
            <div className="relative rounded-[2px] border-2 border-[#0A0A0A] bg-white p-4 shadow-[4px_4px_0_#CCFF00,5px_5px_0_#0A0A0A]">
              <QRCodeSVG
                value={qrValue}
                size={196}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#0A0A0A"
              />
            </div>
            <p className="mt-5 font-mono text-2xl font-bold tracking-[0.16em] text-[#0A0A0A]">
              {ticketCode}
            </p>
            <p className="mt-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#525252]">
              ATTENDEE: {attendeeName}
            </p>
            <p className="mt-1 text-xs text-[#525252]">
              Show this bib pass to your host at door check-in
            </p>
          </>
        ) : isOffered ? (
          <div className="w-full py-2">
            <div className="mx-auto inline-flex items-center gap-2 rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-[#CCFF00] px-3.5 py-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] shadow-[2px_2px_0_#0A0A0A]">
              <Clock className="h-3.5 w-3.5" />
              {remainingLabel ? `EXPIRES IN ${remainingLabel}` : '15-MINUTE EXCLUSIVE HOLD'}
            </div>
            <h2 className="mt-4 text-xl font-bold uppercase tracking-tight text-[#0A0A0A]">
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
              className="zine-btn mt-6 inline-flex h-12 w-full items-center justify-center gap-2 bg-[#CCFF00] px-5 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-[#CCFF00] disabled:opacity-50"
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
              className="zine-btn mt-3 inline-flex h-10 w-full items-center justify-center bg-white px-4 font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#EBEAE4] disabled:opacity-50"
            >
              {cancelling ? 'Passing spot...' : "Can't make it — pass to next person"}
            </button>
          </div>
        ) : isWaitlisted ? (
          <div className="w-full py-3">
            <div className="mx-auto inline-block rounded-[2px] border-2 border-[#0A0A0A] bg-[#CCFF00] px-5 py-2 font-mono text-4xl font-bold tracking-tight text-[#0A0A0A] shadow-[4px_4px_0_#0A0A0A]">
              #{waitlistPosition ?? '—'}
            </div>
            <p className="mt-4 font-mono text-sm font-bold uppercase tracking-wider text-[#0A0A0A]">
              You&apos;re on the auto-waitlist
            </p>
            <p className="mx-auto mt-1.5 max-w-xs text-sm text-[#525252]">
              {priceCents > 0
                ? "If a spot opens, we'll email you a private 15-minute link to claim and pay."
                : "If anyone releases their spot, we'll confirm you automatically and email your QR pass."}
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => router.refresh()}
                className="zine-btn inline-flex h-10 items-center justify-center bg-[#0A0A0A] px-5 font-mono text-xs font-bold uppercase tracking-wider text-[#CCFF00]"
              >
                Refresh status
              </button>
              <button
                type="button"
                onClick={handleReleaseSpot}
                disabled={cancelling}
                className="zine-btn inline-flex h-10 items-center justify-center bg-white px-5 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#EBEAE4] disabled:opacity-50"
              >
                {cancelling ? 'Leaving...' : 'Leave waitlist'}
              </button>
            </div>
          </div>
        ) : isPending ? (
          <div className="py-6">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#0A0A0A]" />
            <p className="mt-4 font-mono text-sm font-bold uppercase text-[#0A0A0A]">
              Waiting for payment confirmation
            </p>
            <p className="mt-1.5 max-w-xs text-sm text-[#525252]">
              PayNow and card confirmations usually finish within a few seconds. This page updates
              automatically.
            </p>
            <button
              type="button"
              onClick={() => router.refresh()}
              className="zine-btn mt-5 bg-white px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#CCFF00]"
            >
              Refresh status
            </button>
          </div>
        ) : (
          <div className="py-6">
            <p className="font-mono text-sm font-bold uppercase text-[#0A0A0A]">
              {status === 'CANCELLED' ? 'Your spot has been released' : 'This hold has expired'}
            </p>
            <p className="mt-1.5 max-w-xs text-sm text-[#525252]">
              {status === 'CANCELLED'
                ? 'Thanks for letting the crew know early—if anyone was on the waitlist, they were notified automatically.'
                : 'The 15-minute hold ended. Head back to the event page to grab an open spot or rejoin the waitlist.'}
            </p>
            <Link
              href={`/e/${slug}`}
              className="zine-btn mt-5 inline-flex h-10 items-center justify-center bg-[#0A0A0A] px-5 font-mono text-xs font-bold uppercase tracking-wider text-[#CCFF00]"
            >
              Back to event page
            </Link>
          </div>
        )}
      </div>

      {/* Perforated Receipt Tear Line + Ticket Actions */}
      {isConfirmed && (
        <div className="relative border-t-2 border-dashed border-[#0A0A0A] bg-[#F6F5F0] px-6 py-5">
          <div className="space-y-3">
            <a
              href={`/api/events/${encodeURIComponent(slug)}/ics`}
              download={`${slug}.ics`}
              className="zine-btn inline-flex h-11 w-full items-center justify-center gap-2 bg-[#CCFF00] px-5 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-[#CCFF00]"
            >
              <CalendarPlus className="h-4 w-4" />
              Add to calendar (.ics)
            </a>

            {!checkedInAt &&
              (!confirmCancel ? (
                <button
                  type="button"
                  onClick={() => setConfirmCancel(true)}
                  className="zine-btn inline-flex h-10 w-full items-center justify-center bg-white px-4 font-mono text-[11px] font-bold uppercase tracking-wider text-[#525252] hover:text-[#0A0A0A]"
                >
                  Can&apos;t make it? Release my spot
                </button>
              ) : (
                <div className="rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white p-4 text-left shadow-[2px_2px_0_#0A0A0A]">
                  <p className="font-mono text-xs font-bold uppercase text-[#0A0A0A]">
                    Release your spot to the waitlist?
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
                      className="zine-btn inline-flex h-9 flex-1 items-center justify-center bg-[#0A0A0A] px-3 font-mono text-[11px] font-bold uppercase tracking-wider text-[#CCFF00] disabled:opacity-50"
                    >
                      {cancelling ? 'Releasing...' : 'Yes, release spot'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(false)}
                      disabled={cancelling}
                      className="zine-btn inline-flex h-9 items-center justify-center bg-white px-4 font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
                    >
                      Keep spot
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  )
}
