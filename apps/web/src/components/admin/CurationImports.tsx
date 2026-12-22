'use client'

import { useState } from 'react'
import { Check, CircleAlert, Clock3, Eye, Inbox, Minus, X } from 'lucide-react'
import type { CurationRun } from '@/lib/curation-types'
import { EVENT_TIMEZONE, EVENT_TZ_OFFSET, toSGDateStr } from '@/lib/event-dates'

const sources = ['platforms', 'telegram'] as const
type Source = (typeof sources)[number]

const schedule = {
  platforms: { name: 'Event platforms', time: '06:00' },
  telegram: { name: 'Telegram', time: '06:30' },
}
const statusInfo = {
  SUCCESS: { label: 'Completed', Icon: Check, color: 'bg-[#E5F4EB] text-[#17623E]' },
  PARTIAL: { label: 'Partial import', Icon: CircleAlert, color: 'bg-[#FFF0DD] text-[#914911]' },
  FAILED: { label: 'Failed', Icon: X, color: 'bg-[#FCEEE7] text-[#A73F2D]' },
  RUNNING: { label: 'Running', Icon: Clock3, color: 'bg-blue-50 text-blue-800' },
  INTERRUPTED: {
    label: 'No completion recorded',
    Icon: CircleAlert,
    color: 'bg-[#FFF0DD] text-[#914911]',
  },
  EMPTY: { label: 'No history', Icon: Minus, color: 'bg-[#F5F6F1] text-[#666960]' },
  MISSING: { label: 'No run recorded', Icon: CircleAlert, color: 'bg-[#FFF0DD] text-[#914911]' },
  UPCOMING: { label: 'Not due yet', Icon: Clock3, color: 'bg-[#F5F6F1] text-[#666960]' },
  DRY: { label: 'Dry run only', Icon: Eye, color: 'bg-slate-100 text-slate-700' },
}
const dayFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: EVENT_TIMEZONE,
})
const timeFmt = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: EVENT_TIMEZONE,
})

function runState(run: CurationRun, now: Date) {
  // Both readers time out after 5 min. Leave margin for delayed status writes.
  if (run.status === 'RUNNING' && now.getTime() - Date.parse(run.startedAt) > 10 * 60_000)
    return 'INTERRUPTED'
  return run.status
}

function sourceDays(runs: CurationRun[], source: Source, now: Date) {
  const history = runs
    .filter((run) => run.source === source)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  const first = history.at(-1)
  return Array.from({ length: 6 }, (_, i) => {
    const day = new Date(now.getTime() - (5 - i) * 86_400_000)
    const date = toSGDateStr(day)
    const records = history.filter((run) => toSGDateStr(new Date(run.startedAt)) === date)
    // A later preview must never turn a failed production run green.
    const primary = records.find((run) => !run.dryRun) ?? records[0]
    const due = Date.parse(date + 'T' + schedule[source].time + ':00' + EVENT_TZ_OFFSET)
    let status: keyof typeof statusInfo
    if (primary) {
      status = primary.dryRun && primary.status === 'SUCCESS' ? 'DRY' : runState(primary, now)
    } else if (!first || date < toSGDateStr(new Date(first.startedAt))) {
      status = 'EMPTY'
    } else {
      // Fifteen minutes of scheduler jitter, then the reader's full five-minute budget.
      status = now.getTime() < due + 20 * 60_000 ? 'UPCOMING' : 'MISSING'
    }
    return {
      source,
      date,
      label: dayFmt.format(day),
      status,
      records,
      dryRun: primary?.dryRun === true,
    }
  })
}

type Day = ReturnType<typeof sourceDays>[number]
function problem(days: Day[]) {
  const latest = days.findLast((d) => d.status !== 'UPCOMING')
  if (!latest) return null
  const name = schedule[latest.source].name
  const prefix = latest.dryRun ? name + ' dry run' : name + ' import'
  switch (latest.status) {
    case 'FAILED':
      return { day: latest, label: prefix + ' failed', order: 1 }
    case 'INTERRUPTED':
      return { day: latest, label: prefix + ' unfinished', order: 2 }
    case 'PARTIAL':
      return { day: latest, label: prefix + ' incomplete', order: 3 }
    case 'MISSING':
      return { day: latest, label: name + ' run missing', order: 4 }
    case 'DRY':
      return { day: latest, label: name + ' in dry run mode', order: 5 }
    default:
      return null
  }
}

function alerts(groups: Day[][]) {
  return groups
    .map(problem)
    .filter((issue) => issue !== null)
    .sort((a, b) => a.order - b.order)
}

export function importAlert(runs: CurationRun[], unavailable: boolean): string | null {
  if (unavailable) return 'Import history unavailable'
  const now = new Date()
  return alerts(sources.map((s) => sourceDays(runs, s, now)))[0]?.label ?? null
}

function reportLines(run: CurationRun, now: Date) {
  const counts = run.summary
  const status = runState(run, now)
  if (status === 'INTERRUPTED')
    return [
      'The run started but never reported a result. Check the scheduler before relying on this source.',
    ]
  if (status === 'RUNNING') return ['The reader is working. Refresh for its latest result.']
  if (!counts) return ['No report was returned. Check the schedule execution log for this run.']
  if (!counts.sources) return ['The reader found no available sources to check.']
  const required =
    run.source === 'platforms'
      ? ['found', 'errors', 'live', 'drafts', 'updated', 'retired', 'confirmed', 'skipped']
      : ['posts', 'extractions', 'created', 'updated', 'retired']
  if (required.some((key) => counts[key] === undefined))
    return ['Only a partial report was recorded. Check the execution log for details.']
  const lines = []
  if (status === 'FAILED')
    lines.push(
      'Every source check failed. Verify the source pages before approving affected listings.',
    )
  if (status === 'PARTIAL')
    lines.push('Some items could not be read. Check the original listings for changes.')
  if (run.source === 'platforms') {
    lines.push(
      `${counts.sources} source checks · ${counts.found} results before removing duplicates · ${counts.errors} errors`,
    )
    const platforms = ['Meetup', 'Eventbrite', 'Luma', 'Tessera']
    for (const name of platforms) {
      const key = name.toLowerCase()
      const reads = counts[key + 'Read']
      if (reads)
        lines.push(
          `${name} · ${reads} checked · ${counts[key + 'Found']} found · ${counts[key + 'Errors']} errors`,
        )
    }
    lines.push(
      `${run.dryRun ? 'Proposed' : 'Results'} · ${counts.live} new live listings · ${counts.drafts} drafts · ${counts.updated} moved · ${counts.retired} retired · ${counts.confirmed} confirmed · ${counts.skipped} skipped`,
    )
  } else {
    lines.push(
      `${counts.sources} channels · ${counts.posts} posts · ${counts.extractions} extraction attempts`,
    )
    lines.push(
      `Changes identified · ${counts.created} additions · ${counts.updated} updates · ${counts.retired} removals`,
    )
    if (counts.errors) lines.push('Channels with errors · ' + counts.errors)
    if (counts.postErrors)
      lines.push('Posts with extraction or processing errors · ' + counts.postErrors)
    if (counts.unreadable)
      lines.push('Channels without readable public posts · ' + counts.unreadable)
    if (counts.deferred) lines.push('Channels deferred at the reading limit · ' + counts.deferred)
  }
  return lines
}

export function CurationImports({
  runs,
  onReview,
  unavailable,
}: {
  runs: CurationRun[]
  onReview: () => void
  unavailable: boolean
}) {
  const [selected, setSelected] = useState<string | null>(null)
  const now = new Date()
  const groups = sources.map((src) => sourceDays(runs, src, now))
  const all = groups.flat()
  const issues = alerts(groups)
  const active =
    all.find((d) => d.source + d.date === selected) ??
    issues[0]?.day ??
    all
      .filter((d) => d.records.length)
      .sort((a, b) => b.records[0].startedAt.localeCompare(a.records[0].startedAt))[0]
  return (
    <section aria-label="Import history" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[27px] font-semibold leading-tight tracking-[-.05em] sm:text-[33px]">
            Import history
          </h2>
          <p className="mt-1 text-[13px] text-[#60635D]">
            {all[0].label} – {groups[0][5].label} · Singapore time
          </p>
        </div>
        <button
          type="button"
          onClick={onReview}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-black/10 bg-white px-4 text-[13px] font-semibold hover:bg-[#F5F6F1]"
        >
          <Inbox size={16} aria-hidden /> Review queue
        </button>
      </div>
      <div className="divide-y divide-[#E3E5DD] rounded-[19px] border border-[#E3E5DD] bg-white px-4 sm:px-5">
        {unavailable ? (
          <p role="alert" className="py-6 text-sm text-[#A73F2D]">
            Import history is unavailable. Refresh to try again. The review queue is still
            available.
          </p>
        ) : (
          <>
            {groups.map((days) => {
              const source = days[0].source
              const { name, time } = schedule[source]
              const liveDays = days.filter((d) => d.records.length && !d.dryRun)
              const passed = liveDays.filter((d) => d.status === 'SUCCESS').length
              const missing = days.filter((d) => d.status === 'MISSING').length
              return (
                <div
                  key={source}
                  className="grid grid-cols-[1fr_auto] items-center gap-3 py-4 md:grid-cols-[1fr_1.45fr_0.8fr] md:gap-5"
                >
                  <div>
                    <h3 className="text-[15px] font-semibold tracking-tight">{name}</h3>
                    <p className="mt-1 text-xs text-[#60635D]">Daily at {time}</p>
                  </div>
                  <div className="col-span-full row-start-2 grid grid-cols-6 gap-1.5 md:col-auto md:row-auto">
                    {days.map((day) => {
                      const { Icon, color, label } = statusInfo[day.status]
                      const text = (day.dryRun && day.status !== 'DRY' ? 'Dry run · ' : '') + label
                      return (
                        <button
                          key={day.date}
                          type="button"
                          className="flex min-h-14 min-w-0 flex-col items-center gap-1.5 rounded-md text-center text-[11px] leading-tight text-[#60635D] hover:bg-[#FAFAF8]"
                          aria-label={name + ', ' + day.label + ', ' + text}
                          aria-pressed={active === day}
                          onClick={() => setSelected(source + day.date)}
                        >
                          <span
                            className={
                              'grid h-[34px] w-full place-items-center rounded-lg ' +
                              color +
                              (active === day ? ' ring-1 ring-inset ring-current' : '')
                            }
                          >
                            <Icon size={16} aria-hidden />
                          </span>
                          <span>{day.label}</span>
                        </button>
                      )
                    })}
                  </div>
                  <div className="text-right text-xs font-semibold sm:text-[13px]">
                    {liveDays.length ? (
                      <span
                        className={passed === liveDays.length ? 'text-[#17623E]' : 'text-[#914911]'}
                      >
                        {passed} of {liveDays.length} passed
                      </span>
                    ) : (
                      <span className="text-[#60635D]">
                        {days.some((d) => d.dryRun) ? 'Dry runs only' : 'No recent runs'}
                      </span>
                    )}
                    {missing > 0 && <p className="text-[#914911]">{missing} missing</p>}
                  </div>
                </div>
              )
            })}
            <div className="space-y-3 py-4" aria-live="polite">
              {!active ? (
                <p className="text-sm text-[#60635D]">
                  No runs recorded yet. History starts with the next import.
                </p>
              ) : (
                <>
                  <h3 className="text-[15px] font-semibold tracking-tight">
                    {schedule[active.source].name} · {active.label}
                  </h3>
                  {!active.records.length && (
                    <p className="text-sm text-[#60635D]">
                      {active.status === 'MISSING'
                        ? 'The scheduled time passed without a recorded start. Check the scheduler and history connection.'
                        : statusInfo[active.status].label}
                    </p>
                  )}
                  {active.records.map((run) => (
                    <div key={run.id} className="space-y-1 text-[13px] text-[#55584F]">
                      <p className="flex flex-wrap items-center gap-2 font-medium text-[#171914]">
                        <span
                          className={
                            'rounded-full px-2.5 py-1 text-xs ' +
                            statusInfo[runState(run, now)].color
                          }
                        >
                          {statusInfo[runState(run, now)].label}
                        </span>
                        {timeFmt.format(new Date(run.startedAt))}
                        {run.finishedAt &&
                          ' · ' +
                            Math.max(
                              0,
                              Math.round(
                                (Date.parse(run.finishedAt) - Date.parse(run.startedAt)) / 1000,
                              ),
                            ) +
                            's'}
                        {run.dryRun && ' · Dry run, no listings changed'}
                      </p>
                      {reportLines(run, now).map((line) => (
                        <p key={line}>{line}</p>
                      ))}
                    </div>
                  ))}
                </>
              )}
            </div>
          </>
        )}
      </div>
      {!unavailable && (
        <p className="text-xs leading-relaxed text-[#60635D]">
          Each day shows its latest live run. Select a date for all attempts. Dry runs are excluded
          from the pass count.
        </p>
      )}
    </section>
  )
}
