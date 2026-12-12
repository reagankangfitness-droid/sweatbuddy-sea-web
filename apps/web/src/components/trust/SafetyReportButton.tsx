'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, Flag, ShieldAlert, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  SAFETY_REPORT_REASONS,
  type SafetyReportReason,
} from '@/lib/host-trust-shared'

interface SafetyReportButtonProps {
  hostedEventId?: string
  hostId?: string
  targetLabel: string
  defaultEmail?: string
  label?: string
}

export function SafetyReportButton({
  hostedEventId,
  hostId,
  targetLabel,
  defaultEmail = '',
  label = 'Report safety concern',
}: SafetyReportButtonProps) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<SafetyReportReason>('safety_concern')
  const [details, setDetails] = useState('')
  const [reporterEmail, setReporterEmail] = useState(defaultEmail)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const response = await fetch('/api/safety/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostedEventId,
          hostId,
          targetLabel,
          reason,
          details,
          reporterEmail,
        }),
      })
      const data = (await response.json()) as { ok?: boolean; error?: string }
      if (!response.ok) {
        setError(data.error || 'Could not submit report right now.')
        return
      }
      setSubmitted(true)
      toast.success('Safety report received — our team will review it promptly.')
    } catch {
      setError('Network error while submitting report. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true)
          setSubmitted(false)
          setError(null)
        }}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] transition-colors hover:text-[#0A0A0A]"
      >
        <Flag className="h-3.5 w-3.5" />
        {label}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false)
            }}
          >
            <div className="relative w-full max-w-md rounded-3xl border border-black/10 bg-white p-6 shadow-2xl">
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close safety report dialog"
                className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#737373] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]"
              >
                <X className="h-4 w-4" />
              </button>

              {submitted ? (
                <div className="py-3 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#0A0A0A] text-[#F4EB7A]">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <h2 className="mt-4 text-lg font-semibold text-[#0A0A0A]">
                    Report received privately
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#525252]">
                    Thank you for looking out for the community. Our safety team reviews every
                    report privately and takes action when needed.
                  </p>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="mt-5 inline-flex h-10 items-center justify-center rounded-full bg-[#0A0A0A] px-5 text-xs font-semibold text-white"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit}>
                  <div className="flex items-center gap-2 text-[#0A0A0A]">
                    <ShieldAlert className="h-4 w-4" />
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                      Private safety report
                    </p>
                  </div>
                  <h2 className="mt-1.5 text-lg font-semibold tracking-tight text-[#0A0A0A]">
                    Flag &ldquo;{targetLabel}&rdquo;
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#525252]">
                    Reports go directly to SweatBuddies Trust &amp; Safety and are never shared
                    publicly.
                  </p>

                  {error && (
                    <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                      {error}
                    </div>
                  )}

                  <div className="mt-4 space-y-2">
                    <p className="text-xs font-semibold text-[#0A0A0A]">What happened?</p>
                    <div className="space-y-1.5">
                      {SAFETY_REPORT_REASONS.map((opt) => (
                        <label
                          key={opt.value}
                          className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                            reason === opt.value
                              ? 'border-[#0A0A0A] bg-[#FAF9F5] font-semibold text-[#0A0A0A]'
                              : 'border-black/10 bg-white text-[#404040] hover:border-black/25'
                          }`}
                        >
                          <input
                            type="radio"
                            name="safety-reason"
                            value={opt.value}
                            checked={reason === opt.value}
                            onChange={() => setReason(opt.value)}
                            className="accent-[#0A0A0A]"
                          />
                          {opt.label}
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4">
                    <label
                      htmlFor="safety-details"
                      className="block text-xs font-semibold text-[#0A0A0A]"
                    >
                      Details <span className="font-normal text-[#737373]">(optional)</span>
                    </label>
                    <textarea
                      id="safety-details"
                      rows={3}
                      maxLength={1200}
                      value={details}
                      onChange={(e) => setDetails(e.target.value)}
                      placeholder="Share anything that helps us investigate quickly..."
                      className="mt-1.5 w-full rounded-xl border border-black/15 bg-white px-3 py-2 text-xs text-[#0A0A0A] placeholder:text-[#8A847A] focus:border-[#0A0A0A] focus:outline-none"
                    />
                  </div>

                  <div className="mt-3">
                    <label
                      htmlFor="safety-email"
                      className="block text-xs font-semibold text-[#0A0A0A]"
                    >
                      Your email <span className="font-normal text-[#737373]">(optional, for follow-up)</span>
                    </label>
                    <input
                      id="safety-email"
                      type="email"
                      value={reporterEmail}
                      onChange={(e) => setReporterEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="mt-1.5 h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-xs text-[#0A0A0A] placeholder:text-[#8A847A] focus:border-[#0A0A0A] focus:outline-none"
                    />
                  </div>

                  <div className="mt-5 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="h-10 rounded-full border border-black/15 px-4 text-xs font-semibold text-[#525252] hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="h-10 rounded-full bg-[#0A0A0A] px-5 text-xs font-semibold text-[#F4EB7A] disabled:opacity-50"
                    >
                      {submitting ? 'Submitting…' : 'Submit report'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
