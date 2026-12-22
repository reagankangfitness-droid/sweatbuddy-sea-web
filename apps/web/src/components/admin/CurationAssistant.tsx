'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  RefreshCw,
  RotateCcw,
} from 'lucide-react'
import { toast } from 'sonner'
import type { DirectoryCommunity } from '@/lib/directory'
import type {
  CurationData,
  CurationEdit,
  CurationSession,
  ReviewAction,
  ReviewDecision,
} from '@/lib/curation-types'
import { hostRuleKey } from '@/lib/ingest/curation-bar'
import { CurationEditor } from './CurationEditor'
import { CurationImports, importAlert } from './CurationImports'
import { Cover, CurationReview, pill, sourceLabel, when } from './CurationReview'

const tabs = ['Sessions', 'Imports', 'Decisions'] as const
type Tab = (typeof tabs)[number]
type HostAction = 'trust-host' | 'block-host'
const pageSize = 6
const dateFmt = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Singapore',
})
const endpoint = '/api/admin/curation'
const panel = 'min-w-0 overflow-hidden rounded-[20px] border border-[#e1e3da] bg-white'
const messages: Record<ReviewAction | HostAction, string> = {
  approve: 'Approved and published',
  reject: 'Review dismissed',
  save: 'Draft saved privately',
  hold: 'On hold in Decisions',
  reopen: 'Reopened for review',
  'trust-host': 'Organiser trusted for future imports',
  'block-host': 'Organiser blocked for future imports',
}

function confirmAction(action: ReviewAction | HostAction, row: CurationSession) {
  switch (action) {
    case 'approve':
      return window.confirm(
        row.kind === 'CANCELLATION'
          ? `Cancel this session on ${row.eventDate} only?`
          : `Publish “${row.title}” (${when(row)})${row.targetId ? ' in place of the current listing' : ''}? Other drafts and organiser settings stay unchanged.`,
      )
    case 'reject':
      return window.confirm(
        row.status === 'LIVE'
          ? 'Dismiss this check? The listing will stay live.'
          : 'Reject this draft? You can reopen it from Decisions.',
      )
    case 'reopen':
      if (row.status !== 'LIVE') return true
      return window.confirm(
        row.kind === 'CANCELLATION'
          ? 'Undo the cancellation and restore this date?'
          : row.targetId
            ? 'Undo this public update and restore the previous listing?'
            : 'Remove this listing from the public schedule and return it to drafts?',
      )
    case 'trust-host':
      return window.confirm(
        `Trust ${row.hostName}? Eligible future imports can go live without review. Existing drafts stay in the queue.`,
      )
    case 'block-host':
      return window.confirm(
        `Block future imports from ${row.hostName}? Existing sessions and drafts stay unchanged.`,
      )
    default:
      return true
  }
}

async function read(response: Response) {
  const result = await response.json().catch(() => null)
  if (!response.ok || !result)
    throw new Error(result?.error || 'Could not load the queue. Refresh to try again.')
  return result
}

export function CurationAssistant({ communities }: { communities: DirectoryCommunity[] }) {
  const [data, setData] = useState<CurationData | null>(null)
  const [tab, setTab] = useState<Tab>('Sessions')
  const [selected, setSelected] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [page, setPage] = useState(0)
  const [decisionLimit, setDecisionLimit] = useState(12)
  const clubs = useMemo(() => new Map(communities.map((c) => [c.slug, c])), [communities])

  const load = useCallback(async (signal?: AbortSignal, focusId?: string) => {
    setError('')
    setBusy(true)
    try {
      const next: CurationData = await read(await fetch(endpoint, { cache: 'no-store', signal }))
      if (signal?.aborted) return
      setData(next)
      const index = next.queue.findIndex((e) => e.row.id === focusId)
      setPage(index < 0 ? 0 : Math.floor(index / pageSize))
      setSelected(index < 0 ? null : next.queue[index].row.id)
    } catch (e) {
      if (signal?.aborted) return
      setData(null)
      setError(e instanceof Error ? e.message : 'Could not refresh the queue.')
    } finally {
      if (!signal?.aborted) setBusy(false)
    }
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  const queue = data?.queue ?? []
  const chunk = queue.slice(page * pageSize, (page + 1) * pageSize)
  const entry = chunk.find((e) => e.row.id === selected) ?? chunk[0]
  const ready = queue.filter((e) => e.ready).length
  const alert = data && importAlert(data.runs, data.importsUnavailable)
  const rule = (row: CurationSession) =>
    row.communitySlug === 'unlisted' && row.hostName
      ? data?.hostRules.find((r) => r.hostKey === hostRuleKey(row.hostName!))?.verdict
      : undefined

  async function change(
    action: ReviewAction | HostAction,
    decision?: ReviewDecision,
    changes?: CurationEdit,
  ) {
    const row = decision?.row ?? entry?.row
    if (!row || busy || !confirmAction(action, row)) return
    setBusy(true)
    setError('')
    const host = action === 'trust-host' || action === 'block-host'
    try {
      const result = await read(
        await fetch(host ? '/api/admin/sessions' : endpoint, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: row.id,
            version: row.updatedAt,
            action,
            targetVersion: decision ? decision.targetVersion : (entry.target?.updatedAt ?? null),
            changes,
          }),
        }),
      )
      toast.success(messages[action])
      setEditing(false)
      if (!host) setTab('Sessions')
      await load(undefined, action === 'save' || action === 'reopen' ? result.id : undefined)
      window.scrollTo({ top: 0 })
    } catch (e) {
      const message =
        e instanceof Error ? e.message : 'Unable to save. Refresh the queue to check the result.'
      setError(message)
      toast.error(message)
    } finally {
      setBusy(false)
    }
  }

  function switchTab(next: Tab) {
    setError('')
    setSelected(null)
    setTab(next)
  }

  return (
    <section className="mt-5 space-y-4 text-[#171914] sm:mt-6" aria-busy={busy}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[29px] font-semibold leading-tight tracking-[-.055em] sm:text-[34px]">
            Curation assistant
          </h1>
          {data && (
            <p className="mt-1 text-[13px] text-[#60635d]">
              {dateFmt.format(new Date(data.today))} · Singapore
            </p>
          )}
        </div>
        {tab === 'Sessions' && alert && !editing && (
          <button
            disabled={busy}
            className={`${selected ? 'hidden md:flex' : 'flex'} order-last min-h-10 max-w-full lg:order-none lg:ml-auto lg:mr-5 lg:max-w-[34%] items-center gap-2 rounded-2xl border border-[#f4cabe] bg-[#fceee7] px-3.5 py-1 text-left text-xs font-medium text-[#a73f2d] hover:underline`}
            onClick={() => switchTab('Imports')}
          >
            <CircleAlert size={15} className="shrink-0" />
            {alert}
            <ChevronRight className="shrink-0" size={15} />
          </button>
        )}
        <div className="flex max-w-full items-center gap-3 min-[380px]:gap-5">
          {tabs.map((label) => (
            <button
              key={label}
              aria-pressed={tab === label}
              disabled={busy || editing}
              onClick={() => switchTab(label)}
              className={`flex min-h-10 items-center gap-1.5 border-b-2 text-[13px] font-semibold ${tab === label ? 'border-black' : 'border-transparent text-neutral-600 hover:text-black'}`}
            >
              {label}
              {label === 'Imports' && alert && (
                <span className="size-1.5 rounded-full bg-orange-500" />
              )}
            </button>
          ))}
          <button
            aria-label="Refresh queue"
            title="Refresh queue"
            className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-black/5"
            disabled={busy || editing}
            onClick={() => load(undefined, selected ?? undefined)}
          >
            <RefreshCw size={15} className={busy ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 px-4 py-2 text-[13px] text-red-900"
        >
          {error}
          <button
            className="min-h-9 font-semibold underline"
            disabled={busy}
            onClick={() => {
              if (!editing || window.confirm('Discard unsaved edits and reload the queue?')) {
                setEditing(false)
                void load()
              }
            }}
          >
            Refresh queue
          </button>
        </div>
      )}
      {!data && !error && (
        <p role="status" className={panel + ' p-8 text-center text-sm'}>
          Checking sessions and import history…
        </p>
      )}
      {data && tab === 'Imports' && (
        <CurationImports
          runs={data.runs}
          onReview={() => switchTab('Sessions')}
          unavailable={data.importsUnavailable}
        />
      )}

      {data && tab === 'Sessions' && (
        <>
          {!entry ? (
            <div className={panel + ' px-5 py-12 text-center'}>
              <CheckCircle2 size={28} className="mx-auto text-[#17623e]" />
              <h2 className="mt-3 text-xl font-semibold tracking-tight">No sessions waiting</h2>
              <p className="mt-1 text-sm text-neutral-600">
                New drafts and schedule checks will appear here.
              </p>
              <button className={pill + ' mt-4'} onClick={() => switchTab('Imports')}>
                View imports
              </button>
            </div>
          ) : (
            <div className="grid items-start gap-4 md:grid-cols-[minmax(290px,34%)_minmax(0,1fr)] lg:gap-5">
              <aside className={panel + ` p-2 ${selected ? 'hidden md:block' : ''}`}>
                <div className="px-2.5 py-2.5">
                  <h2 className="flex items-center gap-2 text-lg font-semibold leading-tight tracking-[-.04em]">
                    Review queue{' '}
                    <span className="rounded-full bg-[#f5f6f1] px-2 py-1 text-xs">
                      {queue.length}
                    </span>
                  </h2>
                  <p className="mt-1 text-xs text-[#60635d]">
                    {ready} ready · {queue.length - ready} to verify
                  </p>
                </div>
                <div className="mt-1 space-y-1">
                  {chunk.map((item) => {
                    const row = item.row
                    return (
                      <button
                        key={row.id}
                        disabled={busy || editing}
                        onClick={() => {
                          setSelected(row.id)
                          setError('')
                          window.scrollTo({ top: 0 })
                        }}
                        aria-pressed={item === entry}
                        className={`flex min-h-[84px] w-full items-center gap-3 rounded-[14px] border px-2.5 py-2 text-left ${item === entry ? 'border-transparent md:border-[#e2d568] md:bg-[#fcf9cf]' : 'border-transparent hover:bg-[#f5f6f1]'}`}
                      >
                        <span className="relative size-[54px] shrink-0 overflow-hidden rounded-[12px]">
                          <Cover row={row} club={clubs.get(row.communitySlug)} thumb />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 text-sm font-semibold leading-tight tracking-[-.025em] [overflow-wrap:anywhere]">
                            {row.title}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-[#60635d]">
                            {when(row)} · {sourceLabel(row)}
                          </span>
                          {item.ready ? (
                            <span className="mt-1 flex items-center gap-1.5 text-[11.5px] font-medium text-[#17623e]">
                              <CheckCircle2 size={13} />
                              Ready to approve
                            </span>
                          ) : (
                            <span className="mt-1 flex items-center gap-1.5 text-[11.5px] font-medium text-[#91490f]">
                              <CircleAlert size={13} className="shrink-0" />
                              {item.flags[0]?.label ?? 'Check listing'}
                            </span>
                          )}
                        </span>
                        <ChevronRight size={15} className="shrink-0" />
                      </button>
                    )
                  })}
                </div>
                {queue.length > pageSize && (
                  <div className="mt-2 flex items-center justify-between border-t border-black/10 px-2 pt-1 text-xs">
                    <button
                      aria-label="Previous page"
                      disabled={editing || busy || !page}
                      className="p-3 disabled:opacity-30"
                      onClick={() => {
                        setPage(page - 1)
                        setSelected(null)
                      }}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    {page + 1} of {Math.ceil(queue.length / pageSize)}
                    <button
                      aria-label="Next page"
                      disabled={editing || busy || (page + 1) * pageSize >= queue.length}
                      className="p-3 disabled:opacity-30"
                      onClick={() => {
                        setPage(page + 1)
                        setSelected(null)
                      }}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                )}
              </aside>
              <article
                className={panel + (!selected ? ' hidden md:block' : '')}
                key={entry.row.id + entry.row.updatedAt}
              >
                {editing ? (
                  <CurationEditor
                    row={entry.row}
                    flags={entry.flags}
                    busy={busy}
                    onSave={(changes) => change('save', undefined, changes)}
                    onCancel={() => {
                      setEditing(false)
                      setError('')
                    }}
                  />
                ) : (
                  <>
                    <button
                      disabled={busy}
                      className="flex min-h-11 items-center gap-2 px-4 text-xs font-medium md:hidden"
                      onClick={() => setSelected(null)}
                    >
                      <ArrowLeft size={16} />
                      Review queue
                    </button>
                    <CurationReview
                      entry={entry}
                      club={clubs.get(entry.row.communitySlug)}
                      rule={rule(entry.row)}
                      busy={busy}
                      onEdit={() => {
                        setEditing(true)
                        window.scrollTo({ top: 0 })
                      }}
                      onDecide={(action) => change(action)}
                    />
                  </>
                )}
              </article>
            </div>
          )}
        </>
      )}
      {data && tab === 'Decisions' && (
        <div className={panel + ' divide-y divide-black/10'}>
          <div className="p-5">
            <h2 className="text-xl font-semibold tracking-tight">Decisions</h2>
            <p className="mt-1 text-[13px] text-neutral-600">
              Reopen a session to review it again. Manage existing organiser rules in Live schedule.
            </p>
          </div>
          {!data.decisions.length && (
            <p className="p-8 text-center text-sm text-neutral-600">
              Held, approved and rejected sessions will appear here.
            </p>
          )}
          {data.decisions.slice(0, decisionLimit).map((d) => {
            const row = d.row
            const hostRule = rule(row)
            const trust = d.action === 'approved'
            return (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5"
              >
                <div className="min-w-0 flex-1 basis-64 text-[13px] [overflow-wrap:anywhere]">
                  <p className="mb-1 text-xs font-semibold text-neutral-600">
                    <span className={trust ? 'text-[#17623e]' : 'text-[#91490f]'}>
                      {trust ? 'Approved' : d.action === 'held' ? 'On hold' : 'Rejected'}
                    </span>{' '}
                    · {dateFmt.format(new Date(d.reviewedAt))}
                  </p>
                  <h3 className="text-base font-semibold tracking-tight">{row.title}</h3>
                  <p>
                    {clubs.get(row.communitySlug)?.name || row.hostName || row.communitySlug} ·{' '}
                    {when(row)}
                    {hostRule &&
                      (hostRule === 'TRUSTED' ? ' · Trusted organiser' : ' · Blocked organiser')}
                  </p>
                  {row.verificationNote && (
                    <p className="mt-1 text-neutral-600">Private note · {row.verificationNote}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {d.canReopen ? (
                    <button className={pill} disabled={busy} onClick={() => change('reopen', d)}>
                      <RotateCcw size={14} />
                      Reopen
                    </button>
                  ) : (
                    <span className="text-xs text-neutral-600">Listing has since changed</span>
                  )}
                  {d.canReopen &&
                    d.action !== 'held' &&
                    row.communitySlug === 'unlisted' &&
                    row.hostName &&
                    !hostRule && (
                      <button
                        disabled={busy}
                        className={pill}
                        onClick={() => change(trust ? 'trust-host' : 'block-host', d)}
                      >
                        {trust ? 'Trust organiser' : 'Block organiser'}
                      </button>
                    )}
                </div>
              </div>
            )
          })}
          {data.decisions.length > decisionLimit && (
            <div className="p-3 text-center">
              <button className={pill} onClick={() => setDecisionLimit(decisionLimit + 12)}>
                Show more
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
