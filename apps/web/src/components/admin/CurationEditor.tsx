'use client'

import { useState, type FormEvent } from 'react'
import { ArrowLeft, Check, LockKeyhole, TriangleAlert } from 'lucide-react'
import { toSGDateStr } from '@/lib/event-dates'
import { safeSourceUrl } from '@/lib/curation-checks'
import type { CurationEdit, CurationSession, ReviewFlag } from '@/lib/curation-types'

interface EditorProps {
  row: CurationSession
  flags: ReviewFlag[]
  busy: boolean
  onSave: (changes: CurationEdit) => void
  onCancel: () => void
}

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const label = 'block min-w-0 text-xs font-semibold'
const input =
  'mt-1.5 block min-h-11 w-full min-w-0 max-w-full rounded-[10px] border border-black/10 bg-[#F8F8F4] px-3 py-2 text-base font-normal leading-snug text-[#171914] placeholder:text-[#696B64] focus:outline-2 focus:outline-offset-1 focus:outline-[#17623E] sm:text-sm'
const checkbox = 'size-[17px] shrink-0 accent-[#17623E]'

export function CurationEditor(props: EditorProps) {
  // A new selection must never inherit an in-progress edit or private confirmation.
  return <EditorForm key={props.row.id + ':' + props.row.updatedAt} {...props} />
}

function EditorForm({ row, flags, busy, onSave, onCancel }: EditorProps) {
  const [verified, setVerified] = useState(false)
  const [error, setError] = useState('')
  const weekly = row.kind === 'RECURRING'
  const cancellation = row.kind === 'CANCELLATION'

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const field = (name: string) => String(form.get(name) ?? '').trim()
    const title = cancellation ? row.title : field('title')
    if (!title) return setError('Enter a session name.')
    const sourceUrl = field('sourceUrl') || null
    if (sourceUrl && !safeSourceUrl(sourceUrl)) {
      return setError('Enter a public HTTP or HTTPS link, or leave the source blank.')
    }
    const evidence = field('evidence')
    if (verified && !evidence) return setError('Add the source you checked and what it confirmed.')

    onSave({
      title,
      place: cancellation ? row.place : field('place'),
      note: field('note') || null,
      startTime: cancellation ? row.startTime : field('startTime') || null,
      endTime: cancellation ? row.endTime : field('endTime') || null,
      eventDate: cancellation ? row.eventDate : weekly ? null : field('eventDate'),
      weekday: weekly ? field('weekday') : null,
      pausedUntil: weekly ? field('pausedUntil') || null : null,
      approxTime: cancellation ? row.approxTime : form.has('approxTime'),
      sourceUrl,
      verificationNote: verified ? toSGDateStr(new Date()) + ' · ' + evidence : null,
    })
  }

  return (
    <form
      className="min-w-0 p-4 text-[#171914] sm:p-5"
      onSubmit={submit}
      onChange={() => setError('')}
    >
      <fieldset disabled={busy} className="min-w-0 disabled:opacity-70">
        <button
          type="button"
          className="inline-flex min-h-10 items-center gap-1.5 text-xs font-medium text-[#60635D] hover:underline"
          onClick={onCancel}
        >
          <ArrowLeft aria-hidden size={16} /> Back to draft
        </button>
        <h3 className="mt-2 text-[22px] font-semibold leading-tight tracking-[-0.04em]">
          {cancellation ? 'Review cancellation' : flags.length ? 'Resolve listing' : 'Edit update'}
        </h3>
        <p className="mt-1 text-[13px] text-[#60635D] [overflow-wrap:anywhere]">
          {cancellation
            ? 'Cancelled date · ' + row.eventDate
            : weekly
              ? 'Weekly schedule'
              : 'One-off session'}
          {row.hostName && ' · ' + row.hostName}
        </p>
        {flags.length > 0 && (
          <ul className="mt-4 space-y-3 rounded-[13px] bg-[#FFF5EA] p-3.5 text-[13px]">
            {flags.map((flag) => (
              <li key={flag.code}>
                <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#91490F]">
                  <TriangleAlert aria-hidden size={15} /> {flag.label}
                </p>
                <p className="[overflow-wrap:anywhere]">{flag.detail}</p>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 grid gap-3" onChange={() => setVerified(false)}>
          {!cancellation && (
            <>
              <label className={label}>
                Session name
                <input
                  className={input}
                  name="title"
                  maxLength={200}
                  defaultValue={row.title}
                  required
                />
              </label>
              <div className="grid min-w-0 gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(132px,100%),1fr))]">
                {weekly ? (
                  <label className={label}>
                    Day
                    <select
                      className={input}
                      name="weekday"
                      defaultValue={row.weekday ?? ''}
                      required
                    >
                      <option value="">Select a day</option>
                      {days.map((day) => (
                        <option value={day.slice(0, 3).toLowerCase()} key={day}>
                          {day}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className={label}>
                    Date
                    <input
                      type="date"
                      className={input}
                      name="eventDate"
                      defaultValue={row.eventDate ?? ''}
                      required
                    />
                  </label>
                )}
                <label className={label}>
                  Start (SGT)
                  <input
                    type="time"
                    className={input}
                    name="startTime"
                    defaultValue={row.startTime ?? ''}
                    required
                  />
                </label>
                <label className={label}>
                  End (optional)
                  <input
                    type="time"
                    className={input}
                    name="endTime"
                    defaultValue={row.endTime ?? ''}
                  />
                </label>
                {weekly && (
                  <label className={label}>
                    Paused until
                    <input
                      type="date"
                      className={input}
                      name="pausedUntil"
                      defaultValue={row.pausedUntil ?? ''}
                    />
                  </label>
                )}
              </div>
              <label className="flex min-h-9 items-center gap-2 text-[13px]">
                <input
                  className={checkbox}
                  type="checkbox"
                  name="approxTime"
                  defaultChecked={row.approxTime}
                />
                Start time is approximate
              </label>
              <label className={label}>
                Meeting point
                <input className={input} name="place" defaultValue={row.place} maxLength={300} />
              </label>
            </>
          )}
          <label className={label}>
            {cancellation ? 'Cancellation note' : 'Public listing copy and price'}
            <textarea
              className={input}
              name="note"
              defaultValue={row.note ?? ''}
              maxLength={300}
              rows={3}
            />
          </label>
          <label className={label}>
            {row.kind === 'ONE_OFF' ? 'Public event link' : 'Source link'}
            <input
              type="url"
              className={input}
              name="sourceUrl"
              defaultValue={row.sourceUrl ?? ''}
              placeholder="https://"
              maxLength={500}
            />
          </label>
        </div>
        <div className="my-4 border-t border-black/10 pt-3">
          {row.verificationNote && (
            <p className="mb-2 text-xs leading-relaxed text-[#60635D] [overflow-wrap:anywhere]">
              Previous check · {row.verificationNote}. Saving clears this check unless you verify
              the new draft.
            </p>
          )}
          <label className="flex min-h-10 items-center gap-2.5 text-[13px] font-medium">
            <input
              className={checkbox}
              type="checkbox"
              name="verified"
              checked={verified}
              onChange={(event) => setVerified(event.target.checked)}
            />
            I verified these details with the organiser or source.
          </label>
          {verified && (
            <label className={label}>
              <span className="flex items-center gap-1.5">
                <LockKeyhole aria-hidden size={13} /> Private confirmation note
              </span>
              <input
                className={input}
                name="evidence"
                maxLength={487}
                placeholder="What you checked and where"
                required
              />
              <span className="mt-1.5 block font-normal text-[#60635D]">
                Today’s Singapore date is added when you save.
              </span>
            </label>
          )}
        </div>
        {error && (
          <p role="alert" className="mb-3 text-sm text-[#A13D2B]">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2 border-t border-black/10 pt-3.5 text-[13px] font-semibold">
          <button
            type="submit"
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#F4EB7A] px-4 hover:bg-[#EAE061] sm:flex-none"
          >
            <Check aria-hidden size={16} /> {busy ? 'Saving…' : 'Save draft'}
          </button>
          <button
            type="button"
            className="min-h-11 rounded-full px-3 text-[#60635D] hover:bg-[#F5F6F1]"
            onClick={onCancel}
          >
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  )
}
