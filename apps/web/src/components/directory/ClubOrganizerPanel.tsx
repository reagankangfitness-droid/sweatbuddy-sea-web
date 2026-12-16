'use client'

import { useState } from 'react'
import Link from 'next/link'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowRight, Check } from 'lucide-react'
import { ClubDialogContent, ClubFormActions, clubField } from './CommunityDetailActions'
import { toast } from 'sonner'

interface ClubOrganizerPanelProps {
  slug: string
  name: string
}

export function ClubOrganizerPanel({ slug, name }: ClubOrganizerPanelProps) {
  const [confirmOpen, setConfirmOpen] = useState(false)

  // Quick schedule check-in
  const [confirmContact, setConfirmContact] = useState('')
  const [confirmNote, setConfirmNote] = useState('')
  const [confirmSubmitting, setConfirmSubmitting] = useState(false)
  const [confirmError, setConfirmError] = useState('')
  const [confirmedToday, setConfirmedToday] = useState(false)
  const [scheduleVerified, setScheduleVerified] = useState(false)

  const action =
    'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-black/15 bg-white px-3 py-2 text-[13px] font-semibold tracking-[-0.015em] text-[#11120F] hover:border-black/40'
  const hostNewHref = `/host/new?club=${encodeURIComponent(slug)}`

  async function handleConfirmSubmit(event: React.FormEvent) {
    event.preventDefault()
    setConfirmError('')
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
      setConfirmError(error instanceof Error ? error.message : 'Unable to confirm schedule')
    } finally {
      setConfirmSubmitting(false)
    }
  }

  return (
    <div className="py-2 text-sm">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Link
          href={`/host/setup?club=${encodeURIComponent(slug)}`}
          className="col-span-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#11120F] px-4 text-[13px] font-semibold text-white hover:bg-[#30322D]"
        >
          Claim or manage club <ArrowRight className="size-4" aria-hidden />
        </Link>
        <Link href={hostNewHref} className={action}>
          Publish a session
        </Link>

        <Dialog.Root
          open={confirmOpen}
          onOpenChange={(next) => {
            if (next && confirmedToday) return
            if (next) setConfirmError('')
            setConfirmOpen(next)
          }}
        >
          <Dialog.Trigger type="button" className={action} aria-disabled={confirmedToday}>
            {confirmedToday ? (scheduleVerified ? 'Confirmed' : 'Submitted') : 'Confirm times'}
          </Dialog.Trigger>
          <ClubDialogContent
            title="Confirm times"
            description={
              'Check the schedule for ' +
              name +
              '. We review submissions from anyone who isn’t an approved organiser.'
            }
          >
            <form onSubmit={handleConfirmSubmit} className="mt-5 grid grid-cols-1 gap-4">
              <label>
                Your @handle or email
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={200}
                  autoCapitalize="none"
                  spellCheck={false}
                  value={confirmContact}
                  onChange={(event) => setConfirmContact(event.target.value)}
                  className={clubField}
                />
              </label>
              <label>
                Note (optional)
                <textarea
                  rows={2}
                  maxLength={500}
                  value={confirmNote}
                  onChange={(event) => setConfirmNote(event.target.value)}
                  className={clubField}
                />
              </label>
              <ClubFormActions
                label="Submit schedule check"
                submitting={confirmSubmitting}
                error={confirmError}
              />
            </form>
          </ClubDialogContent>
        </Dialog.Root>
      </div>

      {confirmedToday && (
        <p role="status" className="mt-3 flex items-center gap-1.5 font-medium text-[#296146]">
          <Check className="size-4 shrink-0" aria-hidden />
          {scheduleVerified ? 'Schedule marked current today.' : 'Schedule update sent for review.'}
        </p>
      )}
    </div>
  )
}
