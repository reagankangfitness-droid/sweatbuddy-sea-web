'use client'

import { useState } from 'react'
import { ArrowUpRight, Bookmark, Check, Flag, X } from 'lucide-react'
import { toast } from 'sonner'
import { useSavedCommunities } from '@/lib/saved-communities'
import { formatJoinPlatform } from '@/lib/directory-constants'

export function DetailSaveButton({
  slug,
  name,
  compact = false,
}: {
  slug: string
  name: string
  compact?: boolean
}) {
  const { isSaved, toggleSaved } = useSavedCommunities()
  const saved = isSaved(slug)

  function handleClick() {
    const next = toggleSaved(slug)
    toast(next ? `Saved ${name}` : `Removed ${name}`)
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={saved}
      className={`inline-flex items-center justify-center gap-2 rounded-full border font-semibold transition-colors ${
        compact ? 'h-11 px-4 text-xs' : 'h-12 w-full px-5 text-sm'
      } ${
        saved
          ? 'border-[#0A0A0A] bg-[#F6F6F5] text-[#0A0A0A]'
          : 'border-black/15 bg-white text-[#0A0A0A] hover:border-[#0A0A0A]'
      }`}
    >
      <Bookmark className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} />
      <span>{saved ? 'Saved' : 'Save'}</span>
    </button>
  )
}

export function MobileDetailStickyBar({
  slug,
  name,
  joinUrl,
  joinPlatform,
}: {
  slug: string
  name: string
  joinUrl: string
  joinPlatform: string
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-white/95 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 backdrop-blur-md lg:hidden">
      <div className="mx-auto flex max-w-2xl items-center gap-2.5">
        <a
          href={joinUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#0A0A0A] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-85"
        >
          <span>Join via {formatJoinPlatform(joinPlatform)}</span>
          <ArrowUpRight className="h-4 w-4" />
        </a>
        <DetailSaveButton slug={slug} name={name} compact />
      </div>
    </div>
  )
}

export function ReportOutdatedTrigger({
  slug,
  name,
}: {
  slug: string
  name: string
}) {
  const [open, setOpen] = useState(false)
  const [issueType, setIssueType] = useState('schedule_changed')
  const [details, setDetails] = useState('')
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    try {
      const response = await fetch('/api/directory/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          communitySlug: slug,
          communityName: name,
          issueType,
          details,
          reporterEmail: email || undefined,
        }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        throw new Error(data.error || 'Could not send report')
      }
      setSubmitted(true)
      toast('Thanks — flagged for review')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to send report')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSubmitted(false)
          setOpen(true)
        }}
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-black/15 bg-white px-3.5 text-xs font-semibold text-[#525252] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
      >
        <Flag className="h-3.5 w-3.5" />
        Report outdated info
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Report outdated information for ${name}`}
        >
          <div className="w-full max-w-md rounded-2xl border border-black/15 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                  Listing feedback
                </p>
                <h3 className="mt-1 text-lg font-semibold tracking-tight text-[#0A0A0A]">
                  Flag outdated details
                </h3>
                <p className="mt-1 text-xs text-[#525252]">{name}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#737373] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {submitted ? (
              <div className="mt-6 rounded-xl bg-[#F6F6F5] p-5 text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#0A0A0A] text-white">
                  <Check className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-[#0A0A0A]">Report received</p>
                <p className="mt-1 text-xs text-[#525252]">
                  We&apos;ll double-check the official source and update this listing.
                </p>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="mt-4 rounded-full bg-[#0A0A0A] px-5 py-2 text-xs font-semibold text-white"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0A0A0A]">
                    What changed?
                  </label>
                  <select
                    value={issueType}
                    onChange={(event) => setIssueType(event.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                  >
                    <option value="schedule_changed">Schedule or meeting spot changed</option>
                    <option value="broken_link">Join link is broken</option>
                    <option value="inactive_club">Community is no longer active</option>
                    <option value="pricing_changed">Pricing or membership details changed</option>
                    <option value="other">Other correction</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0A0A0A]">
                    Details (optional)
                  </label>
                  <textarea
                    rows={3}
                    value={details}
                    onChange={(event) => setDetails(event.target.value)}
                    placeholder="e.g., They now meet Thursdays 7pm at Marina Barrage..."
                    className="mt-1.5 w-full rounded-xl border border-black/15 bg-white p-3 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0A0A0A]">
                    Your email (optional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    className="mt-1.5 h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-full border border-black/15 px-4 py-2 text-xs font-semibold text-[#525252] hover:text-[#0A0A0A]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-full bg-[#0A0A0A] px-5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-85 disabled:opacity-50"
                  >
                    {submitting ? 'Sending...' : 'Send report'}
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
