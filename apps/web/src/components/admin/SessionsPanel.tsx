'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, Check, CheckCheck, Pencil, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import type { DirectoryCommunity } from '@/lib/directory'
import { formatSessionTime } from '@/lib/weekly-sessions'

interface SessionRow {
  id: string
  communitySlug: string
  kind: 'RECURRING' | 'ONE_OFF' | 'CANCELLATION'
  status: 'LIVE' | 'DRAFT'
  weekday: string | null
  eventDate: string | null
  startTime: string | null
  endTime: string | null
  title: string
  place: string
  note: string | null
  approxTime: boolean
  pausedUntil: string | null
  targetId: string | null
  sourceUrl: string | null
  reason: string | null
  createdBy: string
  confirmedAt: string | null
  hostName?: string | null
  category?: string | null
}

type FormState = Partial<SessionRow> & { id?: string }

interface HostRule {
  id: string
  hostName: string
  verdict: 'TRUSTED' | 'BLOCKED'
  feedKey: string | null
}

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const DAY_LABEL: Record<string, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' }
const input = 'w-full rounded-lg border border-black/15 bg-white px-3 py-2 text-sm focus:border-[#0A0A0A] focus:outline-none'

function when(s: Partial<SessionRow>) {
  const time = s.startTime ? formatSessionTime(s.startTime, s.endTime ?? undefined) : ''
  if (s.kind === 'RECURRING') return `Every ${DAY_LABEL[s.weekday ?? ''] ?? '?'} ${time}`
  return `${s.eventDate ?? '?'} ${time}`.trim()
}

export function SessionsPanel({ communities }: { communities: DirectoryCommunity[] }) {
  const [rows, setRows] = useState<SessionRow[]>([])
  const [hostRules, setHostRules] = useState<HostRule[]>([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState<FormState | null>(null)
  const nameOf = useMemo(() => new Map(communities.map((c) => [c.slug, c.name])), [communities])
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows])

  const load = useCallback(async () => {
    setLoading(true)
    const res = await fetch('/api/admin/sessions', { cache: 'no-store' })
    const json = await res.json().catch(() => ({}))
    if (res.ok) {
      setRows(json.sessions ?? [])
      setHostRules(json.hostRules ?? [])
    }
    else toast.error(json.error ?? 'Could not load sessions')
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function patch(body: Record<string, unknown>, success: string) {
    const res = await fetch('/api/admin/sessions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) return toast.error(json.error ?? 'Something went wrong')
    toast.success(success)
    setForm(null)
    void load()
  }

  async function save() {
    if (!form) return
    if (form.id) return patch({ action: 'update', id: form.id, data: form }, 'Session saved')
    const res = await fetch('/api/admin/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) return toast.error(json.error ?? 'Could not add session')
    toast.success('Session added')
    setForm(null)
    void load()
  }

  const drafts = rows.filter((r) => r.status === 'DRAFT')
  const live = rows.filter((r) => r.status === 'LIVE')
  const order = (r: SessionRow) => `${r.kind === 'RECURRING' ? DAYS.indexOf(r.weekday ?? '') : 9}|${r.eventDate ?? ''}|${r.startTime ?? ''}`
  const liveByClub = [...live]
    .sort((x, y) => order(x).localeCompare(order(y)))
    .reduce<Record<string, SessionRow[]>>((acc, r) => {
      ;(acc[r.communitySlug] ||= []).push(r)
      return acc
    }, {})

  return (
    <section className="mt-6 space-y-6">
      {/* Drafts awaiting approval */}
      <div className="rounded-2xl border border-black/10 bg-white p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold tracking-tight">Drafts to review ({drafts.length})</h2>
          <p className="text-xs text-[#737373]">From the nightly import and the weekly research agent. Unknown organisers get one draft each; nothing here goes live until you approve.</p>
        </div>
        <div className="mt-4 space-y-3">
          {drafts.map((d) => {
            const target = d.targetId ? byId.get(d.targetId) : undefined
            const label =
              d.kind === 'CANCELLATION' ? 'Cancel one date' : target ? 'Change' : d.kind === 'ONE_OFF' ? 'One-off event' : 'New weekly session'
            return (
              <div key={d.id} className="rounded-xl border border-black/10 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#737373]">{label}</p>
                    <p className="font-semibold">
                      {nameOf.get(d.communitySlug) ?? (d.hostName ? `${d.hostName} (not listed${d.category ? `, ${d.category}` : ''})` : d.communitySlug)}
                    </p>
                    {d.kind === 'CANCELLATION' ? (
                      <p className="text-sm text-[#404040]">
                        {target ? `${target.title}, ${when(target)}` : 'Session'} → cancelled on {d.eventDate}
                      </p>
                    ) : (
                      <>
                        {target && (
                          <p className="text-sm text-[#737373] line-through">
                            {when(target)} · {target.title} · {target.place}
                          </p>
                        )}
                        <p className="text-sm text-[#404040]">
                          {when(d)} · {d.title} · {d.place}
                          {d.note ? ` · ${d.note}` : ''}
                          {d.pausedUntil ? ` · paused until ${d.pausedUntil}` : ''}
                        </p>
                      </>
                    )}
                  </div>
                  {d.sourceUrl && (
                    <a href={d.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold underline">
                      Source <ArrowUpRight className="h-3 w-3" />
                    </a>
                  )}
                </div>
                {d.reason && <p className="mt-2 whitespace-pre-line text-xs text-[#525252]">{d.reason}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => patch({ action: 'approve', id: d.id }, 'Approved and live')} className="inline-flex items-center gap-1 rounded-full bg-[#0A0A0A] px-3.5 py-1.5 text-xs font-semibold text-white">
                    <Check className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button type="button" onClick={() => setForm({ ...d })} className="rounded-full border border-black/15 px-3.5 py-1.5 text-xs font-semibold">
                    Edit first
                  </button>
                  <button type="button" onClick={() => patch({ action: 'reject', id: d.id }, 'Rejected')} className="rounded-full border border-black/15 px-3.5 py-1.5 text-xs font-semibold text-[#525252]">
                    Reject
                  </button>
                  {d.communitySlug === 'unlisted' && d.hostName && d.kind === 'ONE_OFF' && (
                    <>
                      <span className="mx-1 hidden h-6 w-px self-center bg-black/10 sm:block" />
                      <button
                        type="button"
                        title="Approve this and publish this organiser's later sessions without review"
                        onClick={() => patch({ action: 'approve', id: d.id, trustHost: true }, `Approved. ${d.hostName} is now trusted`)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#0A0A0A] px-3.5 py-1.5 text-xs font-semibold"
                      >
                        <CheckCheck className="h-3.5 w-3.5" /> Approve + trust host
                      </button>
                      <button
                        type="button"
                        title="Reject this and never draft this organiser's sessions again"
                        onClick={() => patch({ action: 'reject', id: d.id, blockHost: true }, `Rejected. ${d.hostName} is now blocked`)}
                        className="rounded-full border border-black/15 px-3.5 py-1.5 text-xs font-semibold text-[#525252]"
                      >
                        Reject + block host
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          })}
          {!loading && drafts.length === 0 && <p className="py-6 text-center text-xs text-[#737373]">No drafts waiting.</p>}
        </div>
      </div>

      {/* Standing decisions about organisers that are not listed communities */}
      {hostRules.length > 0 && (
        <div className="rounded-2xl border border-black/10 bg-white p-6">
          <h2 className="text-base font-semibold tracking-tight">Host decisions ({hostRules.length})</h2>
          <p className="mt-1 text-xs text-[#737373]">
            Trusted hosts publish fitness-titled sessions without review. Blocked hosts never reach the drafts above. Remove a decision to review that host case by case again.
          </p>
          <ul className="mt-3 divide-y divide-black/5">
            {hostRules.map((rule) => (
              <li key={rule.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  <span className={`mr-2 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${rule.verdict === 'TRUSTED' ? 'bg-[#F4EB7A] text-[#0A0A0A]' : 'bg-[#F6F6F5] text-[#525252]'}`}>
                    {rule.verdict === 'TRUSTED' ? 'Trusted' : 'Blocked'}
                  </span>
                  {rule.hostName}
                  {rule.verdict === 'TRUSTED' && (
                    <span className="ml-2 text-xs text-[#737373]">{rule.feedKey ? 'checked nightly' : 'checked weekly'}</span>
                  )}
                </span>
                <button type="button" onClick={() => patch({ action: 'remove-host-rule', ruleId: rule.id }, 'Decision removed')} className="rounded-full border border-black/15 px-2.5 py-1 text-xs text-[#525252]">
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Live schedule */}
      <div className="rounded-2xl border border-black/10 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold tracking-tight">Live schedule ({live.length})</h2>
          <div className="flex gap-2">
            <button type="button" onClick={() => patch({ action: 'confirm-all' }, 'All weekly sessions marked confirmed today')} className="inline-flex items-center gap-1 rounded-full border border-black/15 px-3.5 py-1.5 text-xs font-semibold">
              <CheckCheck className="h-3.5 w-3.5" /> Mark all confirmed today
            </button>
            <button type="button" onClick={() => setForm({ kind: 'RECURRING', weekday: 'sat', communitySlug: communities[0]?.slug })} className="inline-flex items-center gap-1 rounded-full bg-[#0A0A0A] px-3.5 py-1.5 text-xs font-semibold text-white">
              <Plus className="h-3.5 w-3.5" /> Add session
            </button>
          </div>
        </div>
        <div className="mt-4 divide-y divide-black/5">
          {Object.entries(liveByClub).map(([slug, list]) => (
            <div key={slug} className="py-3">
              <p className="text-sm font-semibold">{nameOf.get(slug) ?? `${slug} (not a live listing)`}</p>
              <ul className="mt-1 space-y-1">
                {list.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#404040]">
                    <span>
                      {s.kind === 'CANCELLATION' ? `Cancelled ${s.eventDate}: ${byId.get(s.targetId ?? '')?.title ?? 'session'}` : `${when(s)} · ${s.title} · ${s.place}`}
                      {s.pausedUntil ? <span className="ml-2 rounded-full bg-[#F6F6F5] px-2 py-0.5 text-xs">paused until {s.pausedUntil}</span> : null}
                      {s.confirmedAt ? <span className="ml-2 font-mono text-[10px] text-[#737373]">✓ {s.confirmedAt.slice(0, 10)}</span> : null}
                    </span>
                    <span className="flex gap-1">
                      {s.kind !== 'CANCELLATION' && (
                        <button type="button" onClick={() => setForm({ ...s })} className="inline-flex items-center gap-1 rounded-full border border-black/15 px-2.5 py-1 text-xs">
                          <Pencil className="h-3 w-3" /> Edit
                        </button>
                      )}
                      <button type="button" onClick={() => patch({ action: 'archive', id: s.id }, 'Removed from schedule')} className="rounded-full border border-black/15 px-2.5 py-1 text-xs text-[#525252]">
                        Remove
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {!loading && live.length === 0 && (
            <p className="py-6 text-center text-xs text-[#737373]">No sessions in the database yet. The page is using the built-in seed list. Run scripts/seed-weekly-sessions.js.</p>
          )}
        </div>
      </div>

      {/* Edit / add form */}
      {form && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">{form.id ? 'Edit session' : 'Add session'}</h3>
              <button type="button" onClick={() => setForm(null)} aria-label="Close" className="rounded-full p-1 hover:bg-[#F6F6F5]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="sm:col-span-2 text-xs font-semibold">
                Club
                <select className={input} value={form.communitySlug ?? ''} onChange={(e) => setForm({ ...form, communitySlug: e.target.value })}>
                  {communities.map((c) => (
                    <option key={c.slug} value={c.slug}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold">
                Type
                <select className={input} value={form.kind ?? 'RECURRING'} onChange={(e) => setForm({ ...form, kind: e.target.value as SessionRow['kind'] })}>
                  <option value="RECURRING">Weekly</option>
                  <option value="ONE_OFF">One-off event</option>
                </select>
              </label>
              {form.kind === 'ONE_OFF' ? (
                <label className="text-xs font-semibold">
                  Date
                  <input type="date" className={input} value={form.eventDate ?? ''} onChange={(e) => setForm({ ...form, eventDate: e.target.value })} />
                </label>
              ) : (
                <label className="text-xs font-semibold">
                  Day
                  <select className={input} value={form.weekday ?? 'sat'} onChange={(e) => setForm({ ...form, weekday: e.target.value })}>
                    {DAYS.map((d) => (
                      <option key={d} value={d}>{DAY_LABEL[d]}</option>
                    ))}
                  </select>
                </label>
              )}
              <label className="text-xs font-semibold">
                Start
                <input type="time" className={input} value={form.startTime ?? ''} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
              </label>
              <label className="text-xs font-semibold">
                End (optional)
                <input type="time" className={input} value={form.endTime ?? ''} onChange={(e) => setForm({ ...form, endTime: e.target.value || null })} />
              </label>
              <label className="sm:col-span-2 text-xs font-semibold">
                What
                <input className={input} value={form.title ?? ''} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Sunday long run" />
              </label>
              <label className="sm:col-span-2 text-xs font-semibold">
                Where
                <input className={input} value={form.place ?? ''} onChange={(e) => setForm({ ...form, place: e.target.value })} />
              </label>
              <label className="sm:col-span-2 text-xs font-semibold">
                Note (optional)
                <input className={input} value={form.note ?? ''} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="e.g. RSVP on Meetup, S$10" />
              </label>
              {form.kind !== 'ONE_OFF' && (
                <label className="text-xs font-semibold">
                  Paused until (optional)
                  <input type="date" className={input} value={form.pausedUntil ?? ''} onChange={(e) => setForm({ ...form, pausedUntil: e.target.value || null })} />
                </label>
              )}
              <label className="flex items-center gap-2 self-end text-xs font-semibold">
                <input type="checkbox" checked={Boolean(form.approxTime)} onChange={(e) => setForm({ ...form, approxTime: e.target.checked })} />
                Time is approximate
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setForm(null)} className="rounded-full border border-black/15 px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="button" onClick={save} className="rounded-full bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-white">Save</button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
