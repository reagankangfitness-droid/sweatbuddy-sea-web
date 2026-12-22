'use client'

import { useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  MapPin,
  Pencil,
  Sparkles,
  X,
} from 'lucide-react'
import { CommunityCover } from '@/components/directory/CommunityCover'
import { getCategoryLabel } from '@/lib/directory-constants'
import type { DirectoryCommunity } from '@/lib/directory'
import type { CurationSession, QueueEntry, ReviewAction } from '@/lib/curation-types'
import { safeSourceUrl } from '@/lib/curation-checks'
import { formatSessionTime } from '@/lib/weekly-sessions'

export const pill =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-black/10 px-4 text-[13px] font-semibold hover:border-black/40 disabled:opacity-50'
const day = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Singapore',
})
const weekdays: Record<string, string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
}
export function when(row: CurationSession) {
  if (row.weekday) return 'Every ' + (weekdays[row.weekday] ?? row.weekday)
  return row.eventDate && Number.isFinite(Date.parse(row.eventDate))
    ? day.format(new Date(row.eventDate))
    : 'Check date'
}
function schedule(row: CurationSession) {
  const time = row.startTime
    ? (row.approxTime ? 'Around ' : '') + formatSessionTime(row.startTime, row.endTime ?? undefined)
    : ''
  return [when(row), time, row.pausedUntil && 'Paused until ' + row.pausedUntil]
    .filter(Boolean)
    .join(' · ')
}
export function sourceLabel(row: CurationSession) {
  const url = safeSourceUrl(row.sourceUrl)
  if (!url) return 'No source'
  const site = new URL(url).hostname.replace(/^www\./, '')
  const labels: Record<string, string> = {
    't.me': 'Telegram',
    'meetup.com': 'Meetup',
    'reclub.co': 'Reclub',
    'eventbrite.sg': 'Eventbrite',
    'eventbrite.com': 'Eventbrite',
    'instagram.com': 'Instagram',
    'strava.com': 'Strava',
  }
  return Object.hasOwn(labels, site) ? labels[site] : site
}
export function Cover({
  row,
  club,
  thumb = false,
}: {
  row: CurationSession
  club?: DirectoryCommunity
  thumb?: boolean
}) {
  const category = club?.category ?? row.category ?? ''
  const name = club?.name ?? row.hostName ?? row.title
  if (club?.coverImage)
    return (
      <CommunityCover
        name={name}
        src={club.coverImage}
        category={category}
        sizes={thumb ? '56px' : '(max-width:767px) 100vw, 740px'}
        className="object-cover object-[50%_8%]"
        variant="thumb"
        priority={!thumb}
      />
    )
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden bg-[#497167]">
      {/racquet|padel|pickleball|tennis/i.test(category + ' ' + name) ? (
        <svg viewBox="0 0 300 130" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
          <g transform="rotate(-23 150 65)" fill="none" stroke="#f4f4de" strokeOpacity=".72">
            <path
              d="M25 -40 H275 V170 H25 Z M25 65 H275 M150 -40 V170 M80 -40 V170 M220 -40 V170"
              strokeWidth="1.6"
            />
            <path d="M150 -40 V170" stroke="#203f37" strokeWidth="5" />
            <circle cx="156" cy="70" r="28" fill="#23342b" stroke="none" />
            <circle cx="150" cy="64" r="28" fill="#F4EB7A" />
            {[
              [138, 52],
              [151, 46],
              [165, 54],
              [151, 64],
              [134, 70],
              [147, 81],
              [165, 74],
            ].map(([x, y]) => (
              <circle key={y} cx={x} cy={y} r="4" stroke="none" fill="#a6a148" />
            ))}
          </g>
        </svg>
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-[#465945] text-2xl font-bold tracking-tighter text-[#f4eb7a]">
          {name
            .split(/\s+/)
            .slice(0, 2)
            .map((x) => x[0])
            .join('')
            .toUpperCase()}
        </div>
      )}
    </div>
  )
}

function Evidence({ entry }: { entry: QueueEntry }) {
  const { row, target } = entry
  const source = safeSourceUrl(row.sourceUrl)
  const compare = target && row.kind !== 'CANCELLATION'
  const fields: [string, (s: CurationSession) => string | null][] = [
    ['Title', (s) => s.title],
    ['Schedule', schedule],
    ['Meeting point', (s) => s.place],
    ['Public note', (s) => s.note],
    ['Source', (s) => safeSourceUrl(s.sourceUrl)],
  ]
  return (
    <details className="group border-b border-black/10 py-1 text-[13px]">
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1.5 font-medium text-[#52564f] [&::-webkit-details-marker]:hidden">
        <BookOpen size={15} />
        Review evidence
        <ChevronDown size={14} className="group-open:rotate-180" />
      </summary>
      <div className="space-y-3 pb-4">
        {target && (
          <div className="rounded-xl bg-[#f6f6f2] p-3">
            <strong>{compare ? 'Current listing → Draft' : 'Weekly session affected'}</strong>
            {compare ? (
              fields.map(([name, read]) =>
                read(target) === read(row) ? null : (
                  <p className="mt-1.5" key={name}>
                    <b>{name}</b> <del className="text-neutral-500">{read(target) || 'None'}</del> →{' '}
                    {read(row) || 'None'}
                  </p>
                ),
              )
            ) : (
              <p>
                {target.title} · {schedule(target)} · {target.place}
              </p>
            )}
            {compare && fields.every(([, read]) => read(row) === read(target)) && (
              <p>Schedule and public details unchanged.</p>
            )}
          </div>
        )}
        {row.reason && (
          <div>
            <b>Why it was flagged</b>
            <p className="whitespace-pre-line">{row.reason.split(' "Approve + trust host"')[0]}</p>
          </div>
        )}
        <div>
          <b>Source</b>
          <p>
            {source ? (
              <a href={source} target="_blank" rel="noopener noreferrer" className="underline">
                {source}
              </a>
            ) : (
              'No announcement linked.'
            )}
          </p>
        </div>
        {row.verificationNote && (
          <div>
            <b>Private confirmation</b>
            <p>{row.verificationNote}</p>
          </div>
        )}
        <p className="text-xs text-neutral-600">
          {row.status === 'LIVE' ? 'Live listing' : entry.edited ? 'Edited draft' : 'Draft'} ·
          Updated {day.format(new Date(row.updatedAt))} · Singapore time
        </p>
      </div>
    </details>
  )
}

function describeUpdate(row: CurationSession, original: CurationSession) {
  if (row.kind === 'CANCELLATION') return null
  const changes: string[] = []
  if (row.title !== original.title) changes.push('title')
  if (schedule(row) !== schedule(original)) changes.push('schedule')
  if (row.place !== original.place) changes.push('meeting point')
  if (row.note !== original.note) changes.push('public note')
  if (row.sourceUrl !== original.sourceUrl) changes.push('source link')
  return changes.length
    ? 'Update the ' + new Intl.ListFormat('en-GB').format(changes)
    : 'Confirm the existing schedule'
}

export function CurationReview({
  entry,
  club,
  rule,
  busy,
  onEdit,
  onDecide,
}: {
  entry: QueueEntry
  club?: DirectoryCommunity
  rule?: string
  busy: boolean
  onEdit: () => void
  onDecide: (action: ReviewAction) => void
}) {
  const [hostOpen, setHostOpen] = useState(false)
  const { row, flags, ready } = entry
  const source = safeSourceUrl(row.sourceUrl)
  const hostUrl =
    safeSourceUrl(club?.websiteUrl) ??
    safeSourceUrl(club?.primaryJoinUrl) ??
    safeSourceUrl(club?.sourceUrl)
  const live = row.status === 'LIVE'
  const cancel = row.kind === 'CANCELLATION'
  const suggestion = entry.target ? describeUpdate(row, entry.target) : null
  const approvedLabel = cancel
    ? 'Approve cancellation'
    : entry.target
      ? 'Approve update'
      : 'Approve & publish'
  const category = club?.category || row.category
  const host = club?.name || row.hostName || row.communitySlug
  return (
    <div className="[overflow-wrap:anywhere]">
      <div className="relative isolate flex min-h-[188px] flex-col justify-between gap-12 overflow-hidden bg-black p-4 text-white sm:min-h-[214px] sm:p-5">
        <Cover row={row} club={club} />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/5" />
        <div className="relative flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold">
          <span className="rounded-full bg-black/65 px-2.5 py-1">
            {category ? getCategoryLabel(category) : 'Community session'}
          </span>
          {source && (
            <a
              href={source}
              rel="noopener noreferrer"
              target="_blank"
              className="inline-flex max-w-[70%] items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs text-black hover:underline"
            >
              <span className="truncate">{sourceLabel(row)}</span>
              <ArrowUpRight size={14} />
            </a>
          )}
        </div>
        <div className="relative">
          <h2 className="text-[26px] font-semibold leading-[1.1] tracking-[-.05em] sm:text-3xl">
            {row.title}
          </h2>
          <button
            className="mt-1.5 inline-flex items-center gap-1 text-left text-[13px] font-medium hover:underline"
            aria-expanded={hostOpen}
            onClick={() => setHostOpen(!hostOpen)}
          >
            {host}
            <ChevronRight size={14} className={hostOpen ? 'rotate-90' : ''} />
          </button>
        </div>
      </div>
      {hostOpen && (
        <div className="space-y-1 border-b border-black/10 bg-[#f7f7f3] p-4 text-[13px] sm:px-5">
          <strong>{host}</strong>
          <p>
            {club
              ? club.isActive && club.moderationStatus === 'LIVE'
                ? 'Listed community'
                : 'Community is offline'
              : rule === 'TRUSTED'
                ? 'Trusted organiser'
                : rule === 'BLOCKED'
                  ? 'Blocked organiser'
                  : 'Unlisted organiser · Review each session individually'}
          </p>
          {club?.usualSchedule && <p>Usual schedule · {club.usualSchedule}</p>}
          {hostUrl && (
            <a
              href={hostUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 underline"
            >
              Check organiser page <ArrowUpRight size={14} />
            </a>
          )}
        </div>
      )}

      <div className="p-4 text-[13px] leading-relaxed sm:p-5">
        <div className="mb-4 space-y-2 font-medium">
          <p className="flex items-start gap-2">
            <CalendarDays size={16} className="mt-0.5 shrink-0 text-neutral-600" />
            {cancel ? 'Cancel on ' : ''}
            {schedule(row)}
          </p>
          {!cancel && (
            <p className="flex items-start gap-2">
              <MapPin size={16} className="mt-0.5 shrink-0 text-neutral-600" />
              {row.place || 'Meeting point missing'}
            </p>
          )}
        </div>
        {flags.length > 0 && (
          <div
            className={`mb-3 space-y-2 rounded-[14px] p-4 ${ready ? 'bg-[#edf6ec]' : 'bg-[#fff4e9]'}`}
          >
            {flags.map((f) => (
              <div key={f.code}>
                <b
                  className={`flex items-center gap-1.5 text-xs ${ready ? 'text-[#17623E]' : 'text-[#91490f]'}`}
                >
                  {ready ? <Check size={15} /> : <CircleAlert size={15} />}
                  {f.label}
                </b>
                {!ready && <p className="mt-1">{f.detail}</p>}
              </div>
            ))}
            {ready && <p className="font-medium text-[#17623E]">{row.verificationNote}</p>}
          </div>
        )}
        {(row.note || suggestion || !flags.length || live || cancel) && (
          <div className="rounded-[14px] bg-[#f5f6f1] p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#17623E]">
              <Sparkles size={15} />
              {live
                ? 'Live listing'
                : cancel
                  ? 'Proposed cancellation'
                  : entry.target
                    ? 'Suggested update'
                    : 'Proposed listing'}
            </div>
            {suggestion && (
              <p className="mt-1.5 text-base font-semibold tracking-tight">{suggestion}</p>
            )}
            {row.note && (
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed">{row.note}</p>
            )}
            {((!row.note && !suggestion) || live || cancel) && (
              <p className="mt-1.5">
                {live
                  ? 'Save a correction as a draft. The current listing stays online until you approve the update.'
                  : cancel
                    ? 'Only this date will be removed from the weekly schedule.'
                    : row.reason?.split(' "Approve + trust host"')[0] ||
                      'Compare the details with the organiser’s announcement before publishing.'}
              </p>
            )}
          </div>
        )}
        <Evidence entry={entry} />
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <button
            disabled={busy}
            className={pill + ' border-transparent bg-[#f4eb7a] hover:bg-[#ece161]'}
            onClick={() => (ready ? onDecide('approve') : onEdit())}
          >
            {ready ? <Check size={16} /> : <Pencil size={15} />}
            {ready ? approvedLabel : 'Review & edit'}
          </button>
          {ready && (
            <button disabled={busy} className={pill} onClick={onEdit}>
              <Pencil size={15} />
              Edit
            </button>
          )}
          <button className={pill} disabled={busy} onClick={() => onDecide('hold')}>
            Hold
          </button>
          <button
            className="ml-auto inline-flex min-h-10 items-center gap-1 px-1.5 font-medium text-neutral-600 hover:text-red-800"
            disabled={busy}
            onClick={() => onDecide('reject')}
          >
            <X size={15} />
            {live ? 'Dismiss' : 'Reject'}
          </button>
        </div>
      </div>
    </div>
  )
}
