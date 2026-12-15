'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, CheckCircle2, Clock, Lock, ShieldAlert, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { formatSgd, type EventGroupBucketStat } from '@/lib/hosted-events'

interface EventRsvpFormProps {
  slug: string
  priceCents: number
  waiverText: string
  isFull: boolean
  waitlistCount: number
  isCancelled: boolean
  groupBuckets?: EventGroupBucketStat[]
  requireEmergencyContact?: boolean
  cancelCutoffHours?: number | null
  defaultAttendee?: {
    name?: string | null
    email?: string | null
    phone?: string | null
  }
}

export function EventRsvpForm({
  slug,
  priceCents,
  waiverText,
  isFull,
  waitlistCount,
  isCancelled,
  groupBuckets = [],
  requireEmergencyContact = false,
  cancelCutoffHours = null,
  defaultAttendee,
}: EventRsvpFormProps) {
  const router = useRouter()
  const [name, setName] = useState(defaultAttendee?.name ?? '')
  const [email, setEmail] = useState(defaultAttendee?.email ?? '')
  const [phone, setPhone] = useState(defaultAttendee?.phone ?? '')
  const [selectedGroup, setSelectedGroup] = useState<string>(() => {
    if (groupBuckets.length === 0) return ''
    const firstOpen = groupBuckets.find((b) => !b.isFull)
    return firstOpen?.label ?? groupBuckets[0].label
  })
  const [emergencyContactName, setEmergencyContactName] = useState('')
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('')
  const [goingSolo, setGoingSolo] = useState(false)
  const [waiverAccepted, setWaiverAccepted] = useState(false)
  const [waiverSignedName, setWaiverSignedName] = useState(defaultAttendee?.name ?? '')
  const [waiverExpanded, setWaiverExpanded] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [forcedWaitlist, setForcedWaitlist] = useState(false)

  const activeBucket =
    groupBuckets.length > 0
      ? (groupBuckets.find((b) => b.label === selectedGroup) ?? groupBuckets[0])
      : null
  const waitlistMode = forcedWaitlist || (activeBucket ? activeBucket.isFull : isFull)
  const effectiveWaitlistCount = activeBucket ? activeBucket.waitlistCount : waitlistCount

  const isPaid = priceCents > 0
  const nextPosition = effectiveWaitlistCount + 1

  if (isCancelled) {
    return (
      <div className="rounded-2xl border border-black/10 bg-[#F6F6F5] p-6 text-center">
        <p className="text-base font-semibold text-[#0A0A0A]">This session was cancelled</p>
        <p className="mt-1.5 text-sm text-[#525252]">
          Check the host&apos;s community page for their next date.
        </p>
      </div>
    )
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setNotice(null)

    if (groupBuckets.length > 0 && !activeBucket) {
      setError('Please pick your pace, level, or wave group.')
      return
    }

    if (requireEmergencyContact) {
      if (emergencyContactName.trim().length < 2 || emergencyContactPhone.trim().length < 6) {
        setError('Please enter your emergency contact name and phone number.')
        return
      }
    }

    if (!waiverAccepted) {
      setError('Please accept the liability waiver to continue.')
      return
    }

    const signed = waiverSignedName.trim()
    if (signed.length < 2) {
      setError('Please type your full name to sign the digital waiver.')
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
          groupLabel: activeBucket?.label || undefined,
          emergencyContactName: requireEmergencyContact ? emergencyContactName.trim() : undefined,
          emergencyContactPhone: requireEmergencyContact ? emergencyContactPhone.trim() : undefined,
          waiverSignedName: signed,
          goingSolo,
          waiverAccepted: true,
          joinWaitlist: waitlistMode,
        }),
      })

      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (response.status === 409 && data.waitlistAvailable) {
          setForcedWaitlist(true)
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

      if (data.recoveryRequired) {
        toast.success('Check your email for your private reservation link.')
        setNotice('Check your email for a private link to your existing reservation.')
        return
      }

      if (data.ticketUrl) {
        if (data.status === 'WAITLISTED') {
          toast.success(
            data.alreadyWaitlisted
              ? `You're #${data.position} on the waitlist`
              : `Added to waitlist (#${data.position})`,
          )
        } else if (data.alreadyOffered) {
          toast.success('A spot is currently held for you!')
        } else {
          toast.success(data.alreadyConfirmed ? 'Found your existing ticket' : 'Spot confirmed!')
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
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-black/10 bg-white p-5 shadow-[0_8px_30px_rgba(10,10,10,0.06)] sm:p-6"
    >
      <div className="flex items-baseline justify-between gap-3 border-b border-black/10 pb-4">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
            {waitlistMode ? 'Auto-Waitlist' : isPaid ? 'Ticket & RSVP' : '1-Tap RSVP'}
          </p>
          <p className="mt-0.5 text-xl font-semibold tracking-tight text-[#0A0A0A]">
            {waitlistMode ? 'At capacity' : formatSgd(priceCents)}
          </p>
        </div>
        {waitlistMode ? (
          <span className="rounded-full bg-[#F6F6F5] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#525252]">
            {effectiveWaitlistCount > 0 ? `${effectiveWaitlistCount} in line` : 'First in line'}
          </span>
        ) : (
          isPaid && (
            <span className="rounded-full bg-[#F6F6F5] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#525252]">
              Card · PayNow
            </span>
          )
        )}
      </div>

      {waitlistMode && (
        <div className="mt-4 rounded-xl border border-black/10 bg-[#F6F6F5] px-3.5 py-3 text-xs leading-relaxed text-[#404040]">
          <p className="font-semibold text-[#0A0A0A]">Automatic backfill enabled</p>
          <p className="mt-0.5">
            {isPaid
              ? `No charge now. If a spot opens, you'll get a 15-minute private PayNow/Card link automatically (${formatSgd(priceCents)}).`
              : "If anyone cancels, we'll automatically confirm the next person in line and email your QR ticket."}
          </p>
        </div>
      )}

      <div className="mt-5 space-y-4">
        {/* 1-Tap Pace / Level / Wave Group Picker */}
        {groupBuckets.length > 0 && (
          <div>
            <span className="block text-xs font-semibold text-[#0A0A0A]">
              Pick your group <span className="text-[#737373]">*</span>
            </span>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {groupBuckets.map((bucket) => {
                const selected = activeBucket?.label === bucket.label
                const spotsLabel =
                  bucket.capacity === null
                    ? `${bucket.confirmedCount} going · Open`
                    : bucket.isFull
                      ? bucket.waitlistCount > 0
                        ? `Full · ${bucket.waitlistCount} waiting`
                        : 'Full · Waitlist'
                      : `${bucket.spotsLeft} of ${bucket.capacity} left`
                return (
                  <button
                    key={bucket.label}
                    type="button"
                    onClick={() => {
                      setSelectedGroup(bucket.label)
                      setForcedWaitlist(false)
                      setError(null)
                    }}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                      selected
                        ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                        : 'border-black/15 bg-white text-[#0A0A0A] hover:border-[#0A0A0A]'
                    }`}
                  >
                    <p className="truncate text-xs font-semibold">{bucket.label}</p>
                    <p
                      className={`mt-0.5 font-mono text-[10px] ${
                        selected ? 'text-white/75' : 'text-[#525252]'
                      }`}
                    >
                      {spotsLabel}
                    </p>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div>
          <label htmlFor="rsvp-name" className="block text-xs font-semibold text-[#0A0A0A]">
            Full name
          </label>
          <input
            id="rsvp-name"
            type="text"
            required
            autoComplete="name"
            value={name}
            onChange={(e) => {
              const nextName = e.target.value
              setName(nextName)
              if (!waiverSignedName || waiverSignedName === name) {
                setWaiverSignedName(nextName)
              }
            }}
            placeholder="Alex Tan"
            className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="rsvp-email" className="block text-xs font-semibold text-[#0A0A0A]">
            {waitlistMode ? 'Email (for instant spot alert)' : 'Email (for your QR ticket)'}
          </label>
          <input
            id="rsvp-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="alex@example.com"
            className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="rsvp-phone" className="block text-xs font-semibold text-[#0A0A0A]">
            Mobile / WhatsApp number
          </label>
          <input
            id="rsvp-phone"
            type="tel"
            required
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+65 9123 4567"
            className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
          />
        </div>

        {/* Emergency Contact (ICE) — shown only when host requires it */}
        {requireEmergencyContact && (
          <div className="rounded-xl border border-black/10 bg-[#F6F6F5]/60 p-3.5 space-y-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[#0A0A0A]">
              <ShieldAlert className="h-3.5 w-3.5 text-[#0A0A0A]" />
              Emergency contact (ICE) <span className="text-[#737373]">*</span>
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                required
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
                placeholder="Contact name"
                aria-label="Emergency contact name"
                className="h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-xs text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
              />
              <input
                type="tel"
                required
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
                placeholder="+65 9876 5432"
                aria-label="Emergency contact phone"
                className="h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-xs text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Going solo 1-tap toggle */}
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-black/10 bg-[#F6F6F5]/60 px-3.5 py-2.5 text-xs">
          <span>
            <span className="font-semibold text-[#0A0A0A]">I&apos;m coming solo</span>
            <span className="ml-1.5 text-[#525252]">(helps hosts welcome first-timers)</span>
          </span>
          <input
            type="checkbox"
            checked={goingSolo}
            onChange={(e) => setGoingSolo(e.target.checked)}
            className="h-4 w-4 rounded border-black/25 accent-[#0A0A0A]"
          />
        </label>

        {/* Inline Digital Liability Waiver + Typed Signature */}
        <div className="rounded-xl border border-black/10 bg-[#F6F6F5] p-3.5 space-y-3">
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
              <label htmlFor="rsvp-waiver" className="cursor-pointer font-semibold text-[#0A0A0A]">
                I agree to the liability waiver
              </label>
              <p className={`mt-1 ${waiverExpanded ? '' : 'line-clamp-3'}`}>{waiverText}</p>
              <button
                type="button"
                onClick={() => setWaiverExpanded((prev) => !prev)}
                className="mt-1 font-semibold text-[#0A0A0A] underline underline-offset-2"
              >
                {waiverExpanded ? 'Show less' : 'Read full waiver'}
              </button>
            </div>
          </div>

          <div className="border-t border-black/10 pt-2.5">
            <label
              htmlFor="rsvp-waiver-sign"
              className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[#525252]"
            >
              Digital signature (type full name) *
            </label>
            <input
              id="rsvp-waiver-sign"
              type="text"
              required
              value={waiverSignedName}
              onChange={(e) => setWaiverSignedName(e.target.value)}
              placeholder="Alex Tan"
              className="mt-1.5 h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-sm italic text-[#0A0A0A] placeholder:not-italic placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>
        </div>

        {cancelCutoffHours && (
          <p className="text-center font-mono text-[11px] text-[#525252]">
            Cancellation cutoff: up to {cancelCutoffHours}h before start
          </p>
        )}

        {notice && (
          <p
            role="status"
            className="rounded-xl bg-[#F6F6F5] px-3.5 py-2.5 text-xs font-medium text-[#0A0A0A]"
          >
            {notice}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-black/15 bg-[#F6F6F5] px-3.5 py-2.5 text-xs font-medium text-[#0A0A0A]"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#F4EB7A] px-5 text-sm font-semibold text-[#0A0A0A] shadow-[0_6px_20px_rgba(10,10,10,0.12)] transition-colors hover:bg-[#EBE063] disabled:opacity-50"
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
              <span>Pay {formatSgd(priceCents)} · Instant checkout</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="h-4 w-4" />
              <span>Reserve free spot</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>

        <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#737373]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          <span>
            {waitlistMode
              ? 'Zero spam. Leave the waitlist anytime in 1 tap.'
              : isPaid
                ? 'Spot held for 30 minutes during checkout. Instant QR ticket on completion.'
                : 'Instant QR ticket + calendar invite. No account needed.'}
          </span>
        </p>
      </div>
    </form>
  )
}
