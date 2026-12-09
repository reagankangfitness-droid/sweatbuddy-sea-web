'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, CheckCircle2, Clock, Lock, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { formatSgd } from '@/lib/hosted-events'

interface EventRsvpFormProps {
  slug: string
  priceCents: number
  waiverText: string
  isFull: boolean
  waitlistCount: number
  isCancelled: boolean
}

export function EventRsvpForm({
  slug,
  priceCents,
  waiverText,
  isFull,
  waitlistCount,
  isCancelled,
}: EventRsvpFormProps) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [waiverAccepted, setWaiverAccepted] = useState(false)
  const [waiverExpanded, setWaiverExpanded] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [waitlistMode, setWaitlistMode] = useState(isFull)

  const isPaid = priceCents > 0
  const nextPosition = waitlistCount + 1

  if (isCancelled) {
    return (
      <div className="zine-box p-6 text-center">
        <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#525252]">
          [CANCELLED]
        </p>
        <p className="mt-1.5 text-base font-bold text-[#0A0A0A]">This session was cancelled</p>
        <p className="mt-1.5 text-sm text-[#525252]">
          Check the host&apos;s community page for their next date.
        </p>
      </div>
    )
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    if (!waiverAccepted) {
      setError('Please accept the liability waiver to continue.')
      return
    }

    setSubmitting(true)
    try {
      const response = await fetch(`/api/events/${encodeURIComponent(slug)}/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          waiverAccepted: true,
          joinWaitlist: waitlistMode,
        }),
      })

      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (response.status === 409 && data.waitlistAvailable) {
          setWaitlistMode(true)
          const msg = 'The last spot was just taken—tap below to join the auto-waitlist!'
          setError(msg)
          toast.info(msg)
          return
        }
        const message = data.error || 'Unable to complete RSVP right now.'
        setError(message)
        toast.error(message)
        return
      }

      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl
        return
      }

      if (data.ticketUrl) {
        if (data.status === 'WAITLISTED') {
          toast.success(
            data.alreadyWaitlisted
              ? `WAITLIST #${data.position}`
              : `JOINED WAITLIST #${data.position}`,
          )
        } else if (data.alreadyOffered) {
          toast.success('SPOT CURRENTLY HELD FOR YOU!')
        } else {
          toast.success(data.alreadyConfirmed ? 'EXISTING TICKET FOUND' : 'SPOT CONFIRMED!')
        }
        router.push(data.ticketUrl)
        return
      }

      throw new Error('Unexpected response from server.')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong.'
      setError(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="zine-box-lg overflow-hidden">
      {/* Booth Header Bar */}
      <div className="flex items-center justify-between gap-3 border-b-[1.5px] border-[#0A0A0A] bg-[#0A0A0A] px-5 py-3.5 text-white">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#CCFF00]">
            {waitlistMode ? '// AUTO-WAITLIST' : isPaid ? '// TICKET BOOTH' : '// 1-TAP RSVP'}
          </p>
          <p className="mt-0.5 font-mono text-lg font-bold uppercase tracking-tight text-white">
            {waitlistMode ? 'AT CAPACITY' : formatSgd(priceCents)}
          </p>
        </div>
        {waitlistMode ? (
          <span className="rounded-[2px] bg-[#CCFF00] px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0A0A0A]">
            {waitlistCount > 0 ? `${waitlistCount} IN LINE` : 'FIRST IN LINE'}
          </span>
        ) : (
          isPaid && (
            <span className="rounded-[2px] border border-white/30 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#CCFF00]">
              CARD · PAYNOW
            </span>
          )
        )}
      </div>

      <div className="p-5 sm:p-6">
        {waitlistMode && (
          <div className="mb-4 rounded-[2px] border border-[#0A0A0A] bg-[#EBEAE4] px-3.5 py-3 text-xs leading-relaxed text-[#262626]">
            <p className="font-mono text-[11px] font-bold uppercase text-[#0A0A0A]">
              [AUTO-BACKFILL ACTIVE]
            </p>
            <p className="mt-1">
              {isPaid
                ? `No charge now. If a spot opens, you'll get a 15-minute private PayNow/Card link automatically (${formatSgd(priceCents)}).`
                : "If anyone cancels, we'll automatically confirm the next person in line and email your QR pass."}
            </p>
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label
              htmlFor="rsvp-name"
              className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
            >
              Full name
            </label>
            <input
              id="rsvp-name"
              type="text"
              required
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Alex Tan"
              className="mt-1.5 h-11 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
            />
          </div>

          <div>
            <label
              htmlFor="rsvp-email"
              className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
            >
              {waitlistMode ? 'Email (instant spot alert)' : 'Email (QR pass delivery)'}
            </label>
            <input
              id="rsvp-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex@example.com"
              className="mt-1.5 h-11 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
            />
          </div>

          <div>
            <label
              htmlFor="rsvp-phone"
              className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
            >
              Mobile / WhatsApp
            </label>
            <input
              id="rsvp-phone"
              type="tel"
              required
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+65 9123 4567"
              className="mt-1.5 h-11 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
            />
          </div>

          {/* 1-tap Liability Waiver */}
          <div className="rounded-[2px] border border-[#0A0A0A] bg-[#F6F5F0] p-3.5">
            <div className="flex items-start gap-2.5">
              <input
                id="rsvp-waiver"
                type="checkbox"
                required
                checked={waiverAccepted}
                onChange={(e) => setWaiverAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#0A0A0A]"
              />
              <div className="min-w-0 flex-1 text-xs leading-5 text-[#404040]">
                <label
                  htmlFor="rsvp-waiver"
                  className="cursor-pointer font-mono text-[11px] font-bold uppercase text-[#0A0A0A]"
                >
                  I agree to the liability waiver
                </label>
                <p className={`mt-1 ${waiverExpanded ? '' : 'line-clamp-3'}`}>{waiverText}</p>
                <button
                  type="button"
                  onClick={() => setWaiverExpanded((prev) => !prev)}
                  className="mt-1 font-mono text-[11px] font-bold uppercase text-[#0038FF] underline underline-offset-2"
                >
                  {waiverExpanded ? 'Hide waiver' : 'Read full waiver'}
                </button>
              </div>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-[#EBEAE4] px-3.5 py-2.5 font-mono text-xs font-bold text-[#0A0A0A]"
            >
              [!] {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="zine-btn inline-flex h-12 w-full items-center justify-center gap-2 bg-[#CCFF00] px-5 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-[#CCFF00] disabled:opacity-50"
          >
            {submitting ? (
              <span>
                {waitlistMode
                  ? 'Joining waitlist...'
                  : isPaid
                    ? 'Opening Stripe Checkout...'
                    : 'Confirming spot...'}
              </span>
            ) : waitlistMode ? (
              <>
                <Clock className="h-4 w-4" />
                <span>Join waitlist (#{nextPosition})</span>
                <ArrowRight className="h-4 w-4" />
              </>
            ) : isPaid ? (
              <>
                <Lock className="h-4 w-4" />
                <span>Pay {formatSgd(priceCents)} · Card or PayNow</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                <span>Reserve free spot</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          <p className="flex items-center justify-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#525252]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#0A0A0A]" />
            <span>
              {waitlistMode
                ? 'Leave waitlist anytime in 1 tap.'
                : isPaid
                  ? '15-min checkout hold · Instant QR pass'
                  : 'Instant QR pass + .ics · No login needed'}
            </span>
          </p>
        </div>
      </div>
    </form>
  )
}
