'use client'

import * as Dialog from '@radix-ui/react-dialog'
import { useRef, useState } from 'react'
import { Check, CircleCheck, LockKeyhole, Pencil, ThumbsDown, ThumbsUp, X } from 'lucide-react'
import { VIBE_TAG_OPTIONS, getVibeTagLabel } from '@/lib/host-trust-shared'
import { SafetyReportButton } from '@/components/trust/SafetyReportButton'
import { HostLoginForm } from '@/components/host/HostLoginForm'

export interface ExistingFeedbackData {
  wouldJoinAgain: boolean
  vibeTags: string[]
  privateNote: string | null
}

export interface SessionFeedbackCardProps {
  slug: string
  hostedEventId: string
  hostId: string
  eventTitle: string
  hostName: string
  ticketCode: string
  attendeeEmail: string
  initialFeedback: ExistingFeedbackData | null
  preview?: boolean
  onSaved?: (again: boolean) => void
}

function Choices({ value, choose }: { value?: boolean; choose: (v: boolean) => void }) {
  return (
    <div
      className="grid grid-cols-2 gap-2.5 sm:gap-3"
      role="group"
      aria-label="Would you join again?"
    >
      {[true, false].map((yes) => {
        const Icon = yes ? ThumbsUp : ThumbsDown
        return (
          <button
            key={String(yes)}
            type="button"
            onClick={() => choose(yes)}
            aria-pressed={value === yes}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-black/20 bg-white px-2 text-[14px] font-semibold tracking-[-.018em] transition-colors hover:border-black aria-pressed:border-black aria-pressed:bg-[#11120F] aria-pressed:text-white sm:min-h-[52px] sm:text-[15px]"
          >
            <Icon className="size-[18px] shrink-0" aria-hidden />
            {yes ? 'Yes, I would' : 'Not for me'}
          </button>
        )
      })}
    </div>
  )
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
  preview = false,
  onSaved,
}: SessionFeedbackCardProps) {
  const [saved, setSaved] = useState(initialFeedback)
  const [open, setOpen] = useState(false)
  const [again, setAgain] = useState(false)
  const [tags, setTags] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [needsLogin, setNeedsLogin] = useState(false)
  const focus = useRef<HTMLElement | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  function begin(yes: boolean) {
    focus.current = document.activeElement as HTMLElement
    setAgain(yes)
    setTags(saved?.vibeTags || [])
    setNote(saved?.privateNote || '')
    setError('')
    setOpen(true)
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/events/' + encodeURIComponent(slug) + '/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketCode,
          wouldJoinAgain: again,
          vibeTags: tags,
          privateNote: preview ? '' : note.trim(),
        }),
      })
      const data = await response.json()
      if (!response.ok || !data.ok) {
        if (data.requiresSignIn) setNeedsLogin(true)
        setError(data.error || 'Couldn’t save your feedback. Try again.')
        return
      }
      setSaved(
        data.feedback
          ? {
              wouldJoinAgain: data.feedback.wouldJoinAgain,
              vibeTags: data.feedback.vibeTags,
              privateNote: data.feedback.privateNote,
            }
          : {
              wouldJoinAgain: again,
              vibeTags: tags,
              privateNote: preview ? null : note.trim() || null,
            },
      )
      setOpen(false)
      onSaved?.(again)
    } catch {
      setError('Couldn’t save your feedback. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section id="feedback" className="scroll-mt-5" aria-label="Session feedback">
      <div className="flex items-center justify-between gap-3">
        <h2
          ref={heading}
          tabIndex={-1}
          className="text-[23px] font-semibold leading-[1.13] tracking-[-.043em] outline-none sm:text-[27px]"
          aria-live="polite"
        >
          {saved ? (
            <span className="inline-flex items-center gap-2">
              <CircleCheck className="size-[22px] shrink-0 text-[#286642]" aria-hidden />
              Feedback saved
            </span>
          ) : (
            'Would you join again?'
          )}
        </h2>
        {saved && (
          <button
            type="button"
            onClick={() => begin(saved.wouldJoinAgain)}
            className="-my-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold hover:underline"
          >
            <Pencil className="size-4" aria-hidden />
            Edit
          </button>
        )}
      </div>
      {saved ? (
        <p className="mt-2 text-[14px] leading-snug text-[#51534E]">
          {[
            saved.wouldJoinAgain ? 'I’d join again' : 'Not for me',
            ...saved.vibeTags.map(getVibeTagLabel),
          ].join(' · ')}
        </p>
      ) : (
        <div className="mt-3.5">
          <Choices choose={begin} />
        </div>
      )}
      <Dialog.Root
        open={open}
        onOpenChange={(o) => {
          if (!busy) setOpen(o)
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[4px]" />
          <Dialog.Content
            onCloseAutoFocus={(e) => {
              e.preventDefault()
              const el = focus.current
              ;(el?.isConnected ? el : heading.current)?.focus({ preventScroll: true })
            }}
            className="fixed inset-x-0 bottom-0 z-[71] mx-auto max-h-[96dvh] max-w-[490px] overflow-y-auto overscroll-contain rounded-t-[26px] bg-[#FAF9F6] px-5 pb-[max(22px,env(safe-area-inset-bottom))] pt-5 text-[#11120F] shadow-2xl sm:bottom-auto sm:top-1/2 sm:max-h-[94dvh] sm:-translate-y-1/2 sm:rounded-[28px] sm:p-7"
          >
            <div className="flex items-center justify-between gap-2">
              <Dialog.Title className="text-[26px] font-semibold leading-tight tracking-[-.05em] sm:text-[30px]">
                {saved ? 'Edit feedback' : 'Your feedback'}
              </Dialog.Title>
              <Dialog.Close
                aria-label="Close"
                disabled={busy}
                className="-my-1.5 -mr-2 inline-grid size-11 shrink-0 place-items-center rounded-full hover:bg-black/5"
              >
                <X className="size-[22px]" aria-hidden />
              </Dialog.Close>
            </div>
            <Dialog.Description className="mt-1 text-[14px] leading-snug text-[#585A53] [overflow-wrap:anywhere]">
              {eventTitle} · {hostName}
            </Dialog.Description>
            {needsLogin ? (
              <div className="mt-5">
                <p className="mb-3 text-sm" role="alert">
                  Sign in with your ticket email to save feedback.
                </p>
                <HostLoginForm
                  variant="account"
                  next={'/e/' + slug + '/ticket/' + ticketCode + '#feedback'}
                />
              </div>
            ) : (
              <form onSubmit={submit}>
                <fieldset disabled={busy} className="mt-5 min-w-0">
                  <legend className="mb-2.5 text-[16px] font-semibold tracking-tight">
                    Would you join again?
                  </legend>
                  <Choices choose={setAgain} value={again} />
                  <p className="mb-2.5 mt-5 text-base font-semibold tracking-tight">
                    What stood out?{' '}
                    <span className="text-[13px] font-normal text-[#64655F]">Optional</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {VIBE_TAG_OPTIONS.map((t) => {
                      const active = tags.includes(t.slug)
                      return (
                        <button
                          type="button"
                          key={t.slug}
                          aria-pressed={active}
                          onClick={() =>
                            setTags((prev) =>
                              prev.includes(t.slug)
                                ? prev.filter((id) => id !== t.slug)
                                : [...prev, t.slug],
                            )
                          }
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-black/15 bg-white px-3.5 text-[14px] font-medium tracking-[-.015em] hover:border-black aria-pressed:border-[#E4DB6D] aria-pressed:bg-[#F4EB7A]"
                        >
                          {active && <Check className="size-4" aria-hidden />}
                          {t.label}
                        </button>
                      )
                    })}
                  </div>
                  <label
                    htmlFor="feedback-private-note"
                    className="mb-2 mt-5 block text-base font-semibold tracking-tight"
                  >
                    Private note{' '}
                    <span className="text-[13px] font-normal text-[#64655F]">Optional</span>
                  </label>
                  <textarea
                    rows={3}
                    maxLength={600}
                    id="feedback-private-note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="What worked well or could be better?"
                    className="block w-full resize-y rounded-2xl border border-black/20 bg-white px-3.5 py-3 text-[16px] leading-snug tracking-tight placeholder:text-[#74756F] focus:border-black"
                  />
                  <p className="mt-2 flex items-start gap-1.5 text-[13px] leading-snug text-[#5C5E57]">
                    <LockKeyhole className="mt-px size-[14px] shrink-0" aria-hidden />
                    {preview
                      ? 'Local preview. Notes are discarded and nothing is sent to the organiser.'
                      : 'Your note stays private. Ratings and tags can appear in feedback summaries for this session and the host.'}
                  </p>
                  {error && (
                    <p role="alert" className="mt-3 text-sm text-[#9C3221]">
                      {error}
                    </p>
                  )}
                  <button
                    type="submit"
                    className="mt-5 min-h-[52px] w-full rounded-full bg-[#F4EB7A] text-base font-semibold tracking-tight hover:bg-[#EDE269] disabled:opacity-60"
                  >
                    {busy ? 'Saving…' : saved ? 'Save changes' : 'Save feedback'}
                  </button>
                </fieldset>
              </form>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {!onSaved && (
        <div className="mt-3">
          <SafetyReportButton
            hostedEventId={hostedEventId}
            hostId={hostId}
            targetLabel={eventTitle}
            defaultEmail={attendeeEmail}
            label="Report a safety issue"
          />
        </div>
      )}
    </section>
  )
}
