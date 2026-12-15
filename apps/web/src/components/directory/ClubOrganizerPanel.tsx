'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, CheckCircle2, ShieldCheck, X } from 'lucide-react'
import { toast } from 'sonner'

interface ClubOrganizerPanelProps {
  slug: string
  name: string
  variant?: 'sidebar' | 'inline'
}

export function ClubOrganizerPanel({ slug, name, variant = 'sidebar' }: ClubOrganizerPanelProps) {
  const [claimOpen, setClaimOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)

  // Claim modal form
  const [organizerName, setOrganizerName] = useState('')
  const [organizerEmail, setOrganizerEmail] = useState('')
  const [proofHandle, setProofHandle] = useState('')
  const [claimNote, setClaimNote] = useState('')
  const [claimSubmitting, setClaimSubmitting] = useState(false)
  const [claimSuccess, setClaimSuccess] = useState(false)

  // Quick schedule check-in
  const [confirmContact, setConfirmContact] = useState('')
  const [confirmNote, setConfirmNote] = useState('')
  const [confirmSubmitting, setConfirmSubmitting] = useState(false)
  const [confirmedToday, setConfirmedToday] = useState(false)
  const [scheduleVerified, setScheduleVerified] = useState(false)

  const hostNewHref = `/host/new?club=${encodeURIComponent(slug)}`

  async function handleClaimSubmit(event: React.FormEvent) {
    event.preventDefault()
    setClaimSubmitting(true)
    try {
      const response = await fetch('/api/directory/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          communitySlug: slug,
          organizerName,
          organizerEmail,
          proofHandle,
          note: claimNote || undefined,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data.error || 'Could not submit claim')
      }
      setClaimSuccess(true)
      toast('Claim received — club ownership is pending review')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to submit claim')
    } finally {
      setClaimSubmitting(false)
    }
  }

  async function handleConfirmSubmit(event: React.FormEvent) {
    event.preventDefault()
    setConfirmSubmitting(true)
    try {
      const response = await fetch('/api/directory/confirm-schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          communitySlug: slug,
          organizerContact: confirmContact,
          note: confirmNote || undefined,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data.error || 'Could not confirm schedule')
      }
      setConfirmedToday(true)
      setScheduleVerified(data.verified === true)
      setConfirmOpen(false)
      toast(
        data.verified === true
          ? 'Schedule confirmed for this week'
          : 'Schedule update sent for review',
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to confirm schedule')
    } finally {
      setConfirmSubmitting(false)
    }
  }

  return (
    <>
      <div
        className={
          variant === 'sidebar'
            ? 'mt-5 rounded-2xl border border-black/10 bg-[#0A0A0A] p-5 text-white'
            : 'rounded-2xl border border-black/10 bg-[#0A0A0A] p-5 text-white'
        }
      >
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F4EB7A]">
          For organizers
        </p>
        <h3 className="mt-1.5 text-base font-semibold tracking-tight text-white">Run {name}?</h3>
        <p className="mt-1 text-xs leading-relaxed text-white/70">
          Turn on 1-tap RSVPs, inline waivers, and instant Card &amp; PayNow passes — zero app
          download for your crew.
        </p>

        <div className="mt-4 space-y-2">
          <Link
            href={hostNewHref}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-[#F4EB7A] px-4 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#F7F096]"
          >
            <span>Publish a session</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setClaimSuccess(false)
                setClaimOpen(true)
              }}
              className="inline-flex h-9 items-center justify-center gap-1 rounded-full border border-white/15 bg-white/5 px-3 text-[11px] font-semibold text-white/90 transition-colors hover:border-white/35 hover:bg-white/10"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#F4EB7A]" />
              <span>Claim page</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmOpen((prev) => !prev)}
              className="inline-flex h-9 items-center justify-center gap-1 rounded-full border border-white/15 bg-white/5 px-3 text-[11px] font-semibold text-white/90 transition-colors hover:border-white/35 hover:bg-white/10"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-[#F4EB7A]" />
              <span>
                {confirmedToday ? (scheduleVerified ? 'Confirmed' : 'Submitted') : 'Confirm times'}
              </span>
            </button>
          </div>
        </div>

        {confirmedToday && (
          <p className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-[#F4EB7A]">
            <Check className="h-3.5 w-3.5 shrink-0" />
            {scheduleVerified
              ? 'Schedule marked current today.'
              : 'Schedule update pending organizer review.'}
          </p>
        )}

        {confirmOpen && !confirmedToday && (
          <form
            onSubmit={handleConfirmSubmit}
            className="mt-3.5 space-y-2.5 border-t border-white/10 pt-3.5"
          >
            <p className="text-[11px] font-medium text-white/80">
              Send a schedule check. Unverified submissions are reviewed before the schedule is
              marked current:
            </p>
            <input
              type="text"
              required
              value={confirmContact}
              onChange={(event) => setConfirmContact(event.target.value)}
              placeholder="Your @handle or email"
              className="h-9 w-full rounded-xl border border-white/15 bg-white/10 px-3 text-xs text-white placeholder:text-white/45 focus:border-[#F4EB7A] focus:outline-none"
            />
            <input
              type="text"
              value={confirmNote}
              onChange={(event) => setConfirmNote(event.target.value)}
              placeholder="Optional note (e.g. moving to Marina Barrage)"
              className="h-9 w-full rounded-xl border border-white/15 bg-white/10 px-3 text-xs text-white placeholder:text-white/45 focus:border-[#F4EB7A] focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="rounded-full px-3 py-1.5 text-[11px] font-medium text-white/65 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={confirmSubmitting}
                className="rounded-full bg-[#F4EB7A] px-3.5 py-1.5 text-[11px] font-semibold text-[#0A0A0A] disabled:opacity-50"
              >
                {confirmSubmitting ? 'Saving...' : 'Submit schedule check'}
              </button>
            </div>
          </form>
        )}
      </div>

      {claimOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Claim ${name} on SweatBuddies`}
        >
          <div className="w-full max-w-md rounded-2xl border border-black/15 bg-white p-6 text-[#0A0A0A] shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                  Organizer verification
                </p>
                <h3 className="mt-1 text-lg font-semibold tracking-tight text-[#0A0A0A]">
                  Claim {name}
                </h3>
                <p className="mt-1 text-xs text-[#525252]">
                  Get a Verified Host badge, native RSVP/PayNow passes, and control over this
                  listing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClaimOpen(false)}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#737373] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {claimSuccess ? (
              <div className="mt-6 rounded-xl bg-[#F6F6F5] p-5 text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#0A0A0A] text-[#F4EB7A]">
                  <Check className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-[#0A0A0A]">Claim request received</p>
                <p className="mt-1 text-xs text-[#525252]">
                  We&apos;ll review your ownership proof. You can link sessions to this club once
                  approved, or publish a standalone session now.
                </p>
                <div className="mt-4 flex flex-col gap-2">
                  <Link
                    href="/host/new"
                    className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-[#0A0A0A] px-5 text-xs font-semibold text-white hover:bg-[#262626]"
                  >
                    <span>Create a standalone session</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setClaimOpen(false)}
                    className="rounded-full py-1.5 text-xs font-medium text-[#525252] hover:text-[#0A0A0A]"
                  >
                    Back to page
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleClaimSubmit} className="mt-5 space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#0A0A0A]">Your name</label>
                  <input
                    type="text"
                    required
                    value={organizerName}
                    onChange={(event) => setOrganizerName(event.target.value)}
                    placeholder="e.g., Alex Tan"
                    className="mt-1.5 h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0A0A0A]">
                    Work or host email
                  </label>
                  <input
                    type="email"
                    required
                    value={organizerEmail}
                    onChange={(event) => setOrganizerEmail(event.target.value)}
                    placeholder="you@club.com"
                    className="mt-1.5 h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0A0A0A]">
                    Club Instagram, Telegram, or Strava link
                  </label>
                  <input
                    type="text"
                    required
                    value={proofHandle}
                    onChange={(event) => setProofHandle(event.target.value)}
                    placeholder="@yourclub or t.me/yourclub"
                    className="mt-1.5 h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0A0A0A]">
                    Anything to update? (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={claimNote}
                    onChange={(event) => setClaimNote(event.target.value)}
                    placeholder="New meeting spot, ticketed pop-ups, or pace groups..."
                    className="mt-1.5 w-full rounded-xl border border-black/15 bg-white p-3 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setClaimOpen(false)}
                    className="rounded-full border border-black/15 px-4 py-2 text-xs font-semibold text-[#525252] hover:text-[#0A0A0A]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={claimSubmitting}
                    className="rounded-full bg-[#0A0A0A] px-5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-85 disabled:opacity-50"
                  >
                    {claimSubmitting ? 'Submitting...' : 'Submit claim'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  )
}
