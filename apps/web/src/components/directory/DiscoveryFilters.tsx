'use client'

import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { CalendarDays, Check, ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import {
  DIRECTORY_CATEGORIES,
  SINGAPORE_REGIONS,
  TIME_OF_DAY_OPTIONS,
} from '@/lib/directory-constants'
import {
  defaultDiscovery,
  discoveryDayLabel,
  findActivities,
  singaporeDay,
  type DiscoveryData,
  type DiscoveryFilters as Filters,
} from '@/lib/explore-directory'
import type { LiveMapBounds } from '@/lib/live-map'

type Props = {
  filters: Filters
  now: number
  data: DiscoveryData
  bounds: LiveMapBounds | null
  onApply: (next: Filters) => void
}
const chip =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-black/15 px-[11px] text-[13px] sm:px-4 sm:text-[14px] font-medium tracking-[-0.015em] hover:border-black/60 aria-pressed:border-[#151612] aria-pressed:bg-[#151612] aria-pressed:text-white'
const heading = 'mb-2 text-[16px] font-semibold tracking-[-0.025em]'
const options = [
  ['free', 'Free only'],
  ['solo', 'Solo-friendly'],
  ['beginner', 'Beginner-friendly'],
  ['bookable', 'Book on SweatBuddies'],
  ['available', 'Spots available'],
] as const

export function extraFilters(f: Filters) {
  return [
    ...options
      .filter(([key]) => f[key])
      .map(([key, label]) => ({ label, patch: { [key]: false } })),
    ...(f.region
      ? [
          {
            label: SINGAPORE_REGIONS.find((r) => r.slug === f.region)?.label,
            patch: { region: '' },
          },
        ]
      : []),
    ...(f.when
      ? [{ label: TIME_OF_DAY_OPTIONS.find((t) => t.slug === f.when)?.label, patch: { when: '' } }]
      : []),
  ]
}

export function DiscoveryFilters({
  filters,
  now,
  data,
  bounds,
  onApply,
  datesOnly = false,
}: Props & { datesOnly?: boolean }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(filters)
  const change = (patch: Partial<Filters>) => setForm((prev) => ({ ...prev, ...patch }))
  const isClubs = filters.mode === 'clubs'
  const count = extraFilters(filters).length
  const result = open ? findActivities(data, form, now, null, bounds) : null
  const total = result ? (isClubs ? result.clubs.length : result.events.length) : 0
  const lastDay = data.events.reduce((last, event) => (event.date > last ? event.date : last), '')
  const horizon = Math.min(
    15,
    Math.max(
      7,
      1 + (Date.parse(lastDay || singaporeDay(now)) - Date.parse(singaporeDay(now))) / 86400000,
    ),
  )
  const days = Array.from({ length: horizon }, (_, i) => {
    const date = new Date(now + i * 86400000)
    return {
      key: i === 0 ? 'today' : i === 1 ? 'tomorrow' : singaporeDay(date.getTime()),
      day: date.toLocaleDateString('en-SG', { weekday: 'short', timeZone: 'Asia/Singapore' }),
      num: date.toLocaleDateString('en-SG', { day: 'numeric', timeZone: 'Asia/Singapore' }),
      full: date.toLocaleDateString('en-SG', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        timeZone: 'Asia/Singapore',
      }),
    }
  })
  const apply = (next: Filters) => {
    onApply(next)
    setOpen(false)
  }
  const pickDate = (date: string) => {
    if (datesOnly) apply({ ...filters, date })
    else change({ date })
  }
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        if (value) setForm(filters)
        setOpen(value)
      }}
    >
      <Dialog.Trigger asChild>
        {datesOnly ? (
          <button
            type="button"
            aria-label={`Choose date, ${discoveryDayLabel(filters.date, now)}`}
            className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-[14px] font-medium hover:border-black ${filters.date ? 'border-[#DCD15D] bg-[#F4EB7A]' : 'border-black/15'}`}
          >
            <CalendarDays className="size-4" aria-hidden />
            {discoveryDayLabel(filters.date, now)} <ChevronDown className="size-3.5" aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            aria-label="Filters"
            className={`relative inline-flex h-12 min-w-12 shrink-0 items-center justify-center gap-2 rounded-full border text-sm font-semibold hover:border-black sm:px-5 ${count ? 'border-black bg-black text-white' : 'border-black/20 bg-white'}`}
          >
            <SlidersHorizontal className="size-[18px]" aria-hidden />
            <span className="hidden sm:inline">Filters</span>
            {count > 0 && (
              <span className="grid size-5 place-items-center rounded-full bg-[#F4EB7A] text-xs text-black max-sm:absolute max-sm:-right-1 max-sm:-top-1">
                {count}
              </span>
            )}
          </button>
        )}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[65] bg-black/55 backdrop-blur-[3px]" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-[66] mx-auto flex max-h-[92dvh] w-full max-w-[510px] flex-col overflow-hidden rounded-t-[28px] bg-[#FAF9F6] text-[#11120F] shadow-xl outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-[28px]"
        >
          <div className="flex items-center justify-between border-b border-black/10 px-5 py-3 sm:px-7">
            <Dialog.Title className="text-[24px] font-semibold tracking-[-0.045em]">
              {datesOnly ? 'Choose a date' : 'Filters'}
            </Dialog.Title>
            <Dialog.Close
              aria-label={datesOnly ? 'Close dates' : 'Close filters'}
              className="-mr-2 grid size-11 place-items-center rounded-full hover:bg-black/5"
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="space-y-4 overflow-y-auto overscroll-contain px-5 py-4 sm:px-7 sm:py-5">
            {!isClubs ? (
              <fieldset>
                {!datesOnly && <legend className={heading}>When</legend>}
                <div className="flex flex-wrap gap-2">
                  {[
                    ['', 'Any date'],
                    ['today', 'Today'],
                    ['tomorrow', 'Tomorrow'],
                    ['weekend', 'This weekend'],
                  ].map(([key, label]) => (
                    <button
                      type="button"
                      key={key}
                      className={chip}
                      aria-pressed={form.date === key}
                      onClick={() => pickDate(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-7 gap-1.5">
                  {days.map((day) => (
                    <button
                      type="button"
                      key={day.key}
                      aria-pressed={form.date === day.key}
                      aria-label={day.full}
                      onClick={() => pickDate(day.key)}
                      className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border border-black/10 hover:border-black/45 aria-pressed:border-[#DEDA7B] aria-pressed:bg-[#F4EB7A]"
                    >
                      <span className="text-[11px] font-medium text-black/65">{day.day}</span>
                      <span className="text-[15px] font-semibold">{day.num}</span>
                    </button>
                  ))}
                </div>
                {datesOnly && (
                  <p className="mt-5 pb-[env(safe-area-inset-bottom)] text-[13px] text-[#62635B]">
                    Dates and times are in Singapore time (SGT).
                  </p>
                )}
              </fieldset>
            ) : (
              <fieldset>
                <legend className={heading}>Usual schedule</legend>
                <div className="flex flex-wrap gap-2">
                  {TIME_OF_DAY_OPTIONS.map((t) => (
                    <button
                      type="button"
                      key={t.slug}
                      className={chip}
                      aria-pressed={form.when === t.slug}
                      onClick={() => change({ when: form.when === t.slug ? '' : t.slug })}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            {!datesOnly && (
              <>
                <fieldset>
                  <legend className={heading}>Activity</legend>
                  <div className="flex flex-wrap gap-2">
                    {DIRECTORY_CATEGORIES.map((c) => (
                      <button
                        type="button"
                        key={c.slug}
                        className={chip}
                        aria-pressed={form.category === c.slug}
                        onClick={() => change({ category: form.category === c.slug ? '' : c.slug })}
                      >
                        {c.shortLabel}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <label className="block">
                  <span className={`block ${heading}`}>Area</span>
                  <select
                    value={form.region}
                    onChange={(e) => change({ region: e.target.value })}
                    className="h-12 w-full rounded-xl border border-black/20 bg-white px-3 text-[16px]"
                  >
                    <option value="">All Singapore</option>
                    {SINGAPORE_REGIONS.map((r) => (
                      <option key={r.slug} value={r.slug}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
                <fieldset>
                  <legend className={heading}>Preferences</legend>
                  <div className="flex flex-wrap gap-2">
                    {options
                      .filter(([key]) => !isClubs || !['bookable', 'available'].includes(key))
                      .map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={form[key]}
                          className={chip}
                          onClick={() => change({ [key]: !form[key] })}
                        >
                          {form[key] && <Check className="size-4" aria-hidden />}
                          {label}
                        </button>
                      ))}
                  </div>
                </fieldset>
              </>
            )}
          </div>
          {!datesOnly && (
            <div className="flex items-center justify-between gap-3 border-t border-black/10 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-7">
              <button
                type="button"
                className="min-h-11 text-sm font-semibold underline underline-offset-4"
                onClick={() =>
                  setForm({
                    ...defaultDiscovery,
                    q: form.q,
                    mode: form.mode,
                    map: form.map,
                    soonest: form.soonest,
                  })
                }
              >
                Reset filters
              </button>
              <button
                type="button"
                onClick={() => apply(form)}
                className="inline-flex min-h-12 items-center rounded-full bg-[#F4EB7A] px-4 text-[14px] sm:px-5 sm:text-[15px] font-semibold tracking-tight hover:bg-[#E9DF57]"
              >
                Show {total}{' '}
                {isClubs ? (total === 1 ? 'club' : 'clubs') : total === 1 ? 'session' : 'sessions'}
              </button>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
