'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check } from 'lucide-react'
import { toast } from 'sonner'
import { DIRECTORY_CATEGORIES } from '@/lib/directory-constants'

interface SubmitCommunityFormProps {
  initialMode?: 'suggest' | 'update'
  initialClubSlug?: string
}

export function SubmitCommunityForm({
  initialMode = 'suggest',
  initialClubSlug = '',
}: SubmitCommunityFormProps) {
  const [mode, setMode] = useState<'suggest' | 'update'>(initialMode)
  const [communityName, setCommunityName] = useState(
    initialClubSlug ? initialClubSlug.replace(/-/g, ' ') : '',
  )
  const [category, setCategory] = useState('running')
  const [sourceUrl, setSourceUrl] = useState('')
  const [scheduleAndArea, setScheduleAndArea] = useState('')
  const [note, setNote] = useState('')
  const [submitterName, setSubmitterName] = useState('')
  const [submitterEmail, setSubmitterEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    try {
      const response = await fetch('/api/directory/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          communitySlug: initialClubSlug || undefined,
          communityName,
          category,
          sourceUrl,
          note: [scheduleAndArea.trim(), note.trim()].filter(Boolean).join('\n\n'),
          submitterName: submitterName || undefined,
          submitterEmail: submitterEmail || undefined,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data.error || 'Could not submit request')
      }
      setSubmitted(true)
      toast(mode === 'suggest' ? 'Community suggestion received' : 'Update request received')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to submit')
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div className="rounded-2xl border border-black/10 bg-[#F6F6F5] p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#0A0A0A] text-white">
          <Check className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-xl font-semibold tracking-tight text-[#0A0A0A]">
          {mode === 'suggest' ? 'Thanks for the suggestion' : 'Update request received'}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#525252]">
          We manually verify every community&apos;s official link, schedule, and meeting area before
          publishing to the Singapore directory.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="rounded-full bg-[#0A0A0A] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Back to directory
          </Link>
          <button
            type="button"
            onClick={() => {
              setSubmitted(false)
              setCommunityName('')
              setSourceUrl('')
              setScheduleAndArea('')
              setNote('')
            }}
            className="rounded-full border border-black/15 bg-white px-5 py-2.5 text-sm font-semibold text-[#0A0A0A]"
          >
            Submit another
          </button>
        </div>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-black/10 bg-white p-6 shadow-sm sm:p-8"
    >
      {/* Mode toggle */}
      <div className="grid grid-cols-2 gap-1 rounded-full bg-[#F6F6F5] p-1">
        <button
          type="button"
          onClick={() => setMode('suggest')}
          className={`h-10 rounded-full text-xs font-semibold transition-colors ${
            mode === 'suggest'
              ? 'bg-[#0A0A0A] text-white'
              : 'text-[#525252] hover:text-[#0A0A0A]'
          }`}
        >
          Suggest a new club
        </button>
        <button
          type="button"
          onClick={() => setMode('update')}
          className={`h-10 rounded-full text-xs font-semibold transition-colors ${
            mode === 'update'
              ? 'bg-[#0A0A0A] text-white'
              : 'text-[#525252] hover:text-[#0A0A0A]'
          }`}
        >
          Update an existing listing
        </button>
      </div>

      <div className="mt-6 space-y-5">
        <div>
          <label className="block text-xs font-semibold text-[#0A0A0A]">
            Community name <span className="text-[#737373]">*</span>
          </label>
          <input
            type="text"
            required
            value={communityName}
            onChange={(event) => setCommunityName(event.target.value)}
            placeholder="e.g., Running Department"
            className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#0A0A0A]">Category</label>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
            >
              {DIRECTORY_CATEGORIES.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0A0A0A]">
              Official link (Instagram, Website, Strava, Telegram){' '}
              <span className="text-[#737373]">*</span>
            </label>
            <input
              type="url"
              required
              value={sourceUrl}
              onChange={(event) => setSourceUrl(event.target.value)}
              placeholder="https://instagram.com/..."
              className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0A0A0A]">
            Usual schedule & meeting area
          </label>
          <input
            type="text"
            value={scheduleAndArea}
            onChange={(event) => setScheduleAndArea(event.target.value)}
            placeholder="e.g., Wed 7pm & Sat 7am at Marina Barrage · Free · Beginner-friendly"
            className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0A0A0A]">
            {mode === 'suggest'
              ? 'What makes this group worth joining? (optional)'
              : 'What details should we update?'}
          </label>
          <textarea
            rows={4}
            required={mode === 'update'}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={
              mode === 'suggest'
                ? 'Pace groups, vibe, cost, or first-timer tips...'
                : 'Share updated timings, meeting point, links, or pricing...'
            }
            className="mt-1.5 w-full rounded-xl border border-black/15 bg-white p-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
          />
        </div>

        <div className="grid gap-4 border-t border-black/10 pt-5 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#0A0A0A]">
              Your name (optional)
            </label>
            <input
              type="text"
              value={submitterName}
              onChange={(event) => setSubmitterName(event.target.value)}
              placeholder="Alex"
              className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0A0A0A]">
              Email (optional, for follow-up)
            </label>
            <input
              type="email"
              value={submitterEmail}
              onChange={(event) => setSubmitterEmail(event.target.value)}
              placeholder="alex@example.com"
              className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="h-12 w-full rounded-full bg-[#0A0A0A] px-6 text-sm font-semibold text-white transition-opacity hover:opacity-85 disabled:opacity-50"
        >
          {submitting
            ? 'Submitting...'
            : mode === 'suggest'
              ? 'Submit community suggestion'
              : 'Send update request'}
        </button>
      </div>
    </form>
  )
}
