'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import { formatSgd } from '@/lib/hosted-events'

export interface RosterRsvpItem {
  id: string
  ticketCode: string
  name: string
  email: string
  phone: string | null
  status: string
  amountCents: number
  paidAt: string | null
  waiverAcceptedAt: string
  checkedInAt: string | null
  createdAt: string
}

interface EventRosterClientProps {
  eventId: string
  slug: string
  title: string
  capacity: number | null
  priceCents: number
  publicPath: string
  initialRsvps: RosterRsvpItem[]
  justCreated?: boolean
}

type StatusFilter = 'all' | 'confirmed' | 'checked_in' | 'pending'

export function EventRosterClient({
  eventId,
  slug,
  capacity,
  priceCents,
  publicPath,
  initialRsvps,
  justCreated = false,
}: EventRosterClientProps) {
  const router = useRouter()
  const [rsvps, setRsvps] = useState<RosterRsvpItem[]>(initialRsvps)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [copied, setCopied] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const stats = useMemo(() => {
    const confirmed = rsvps.filter((r) => r.status === 'CONFIRMED')
    const checkedIn = confirmed.filter((r) => r.checkedInAt !== null)
    const pending = rsvps.filter((r) => r.status === 'PENDING_PAYMENT')
    const collectedCents = confirmed.reduce((sum, r) => sum + r.amountCents, 0)
    const spotsLeft =
      capacity === null ? null : Math.max(0, capacity - (confirmed.length + pending.length))

    return {
      confirmedCount: confirmed.length,
      checkedInCount: checkedIn.length,
      pendingCount: pending.length,
      collectedCents,
      spotsLeft,
    }
  }, [rsvps, capacity])

  const filteredRsvps = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rsvps.filter((rsvp) => {
      if (filter === 'confirmed' && rsvp.status !== 'CONFIRMED') return false
      if (filter === 'checked_in' && !(rsvp.status === 'CONFIRMED' && rsvp.checkedInAt)) {
        return false
      }
      if (filter === 'pending' && rsvp.status !== 'PENDING_PAYMENT') return false
      if (!q) return true
      return (
        rsvp.name.toLowerCase().includes(q) ||
        rsvp.email.toLowerCase().includes(q) ||
        (rsvp.phone ?? '').toLowerCase().includes(q) ||
        rsvp.ticketCode.toLowerCase().includes(q)
      )
    })
  }, [rsvps, query, filter])

  async function handleCopyLink() {
    const fullUrl =
      typeof window !== 'undefined' ? `${window.location.origin}${publicPath}` : publicPath
    try {
      await navigator.clipboard.writeText(fullUrl)
      setCopied(true)
      toast.success('Event link copied to clipboard')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Could not copy automatically—copy the link shown.')
    }
  }

  async function handleToggleCheckIn(rsvp: RosterRsvpItem) {
    if (busyId === rsvp.id) return
    const nextCheckedIn = !rsvp.checkedInAt
    const optimisticTimestamp = nextCheckedIn ? new Date().toISOString() : null

    setBusyId(rsvp.id)
    setRsvps((prev) =>
      prev.map((item) =>
        item.id === rsvp.id ? { ...item, checkedInAt: optimisticTimestamp } : item,
      ),
    )

    try {
      const response = await fetch(`/api/host/events/${eventId}/rsvps/${rsvp.id}/checkin`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ checkedIn: nextCheckedIn }),
      })
      const data = (await response.json()) as {
        ok?: boolean
        checkedInAt?: string | null
        error?: string
      }

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update check-in status.')
      }

      setRsvps((prev) =>
        prev.map((item) =>
          item.id === rsvp.id ? { ...item, checkedInAt: data.checkedInAt ?? null } : item,
        ),
      )
      toast.success(
        nextCheckedIn ? `Checked in ${rsvp.name}` : `Removed check-in for ${rsvp.name}`,
      )
    } catch (err) {
      // Revert optimistic update
      setRsvps((prev) =>
        prev.map((item) =>
          item.id === rsvp.id ? { ...item, checkedInAt: rsvp.checkedInAt } : item,
        ),
      )
      toast.error(err instanceof Error ? err.message : 'Could not update check-in.')
    } finally {
      setBusyId(null)
    }
  }

  function handleRefresh() {
    setRefreshing(true)
    router.refresh()
    setTimeout(() => setRefreshing(false), 600)
  }

  return (
    <div className="space-y-6">
      {justCreated && (
        <div className="rounded-2xl border border-[#0A0A0A] bg-[#0A0A0A] px-5 py-4 text-white">
          <p className="font-mono text-[11px] uppercase tracking-wider text-white/70">
            Event live
          </p>
          <p className="mt-1 text-sm font-medium">
            Your standalone RSVP link is ready. Share it in WhatsApp, Telegram, or Instagram bio.
          </p>
        </div>
      )}

      {/* Shareable event link bar */}
      <div className="rounded-2xl border border-black/10 bg-[#F6F6F5] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
              Standalone RSVP link
            </p>
            <p className="mt-1 truncate font-mono text-sm font-medium text-[#0A0A0A]">
              {publicPath}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#262626]"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy link'}
            </button>
            <Link
              href={publicPath}
              target="_blank"
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-black/15 bg-white px-4 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
            >
              Open page
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Summary stat grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-black/10 bg-white p-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
            Confirmed
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[#0A0A0A]">
            {stats.confirmedCount}
            {capacity !== null && (
              <span className="text-sm font-normal text-[#737373]"> / {capacity}</span>
            )}
          </p>
        </div>

        <div className="rounded-2xl border border-black/10 bg-white p-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
            Checked in
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[#0A0A0A]">
            {stats.checkedInCount}
          </p>
        </div>

        <div className="rounded-2xl border border-black/10 bg-white p-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
            Pending checkout
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[#0A0A0A]">
            {stats.pendingCount}
          </p>
        </div>

        <div className="rounded-2xl border border-black/10 bg-white p-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
            {priceCents > 0 ? 'Collected' : 'Spots left'}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[#0A0A0A]">
            {priceCents > 0
              ? stats.collectedCents > 0
                ? formatSgd(stats.collectedCents)
                : 'S$0'
              : stats.spotsLeft === null
                ? 'Open'
                : stats.spotsLeft}
          </p>
        </div>
      </div>

      {/* Controls: Search, Filters, Export CSV, Refresh */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737373]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email, phone, or SB- ticket code..."
            className="h-10 w-full rounded-full border border-black/15 bg-white pl-10 pr-4 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/host/events/${eventId}/export`}
            download={`${slug}-roster.csv`}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-black/15 bg-white px-4 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-black/15 bg-white px-4 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: 'all', label: `All (${rsvps.length})` },
            { key: 'confirmed', label: `Confirmed (${stats.confirmedCount})` },
            { key: 'checked_in', label: `Checked in (${stats.checkedInCount})` },
            { key: 'pending', label: `Pending (${stats.pendingCount})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`h-9 rounded-full px-3.5 text-xs font-medium transition-colors ${
              filter === tab.key
                ? 'bg-[#0A0A0A] text-white'
                : 'border border-black/10 bg-white text-[#525252] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Roster list */}
      {filteredRsvps.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/15 bg-[#F6F6F5]/60 px-6 py-12 text-center">
          <p className="text-sm font-medium text-[#0A0A0A]">
            {rsvps.length === 0 ? 'No RSVPs yet' : 'No attendees match your filter'}
          </p>
          <p className="mt-1 text-xs text-[#737373]">
            {rsvps.length === 0
              ? 'Share your event link above—attendees will appear here live as they sign up.'
              : 'Try clearing your search or switching tabs.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-black/10 overflow-hidden rounded-2xl border border-black/10 bg-white">
          {filteredRsvps.map((rsvp) => {
            const isCheckedIn = Boolean(rsvp.checkedInAt)
            const isConfirmed = rsvp.status === 'CONFIRMED'
            const isPending = rsvp.status === 'PENDING_PAYMENT'

            return (
              <div
                key={rsvp.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[#0A0A0A]">{rsvp.name}</p>
                    <span className="rounded-md bg-[#F6F6F5] px-2 py-0.5 font-mono text-[11px] font-medium text-[#404040]">
                      {rsvp.ticketCode}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                        isConfirmed
                          ? 'bg-[#0A0A0A] text-white'
                          : isPending
                            ? 'border border-black/20 bg-[#F6F6F5] text-[#404040]'
                            : 'border border-black/10 bg-white text-[#737373]'
                      }`}
                    >
                      {isConfirmed
                        ? rsvp.amountCents > 0
                          ? `Paid · ${formatSgd(rsvp.amountCents)}`
                          : 'Confirmed'
                        : isPending
                          ? 'Pending pay'
                          : rsvp.status.toLowerCase()}
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#525252]">
                    <span>{rsvp.email}</span>
                    {rsvp.phone && <span>· {rsvp.phone}</span>}
                    <span className="inline-flex items-center gap-1 text-[#737373]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Waiver signed
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={!isConfirmed || busyId === rsvp.id}
                    onClick={() => handleToggleCheckIn(rsvp)}
                    className={`inline-flex h-10 min-w-[128px] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      isCheckedIn
                        ? 'border border-[#0A0A0A] bg-[#0A0A0A] text-white hover:bg-[#262626]'
                        : 'border border-black/20 bg-white text-[#0A0A0A] hover:border-[#0A0A0A]'
                    }`}
                  >
                    {isCheckedIn && <Check className="h-3.5 w-3.5" />}
                    {isCheckedIn ? 'Checked in' : 'Check in'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
