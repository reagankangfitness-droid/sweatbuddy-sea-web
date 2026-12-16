'use client'

import { useState } from 'react'
import { Check, CheckCircle2, ThumbsDown, ThumbsUp } from 'lucide-react'
import { toast } from 'sonner'
import { VIBE_TAG_OPTIONS } from '@/lib/host-trust-shared'
import { SafetyReportButton } from '@/components/trust/SafetyReportButton'
import { HostLoginForm } from '@/components/host/HostLoginForm'

export interface ExistingFeedbackData {
  wouldJoinAgain: boolean
  vibeTags: string[]
  privateNote: string | null
}

interface SessionFeedbackCardProps {
  slug: string
  hostedEventId: string
  hostId: string
  eventTitle: string
  hostName: string
  ticketCode: string
  attendeeEmail: string
  initialFeedback: ExistingFeedbackData | null
}

export function SessionFeedbackCard({
  slug,
  hostedEventId,
  hostId,
  eventTitle,
  hostName,
  ticketCode,
  attendeeEmail,
  initialFeedback,
}: SessionFeedbackCardProps) {
  const [wouldJoinAgain, setWouldJoinAgain] = useState<boolean | null>(
    initialFeedback ? initialFeedback.wouldJoinAgain : null,
  )
  const [selectedTags, setSelectedTags] = useState<string[]>(initialFeedback?.vibeTags ?? [])
  const [privateNote, setPrivateNote] = useState(initialFeedback?.privateNote ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(Boolean(initialFeedback))
  const [editing, setEditing] = useState(!initialFeedback)
  const [signInRequired, setSignInRequired] = useState(false)

  function toggleTag(tagSlug: string) {
    setSelectedTags((prev) =>
      prev.includes(tagSlug) ? prev.filter((t) => t !== tagSlug) : [...prev, tagSlug],
    )
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (wouldJoinAgain === null) {
      toast.error('Tap Great session or Not for me first.')
      return
    }
    setSaving(true)
    try {
      const response = await fetch(`/api/events/${encodeURIComponent(slug)}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketCode,
          wouldJoinAgain,
          vibeTags: selectedTags,
          privateNote,
        }),
      })
      const data = (await response.json()) as { ok?: boolean; error?: string; requiresSignIn?: boolean }
      if (!response.ok) {
        if (data.requiresSignIn) setSignInRequired(true)
        toast.error(data.error || 'Could not save feedback right now.')
        return
      }
      setSaved(true)
      setEditing(false)
      toast.success('Thanks — your verified check-in feedback helps the community!')
    } catch {
      toast.error('Network error while saving feedback.')
    } finally {
      setSaving(false)
    }
  }

  if (signInRequired) {
    return (
      <section id="feedback" className="mt-5">
        <p className="mb-3 text-sm text-[#525252]">
          Sign in again with your ticket email to save feedback.
        </p>
        <HostLoginForm variant="account" next={`/e/${slug}/ticket/${ticketCode}#feedback`} />
      </section>
    )
  }

  return (
    <section
      id="feedback"
      className="mt-5 rounded-2xl border border-black/10 bg-white p-5 shadow-xs"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
            Verified attendee vibe check
          </p>
          <h2 className="mt-1 text-base font-semibold tracking-tight text-[#0A0A0A]">
            How was your session with {hostName}?
          </h2>
          <p className="mt-0.5 text-xs text-[#525252]">
            Unlocked because you checked in at the door — helps other solo joiners trust hosts.
          </p>
        </div>
        {saved && !editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="shrink-0 text-xs font-semibold text-[#525252] underline underline-offset-4 hover:text-[#0A0A0A]"
          >
            Edit
          </button>
        )}
      </div>

      {saved && !editing ? (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>
              {wouldJoinAgain ? 'You rated: Great session — would join again' : 'Feedback saved privately'}
            </span>
          </div>
          {selectedTags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {VIBE_TAG_OPTIONS.filter((t) => selectedTags.includes(t.slug)).map((tag) => (
                <span
                  key={tag.slug}
                  className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#0A0A0A]"
                >
                  {tag.label}
                </span>
              ))}
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setWouldJoinAgain(true)}
              className={`flex h-11 items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-all ${
                wouldJoinAgain === true
                  ? 'border-[#0A0A0A] bg-[#0A0A0A] text-[#F4EB7A] shadow-xs'
                  : 'border-black/15 bg-[#FAF9F6] text-[#0A0A0A] hover:border-[#0A0A0A]'
              }`}
            >
              <ThumbsUp className="h-4 w-4" />
              Great session
            </button>
            <button
              type="button"
              onClick={() => setWouldJoinAgain(false)}
              className={`flex h-11 items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-all ${
                wouldJoinAgain === false
                  ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white shadow-xs'
                  : 'border-black/15 bg-[#FAF9F6] text-[#525252] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
              }`}
            >
              <ThumbsDown className="h-4 w-4" />
              Not for me
            </button>
          </div>

          {wouldJoinAgain !== null && (
            <>
              <div>
                <p className="text-xs font-medium text-[#404040]">
                  What stood out? <span className="text-[#737373]">(optional, 1-tap)</span>
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {VIBE_TAG_OPTIONS.map((tag) => {
                    const active = selectedTags.includes(tag.slug)
                    return (
                      <button
                        key={tag.slug}
                        type="button"
                        onClick={() => toggleTag(tag.slug)}
                        className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-medium transition-colors ${
                          active
                            ? 'border-[#0A0A0A] bg-[#F4EB7A] text-[#000000]'
                            : 'border-black/15 bg-white text-[#404040] hover:border-[#0A0A0A]'
                        }`}
                      >
                        {active && <Check className="h-3 w-3 stroke-[2.5]" />}
                        {tag.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="feedback-private-note"
                  className="block text-xs font-medium text-[#404040]"
                >
                  Private note for the host <span className="text-[#737373]">(never shown publicly)</span>
                </label>
                <textarea
                  id="feedback-private-note"
                  rows={2}
                  maxLength={600}
                  value={privateNote}
                  onChange={(e) => setPrivateNote(e.target.value)}
                  placeholder="Anything the host did great or could improve next time..."
                  className="mt-1.5 w-full rounded-xl border border-black/15 bg-white px-3 py-2 text-xs text-[#0A0A0A] placeholder:text-[#8A847A] focus:border-[#0A0A0A] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <SafetyReportButton
                  hostedEventId={hostedEventId}
                  hostId={hostId}
                  targetLabel={eventTitle}
                  defaultEmail={attendeeEmail}
                  label="Report a safety issue"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-10 items-center justify-center rounded-full bg-[#0A0A0A] px-5 text-xs font-semibold text-[#F4EB7A] transition-colors hover:bg-[#262626] disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Submit vibe check'}
                </button>
              </div>
            </>
          )}
        </form>
      )}
    </section>
  )
}
