'use client'

import { useState, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Bookmark, Check, Flag, X } from 'lucide-react'
import { toast } from 'sonner'
import { useClubBookmarks } from './club-bookmarks'

type ClubProps = { slug: string; name: string }

export function DetailSaveButton({ slug, name }: ClubProps) {
  const { isSaved, toggleClub } = useClubBookmarks()
  const saved = isSaved(slug)
  return (
    <button
      type="button"
      onClick={() => toggleClub(slug, name)}
      aria-pressed={saved}
      className="inline-flex h-12 min-w-[98px] shrink-0 items-center justify-center gap-2 rounded-full border border-black/15 bg-white px-4 text-[14px] font-semibold tracking-[-0.015em] text-black transition-colors hover:border-black/40 aria-pressed:bg-[#F4EB7A]"
    >
      <Bookmark aria-hidden className="size-[17px]" fill={saved ? 'currentColor' : 'none'} />
      {saved ? 'Saved' : 'Save'}
    </button>
  )
}

export const clubField =
  'mt-1.5 block min-h-12 w-full min-w-0 rounded-xl border border-black/20 bg-white px-3 py-2.5 text-base font-normal tracking-normal text-[#11120F] placeholder:text-[#71736C] focus:border-black focus:outline-2 focus:outline-offset-1 focus:outline-black'

export function ClubDialogContent({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[3px]" />
      <Dialog.Content className="fixed left-1/2 top-1/2 z-[71] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[445px] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-3xl bg-[#FAF9F6] p-5 text-[14px] font-medium text-[#11120F] shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-2">
          <Dialog.Title className="min-w-0 break-words text-[24px] font-semibold leading-[1.1] tracking-[-0.045em] sm:text-[27px]">
            {title}
          </Dialog.Title>
          <Dialog.Close
            type="button"
            aria-label="Close"
            className="-mr-2.5 -mt-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-black/5"
          >
            <X className="size-5" aria-hidden />
          </Dialog.Close>
        </div>
        <Dialog.Description className="mt-1 break-words font-normal leading-relaxed text-[#565851]">
          {description}
        </Dialog.Description>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  )
}

export function ClubFormActions({
  label,
  submitting,
  error,
}: {
  label: string
  submitting: boolean
  error: string
}) {
  return (
    <>
      {error && (
        <p role="alert" className="break-words font-normal text-[#9A3226]">
          {error}
        </p>
      )}
      <div className="flex items-center gap-2 pt-1 font-semibold">
        <Dialog.Close
          type="button"
          className="min-h-12 rounded-full border border-black/15 px-4 hover:border-black/40"
        >
          Cancel
        </Dialog.Close>
        <button
          type="submit"
          disabled={submitting}
          className="min-h-12 flex-1 rounded-full bg-[#F4EB7A] px-3 py-2 leading-tight hover:bg-[#EBE063] disabled:opacity-60"
        >
          {submitting ? 'Sending…' : label}
        </button>
      </div>
    </>
  )
}

export function ReportOutdatedTrigger({ slug, name }: ClubProps) {
  const [open, setOpen] = useState(false)
  const [issueType, setIssueType] = useState('schedule_changed')
  const [details, setDetails] = useState('')
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const [errorMessage, setErrorMessage] = useState('')

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setErrorMessage('')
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
      toast('Report sent for review')
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to send report')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setSubmitted(false)
          setErrorMessage('')
        }
        setOpen(next)
      }}
    >
      <Dialog.Trigger
        type="button"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-black/15 bg-white px-3.5 text-[13px] font-semibold tracking-[-0.01em] text-[#444641] hover:border-black/40 hover:text-black"
      >
        <Flag className="size-[15px] shrink-0" aria-hidden />
        Report outdated info
      </Dialog.Trigger>
      <ClubDialogContent title="Report outdated info" description={name}>
        {submitted ? (
          <div className="mt-5 text-center">
            <p
              role="status"
              className="flex items-center justify-center gap-2 py-4 text-lg font-semibold tracking-tight"
            >
              <Check className="size-5 text-[#296146]" aria-hidden /> Report received
            </p>
            <Dialog.Close
              type="button"
              className="mt-3 min-h-12 w-full rounded-full bg-[#F4EB7A] font-semibold"
            >
              Done
            </Dialog.Close>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 grid min-w-0 grid-cols-1 gap-4">
            <label>
              What changed?
              <select
                value={issueType}
                onChange={(event) => setIssueType(event.target.value)}
                className={clubField}
              >
                <option value="schedule_changed">Schedule or location</option>
                <option value="broken_link">Broken join link</option>
                <option value="inactive_club">Inactive club</option>
                <option value="pricing_changed">Price or membership</option>
                <option value="other">Other correction</option>
              </select>
            </label>
            <label>
              Details (optional)
              <textarea
                rows={3}
                maxLength={1500}
                value={details}
                onChange={(event) => setDetails(event.target.value)}
                placeholder="What should the listing say?"
                className={clubField}
              />
            </label>
            <label>
              Your email (optional)
              <input
                type="email"
                autoComplete="email"
                maxLength={255}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className={clubField}
              />
            </label>
            <ClubFormActions label="Send report" submitting={submitting} error={errorMessage} />
          </form>
        )}
      </ClubDialogContent>
    </Dialog.Root>
  )
}
