'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowUpRight,
  Check,
  CloudRain,
  Copy,
  Download,
  MessageSquare,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  UserMinus,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  formatSgd,
  type AttendeeReliability,
  type PublicHostedEventBeacon,
} from '@/lib/hosted-events'
import { buildWhatsAppBlastMessage } from '@/lib/sg-spots'

export interface RosterRsvpItem {
  id: string
  ticketCode: string
  name: string
  email: string
  phone: string | null
  groupLabel: string | null
  goingSolo: boolean
  emergencyContactName: string | null
  emergencyContactPhone: string | null
  waiverSignedName: string | null
  status: string
  amountCents: number
  paidAt: string | null
  waiverAcceptedAt: string
  promotedAt: string | null
  cancelledAt: string | null
  expiresAt: string | null
  checkedInAt: string | null
  createdAt: string
  reliability: AttendeeReliability
}

interface EventRosterClientProps {
  eventId: string
  slug: string
  title: string
  startsAt: string
  endsAt: string | null
  locationName: string
  paceOrLevel: string | null
  sweatTags: string[]
  capacity: number | null
  priceCents: number
  groupLabels?: string[]
  publicPath: string
  initialRsvps: RosterRsvpItem[]
  initialBeacon: PublicHostedEventBeacon | null
  justCreated?: boolean
}

type StatusFilter = 'all' | 'confirmed' | 'checked_in' | 'waitlist' | 'pending'

export function EventRosterClient({
  eventId,
  slug,
  title,
  startsAt,
  endsAt,
  locationName,
  paceOrLevel,
  sweatTags,
  capacity,
  priceCents,
  groupLabels = [],
  publicPath,
  initialRsvps,
  initialBeacon,
  justCreated = false,
}: EventRosterClientProps) {
  const router = useRouter()
  const [rsvps, setRsvps] = useState<RosterRsvpItem[]>(initialRsvps)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [groupFilter, setGroupFilter] = useState<string>('all')
  const [copied, setCopied] = useState(false)
  const [copiedBlast, setCopiedBlast] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [beacon, setBeacon] = useState<PublicHostedEventBeacon | null>(initialBeacon)
  const [beaconNote, setBeaconNote] = useState(initialBeacon?.note ?? '')
  const [beaconBusy, setBeaconBusy] = useState<string | null>(null)

  // Keep client roster synchronized when router.refresh() pulls fresh server data
  useEffect(() => {
    setRsvps(initialRsvps)
  }, [initialRsvps])

  const waitlistPositions = useMemo(() => {
    const queue = rsvps
      .filter((r) => r.status === 'WAITLISTED')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    const map = new Map<string, number>()
    queue.forEach((item, idx) => map.set(item.id, idx + 1))
    return map
  }, [rsvps])

  const stats = useMemo(() => {
    const confirmed = rsvps.filter((r) => r.status === 'CONFIRMED')
    const checkedIn = confirmed.filter((r) => r.checkedInAt !== null)
    const pending = rsvps.filter((r) => r.status === 'PENDING_PAYMENT')
    const offered = rsvps.filter((r) => r.status === 'OFFERED')
    const waitlisted = rsvps.filter((r) => r.status === 'WAITLISTED')
    const collectedCents = confirmed.reduce((sum, r) => sum + r.amountCents, 0)
    const activeSpots = confirmed.length + pending.length + offered.length
    const spotsLeft = capacity === null ? null : Math.max(0, capacity - activeSpots)

    return {
      confirmedCount: confirmed.length,
      checkedInCount: checkedIn.length,
      pendingCount: pending.length,
      offeredCount: offered.length,
      waitlistCount: waitlisted.length,
      waitlistTabCount: waitlisted.length + offered.length,
      collectedCents,
      spotsLeft,
    }
  }, [rsvps, capacity])

  const availableGroups = useMemo(() => {
    const set = new Set<string>(groupLabels)
    for (const r of rsvps) {
      if (r.groupLabel) set.add(r.groupLabel)
    }
    return Array.from(set)
  }, [groupLabels, rsvps])

  const filteredRsvps = useMemo(() => {
    const q = query.trim().toLowerCase()
    const matches = rsvps.filter((rsvp) => {
      if (filter === 'confirmed' && rsvp.status !== 'CONFIRMED') return false
      if (filter === 'checked_in' && !(rsvp.status === 'CONFIRMED' && rsvp.checkedInAt)) {
        return false
      }
      if (filter === 'waitlist' && rsvp.status !== 'WAITLISTED' && rsvp.status !== 'OFFERED') {
        return false
      }
      if (filter === 'pending' && rsvp.status !== 'PENDING_PAYMENT') return false
      if (groupFilter !== 'all') {
        if ((rsvp.groupLabel ?? '').toLowerCase() !== groupFilter.toLowerCase()) return false
      }
      if (!q) return true
      return (
        rsvp.name.toLowerCase().includes(q) ||
        rsvp.email.toLowerCase().includes(q) ||
        (rsvp.phone ?? '').toLowerCase().includes(q) ||
        (rsvp.groupLabel ?? '').toLowerCase().includes(q) ||
        rsvp.ticketCode.toLowerCase().includes(q)
      )
    })

    // Inside Waitlist tab, sort offered first, then FIFO queue order (#1, #2, #3...)
    if (filter === 'waitlist') {
      return [...matches].sort((a, b) => {
        if (a.status === 'OFFERED' && b.status !== 'OFFERED') return -1
        if (b.status === 'OFFERED' && a.status !== 'OFFERED') return 1
        return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
      })
    }

    return matches
  }, [rsvps, query, filter, groupFilter])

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

  async function handleCopyWhatsAppBlast() {
    const fullUrl =
      typeof window !== 'undefined' ? `${window.location.origin}${publicPath}` : publicPath
    const statusText = beacon
      ? beacon.status === 'ON_DRY'
        ? beacon.note || 'Dry & On as planned!'
        : beacon.status === 'SHELTERED'
          ? beacon.note || 'Moving to sheltered backup spot.'
          : beacon.note || 'Delayed 15 mins due to weather.'
      : null
    const message = buildWhatsAppBlastMessage({
      title,
      startsAt,
      endsAt,
      locationName,
      priceCents,
      spotsLeft: stats.spotsLeft,
      capacity,
      paceOrLevel,
      sweatTags,
      publicUrl: fullUrl,
      statusNote: statusText,
    })

    try {
      await navigator.clipboard.writeText(message)
      setCopiedBlast(true)
      toast.success('WhatsApp / Telegram invite copied!')
      setTimeout(() => setCopiedBlast(false), 2200)
    } catch {
      toast.error('Could not copy automatically.')
    }
  }

  async function handleBroadcastBeacon(nextStatus: 'ON_DRY' | 'SHELTERED' | 'DELAYED') {
    if (beaconBusy) return
    setBeaconBusy(nextStatus)
    try {
      const response = await fetch(`/api/host/events/${eventId}/beacon`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          note: beaconNote.trim() || undefined,
        }),
      })
      const data = (await response.json()) as {
        ok?: boolean
        error?: string
        beacon?: PublicHostedEventBeacon
      }
      if (!response.ok || !data.beacon) {
        throw new Error(data.error || 'Could not update live status.')
      }
      setBeacon(data.beacon)
      toast.success('Live status updated on event page & Singapore map!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update live status.')
    } finally {
      setBeaconBusy(null)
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

  async function handleReleaseSpot(rsvp: RosterRsvpItem) {
    if (busyId === rsvp.id) return
    setBusyId(rsvp.id)
    try {
      const response = await fetch(`/api/host/events/${eventId}/rsvps/${rsvp.id}/cancel`, {
        method: 'POST',
      })
      const data = (await response.json()) as {
        ok?: boolean
        error?: string
        promoted?: Array<{ id: string; name: string; status: string }>
      }
      if (!response.ok) {
        throw new Error(data.error || 'Failed to release spot.')
      }

      const promoted = data.promoted ?? []
      if (promoted.length > 0) {
        const first = promoted[0]
        toast.success(
          first.status === 'CONFIRMED'
            ? `Released ${rsvp.name} — auto-confirmed ${first.name} from waitlist!`
            : `Released ${rsvp.name} — sent 15-min PayNow/Card offer to ${first.name}!`,
        )
      } else {
        toast.success(`Released spot for ${rsvp.name}`)
      }
      router.refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not release spot.')
    } finally {
      setBusyId(null)
    }
  }

  async function handlePromote(rsvp: RosterRsvpItem) {
    if (busyId === rsvp.id) return
    setBusyId(rsvp.id)
    try {
      const response = await fetch(`/api/host/events/${eventId}/rsvps/${rsvp.id}/promote`, {
        method: 'POST',
      })
      const data = (await response.json()) as {
        ok?: boolean
        status?: string
        error?: string
      }
      if (!response.ok) {
        throw new Error(data.error || 'Failed to promote attendee.')
      }

      toast.success(
        data.status === 'CONFIRMED'
          ? `Confirmed ${rsvp.name} from waitlist (QR ticket emailed)`
          : `Sent 15-min spot offer to ${rsvp.name}`,
      )
      router.refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not promote attendee.')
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
            <button
              type="button"
              onClick={handleCopyWhatsAppBlast}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-black/15 bg-white px-4 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
            >
              {copiedBlast ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <MessageSquare className="h-3.5 w-3.5" />
              )}
              {copiedBlast ? 'Blast copied!' : 'Copy WhatsApp / TG blast'}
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

      {/* Host Live Weather / Status Broadcast (syncs directly to /e/[slug] + Live SG Map pin) */}
      <div className="rounded-2xl border border-black/10 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
              <Radio className="h-3.5 w-3.5 text-emerald-600" />
              Live weather &amp; meetup broadcast
            </p>
            <p className="mt-1 text-xs text-[#525252]">
              Tap once to update your public <span className="font-mono">/e/{slug}</span> page and
              flip your Live Singapore Map pin in real time.
            </p>
          </div>
          {beacon && (
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                beacon.status === 'ON_DRY'
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'bg-amber-50 text-amber-900'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  beacon.status === 'ON_DRY' ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              Live: {beacon.status === 'ON_DRY' ? 'Dry & On' : beacon.status === 'SHELTERED' ? 'Sheltered' : 'Delayed 15m'}
            </span>
          )}
        </div>

        <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <input
            type="text"
            value={beaconNote}
            onChange={(e) => setBeaconNote(e.target.value)}
            maxLength={140}
            placeholder="Optional note (e.g. Meet under Marina Barrage covered gallery)"
            className="h-9 min-w-0 flex-1 rounded-xl border border-black/15 bg-[#F6F6F5]/40 px-3 text-xs text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'ON_DRY', label: 'Dry & On' },
                { key: 'SHELTERED', label: 'Sheltered' },
                { key: 'DELAYED', label: 'Delayed 15m' },
              ] as const
            ).map((opt) => {
              const active = beacon?.status === opt.key
              return (
                <button
                  key={opt.key}
                  type="button"
                  disabled={beaconBusy !== null}
                  onClick={() => handleBroadcastBeacon(opt.key)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                    active
                      ? opt.key === 'ON_DRY'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-500 text-white'
                      : 'border border-black/15 bg-white text-[#0A0A0A] hover:border-[#0A0A0A]'
                  }`}
                >
                  {opt.key !== 'ON_DRY' && <CloudRain className="h-3.5 w-3.5" />}
                  {beaconBusy === opt.key ? 'Sending…' : opt.label}
                </button>
              )
            })}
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
            Auto-waitlist
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[#0A0A0A]">
            {stats.waitlistCount}
            {stats.offeredCount > 0 && (
              <span className="ml-1.5 font-mono text-xs font-normal text-[#525252]">
                +{stats.offeredCount} offered
              </span>
            )}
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

      {/* Controls: Search, Export CSV, Refresh */}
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
            { key: 'waitlist', label: `Waitlist (${stats.waitlistTabCount})` },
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

      {/* Group / Pace Bucket Filter Pills (when session uses grouped slots) */}
      {availableGroups.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
            Group:
          </span>
          <button
            type="button"
            onClick={() => setGroupFilter('all')}
            className={`h-8 rounded-full px-3 text-xs font-semibold transition-colors ${
              groupFilter === 'all'
                ? 'bg-[#0A0A0A] text-white'
                : 'border border-black/10 bg-[#F6F6F5] text-[#404040] hover:border-[#0A0A0A]'
            }`}
          >
            All groups
          </button>
          {availableGroups.map((label) => {
            const count = rsvps.filter(
              (r) =>
                r.status === 'CONFIRMED' &&
                (r.groupLabel ?? '').toLowerCase() === label.toLowerCase(),
            ).length
            const active = groupFilter.toLowerCase() === label.toLowerCase()
            return (
              <button
                key={label}
                type="button"
                onClick={() => setGroupFilter(active ? 'all' : label)}
                className={`h-8 rounded-full px-3 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#0A0A0A] text-white'
                    : 'border border-black/10 bg-white text-[#404040] hover:border-[#0A0A0A]'
                }`}
              >
                {label} ({count})
              </button>
            )
          })}
        </div>
      )}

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
            const isWaitlisted = rsvp.status === 'WAITLISTED'
            const isOffered = rsvp.status === 'OFFERED'
            const isPending = rsvp.status === 'PENDING_PAYMENT'
            const queuePos = waitlistPositions.get(rsvp.id)

            return (
              <div
                key={rsvp.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {isWaitlisted && queuePos && (
                      <span className="rounded-full bg-[#0A0A0A] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                        #{queuePos}
                      </span>
                    )}
                    <p className="text-sm font-semibold text-[#0A0A0A]">{rsvp.name}</p>
                    <span className="rounded-md bg-[#F6F6F5] px-2 py-0.5 font-mono text-[11px] font-medium text-[#404040]">
                      {rsvp.ticketCode}
                    </span>
                    {rsvp.groupLabel && (
                      <span className="rounded-full border border-black/15 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0A0A0A]">
                        {rsvp.groupLabel}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        rsvp.reliability.tier === 'regular'
                          ? 'bg-emerald-50 text-emerald-800'
                          : rsvp.reliability.tier === 'flake'
                            ? 'bg-amber-50 text-amber-900'
                            : rsvp.reliability.tier === 'returning'
                              ? 'bg-[#F6F6F5] text-[#404040]'
                              : 'border border-black/10 text-[#737373]'
                      }`}
                    >
                      {rsvp.reliability.badgeLabel}
                    </span>
                    {rsvp.goingSolo && (
                      <span className="rounded-full bg-[#F6F6F5] px-2 py-0.5 text-[10px] font-medium text-[#525252]">
                        Solo
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                        isConfirmed
                          ? 'bg-[#0A0A0A] text-white'
                          : isOffered
                            ? 'border border-[#0A0A0A] bg-[#F6F6F5] text-[#0A0A0A]'
                            : isWaitlisted || isPending
                              ? 'border border-black/20 bg-[#F6F6F5] text-[#404040]'
                              : 'border border-black/10 bg-white text-[#737373]'
                      }`}
                    >
                      {isConfirmed
                        ? rsvp.amountCents > 0
                          ? `Paid · ${formatSgd(rsvp.amountCents)}`
                          : rsvp.promotedAt
                            ? 'Confirmed · Waitlist'
                            : 'Confirmed'
                        : isOffered
                          ? 'Offered (15m hold)'
                          : isWaitlisted
                            ? 'Waitlist'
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
                      Waiver signed{rsvp.waiverSignedName ? ` (${rsvp.waiverSignedName})` : ''}
                    </span>
                    {rsvp.emergencyContactName && rsvp.emergencyContactPhone && (
                      <span className="text-[#525252]">
                        · ICE: <strong className="font-medium text-[#0A0A0A]">{rsvp.emergencyContactName}</strong> ({rsvp.emergencyContactPhone})
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {isConfirmed && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === rsvp.id}
                        onClick={() => handleToggleCheckIn(rsvp)}
                        className={`inline-flex h-10 min-w-[120px] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors disabled:opacity-40 ${
                          isCheckedIn
                            ? 'border border-[#0A0A0A] bg-[#0A0A0A] text-white hover:bg-[#262626]'
                            : 'border border-black/20 bg-white text-[#0A0A0A] hover:border-[#0A0A0A]'
                        }`}
                      >
                        {isCheckedIn && <Check className="h-3.5 w-3.5" />}
                        {isCheckedIn ? 'Checked in' : 'Check in'}
                      </button>

                      {!isCheckedIn && (
                        <button
                          type="button"
                          disabled={busyId === rsvp.id}
                          onClick={() => handleReleaseSpot(rsvp)}
                          title="Cancel spot and auto-promote next waitlisted attendee"
                          className="inline-flex h-10 items-center gap-1 rounded-full border border-black/15 bg-white px-3.5 text-xs font-medium text-[#525252] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A] disabled:opacity-40"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                          Release
                        </button>
                      )}
                    </>
                  )}

                  {isWaitlisted && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === rsvp.id}
                        onClick={() => handlePromote(rsvp)}
                        className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#262626] disabled:opacity-40"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {priceCents > 0 ? 'Send offer' : 'Promote'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === rsvp.id}
                        onClick={() => handleReleaseSpot(rsvp)}
                        className="inline-flex h-10 items-center rounded-full border border-black/15 bg-white px-3.5 text-xs font-medium text-[#525252] hover:border-[#0A0A0A] hover:text-[#0A0A0A] disabled:opacity-40"
                      >
                        Remove
                      </button>
                    </>
                  )}

                  {isOffered && (
                    <button
                      type="button"
                      disabled={busyId === rsvp.id}
                      onClick={() => handleReleaseSpot(rsvp)}
                      className="inline-flex h-10 items-center gap-1 rounded-full border border-black/15 bg-white px-3.5 text-xs font-medium text-[#525252] hover:border-[#0A0A0A] hover:text-[#0A0A0A] disabled:opacity-40"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                      Pass to next
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
