'use client'

import { useEffect, useMemo, useState, useTransition, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowUpRight,
  Check,
  CloudRain,
  Copy,
  Download,
  Share2,
  KeyRound,
  MessageSquare,
  RefreshCw,
  ScanLine,
  Search,
  Send,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  formatSgd,
  type AttendeeReliability,
  type PublicHostedEventBeacon,
} from '@/lib/hosted-events'
import { buildWhatsAppBlastMessage } from '@/lib/sg-spots'
import { bookingCounts } from '@/lib/host-session-summary'
import { ArrivalMode } from './ArrivalMode'
import { HostGuestList } from './HostGuestList'

export interface HostBlastItem {
  id: string
  subject: string
  body: string
  audience: string
  recipientCount: number
  sentAt: string
}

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
  waiverText?: string
  requireEmergencyContact?: boolean
  initialDoorToken?: string | null
  initialBlasts?: HostBlastItem[]
  initialRsvps: RosterRsvpItem[]
  initialBlockedEmails?: string[]
  initialBeacon: PublicHostedEventBeacon | null
  initialCheckIn?: boolean
  isCancelled?: boolean
  asOf: string
  canInvite: boolean
}

type WorkspaceTab = 'guests' | 'broadcast' | 'share'
type StatusFilter =
  | 'all'
  | 'confirmed'
  | 'checked_in'
  | 'waitlist'
  | 'pending'
  | 'remaining'
  | 'cancelled'
  | 'offered'
  | 'expired'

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
  waiverText = '',
  requireEmergencyContact = false,
  initialDoorToken = null,
  initialBlasts = [],
  initialRsvps,
  initialBlockedEmails = [],
  initialBeacon,
  initialCheckIn = false,
  isCancelled = false,
  asOf,
  canInvite,
}: EventRosterClientProps) {
  const router = useRouter()
  const [blockedEmails, setBlockedEmails] = useState<Set<string>>(
    () => new Set(initialBlockedEmails.map((e) => e.toLowerCase())),
  )
  const [blockBusyEmail, setBlockBusyEmail] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('guests')
  const [doorMode, setDoorMode] = useState(initialCheckIn && !isCancelled)
  const arrivalButton = useRef<HTMLButtonElement>(null)
  // Pacer / Co-host door link state
  const [doorToken, setDoorToken] = useState<string | null>(initialDoorToken)
  const [doorLinkBusy, setDoorLinkBusy] = useState(false)
  const [copiedDoorLink, setCopiedDoorLink] = useState(false)

  // Email blast state
  const [blasts, setBlasts] = useState<HostBlastItem[]>(initialBlasts)
  const [blastAudience, setBlastAudience] = useState<'confirmed' | 'waitlist' | 'all'>('confirmed')
  const [blastSubject, setBlastSubject] = useState('')
  const [blastMessage, setBlastMessage] = useState('')
  const [blastSending, setBlastSending] = useState(false)

  const [rsvps, setRsvps] = useState<RosterRsvpItem[]>(initialRsvps)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [groupFilter, setGroupFilter] = useState<string>('all')
  const [copied, setCopied] = useState(false)
  const [copiedBlast, setCopiedBlast] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [refreshing, startRefresh] = useTransition()
  const [beacon, setBeacon] = useState<PublicHostedEventBeacon | null>(initialBeacon)
  const [beaconNote, setBeaconNote] = useState(initialBeacon?.note ?? '')
  const [beaconBusy, setBeaconBusy] = useState<string | null>(null)

  useEffect(() => {
    setRsvps(initialRsvps)
  }, [initialRsvps])

  async function handleToggleBlockAttendee(rsvp: RosterRsvpItem) {
    const emailKey = rsvp.email.trim().toLowerCase()
    const currentlyBlocked = blockedEmails.has(emailKey)
    if (
      !currentlyBlocked &&
      typeof window !== 'undefined' &&
      !window.confirm(
        `Block ${rsvp.name} (${emailKey}) from RSVPing to your future sessions? They won't be notified publicly.`,
      )
    ) {
      return
    }
    setBlockBusyEmail(emailKey)
    try {
      const response = await fetch('/api/host/blocks', {
        method: currentlyBlocked ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          currentlyBlocked ? { email: emailKey } : { email: emailKey, name: rsvp.name },
        ),
      })
      const data = (await response.json()) as { error?: string }
      if (!response.ok) {
        toast.error(data.error || 'Could not update blocklist.')
        return
      }
      setBlockedEmails((prev) => {
        const next = new Set(prev)
        if (currentlyBlocked) next.delete(emailKey)
        else next.add(emailKey)
        return next
      })
      toast.success(
        currentlyBlocked ? `Unblocked ${rsvp.name}` : `${rsvp.name} blocked from future sessions`,
      )
    } catch {
      toast.error('Network error updating blocklist.')
    } finally {
      setBlockBusyEmail(null)
    }
  }

  const waitlistPositions = useMemo(() => {
    const queue = rsvps
      .filter((r) => r.status === 'WAITLISTED')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    const map = new Map<string, number>()
    const byGroup = new Map<string, number>()
    queue.forEach((item, idx) => {
      const key = item.groupLabel?.toLowerCase()
      const position = key ? (byGroup.get(key) ?? 0) + 1 : idx + 1
      if (key) byGroup.set(key, position)
      map.set(item.id, position)
    })
    return map
  }, [rsvps])

  const stats = useMemo(
    () => bookingCounts(rsvps, capacity, new Date(asOf)),
    [asOf, rsvps, capacity],
  )
  const collectedCents = rsvps.reduce(
    (sum, r) => (r.status === 'CONFIRMED' ? sum + r.amountCents : sum),
    0,
  )
  const cancelledCount = rsvps.filter((r) => r.status === 'CANCELLED').length
  const waitlistAudience = stats.waiting + stats.offered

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
      if (filter === 'remaining' && (rsvp.status !== 'CONFIRMED' || rsvp.checkedInAt)) return false
      if (filter === 'cancelled' && rsvp.status !== 'CANCELLED') return false
      if (filter === 'expired' && rsvp.status !== 'EXPIRED') return false
      if (filter === 'offered' && rsvp.status !== 'OFFERED') return false
      if (filter === 'waitlist' && rsvp.status !== 'WAITLISTED') return false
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

    if (filter === 'waitlist') {
      return [...matches].sort((a, b) => {
        return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
      })
    }

    return matches
  }, [rsvps, query, filter, groupFilter])

  const hasFilters = !!query.trim() || filter !== 'all' || groupFilter !== 'all'
  function clearFilters() {
    setFilter('all')
    setQuery('')
    setGroupFilter('all')
  }

  async function handleCopyLink() {
    const fullUrl =
      typeof window !== 'undefined' ? `${window.location.origin}${publicPath}` : publicPath
    try {
      await navigator.clipboard.writeText(fullUrl)
      setCopied(true)
      toast.success('Event link copied')
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('Could not copy automatically.')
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
      toast.success('WhatsApp / Telegram message copied')
      setTimeout(() => setCopiedBlast(false), 2000)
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
      toast.success('Live status updated')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update live status.')
    } finally {
      setBeaconBusy(null)
    }
  }

  async function handleToggleCheckIn(rsvp: RosterRsvpItem) {
    if (isCancelled || rsvp.status !== 'CONFIRMED') return
    if (busyId || refreshing) {
      toast.info('Finishing the previous update. Try again in a moment.')
      return
    }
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
      toast.success(nextCheckedIn ? `Checked in ${rsvp.name}` : `Undid check-in for ${rsvp.name}`, {
        id: 'roster-check-in',
        duration: 2000,
      })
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
    if (busyId || isCancelled || refreshing) return
    const warning =
      rsvp.status === 'WAITLISTED'
        ? `Remove ${rsvp.name} from the waitlist?`
        : `Release ${rsvp.name}’s spot? ${rsvp.amountCents > 0 && rsvp.paidAt ? 'This may issue a refund. ' : ''}The next person on the waitlist may be offered the spot.`
    if (!window.confirm(warning)) return
    setBusyId(rsvp.id)
    try {
      const response = await fetch(`/api/host/events/${eventId}/rsvps/${rsvp.id}/cancel`, {
        method: 'POST',
      })
      const data = (await response.json()) as {
        ok?: boolean
        error?: string
        refunded?: boolean
        promoted?: Array<{ id: string; name: string; status: string }>
      }
      if (!response.ok) {
        throw new Error(data.error || 'Failed to release spot.')
      }

      const refundNote = data.refunded ? ' · Stripe refund issued' : ''
      const promoted = data.promoted ?? []
      if (promoted.length > 0) {
        const first = promoted[0]
        toast.success(
          first.status === 'CONFIRMED'
            ? `Released ${rsvp.name}${refundNote} · auto-confirmed ${first.name}`
            : `Released ${rsvp.name}${refundNote} · sent 15m offer to ${first.name}`,
        )
      } else {
        toast.success(`Released ${rsvp.name}${refundNote}`)
      }
      handleRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not release spot.')
    } finally {
      setBusyId(null)
    }
  }

  async function handlePromote(rsvp: RosterRsvpItem) {
    if (busyId || isCancelled || refreshing || rsvp.status !== 'WAITLISTED') return
    if (
      !window.confirm(
        priceCents > 0
          ? `Send ${rsvp.name} a 15-minute offer to book this spot?`
          : `Confirm a spot for ${rsvp.name} and notify them?`,
      )
    )
      return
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
          ? `Confirmed ${rsvp.name} from waitlist`
          : `Sent 15m spot offer to ${rsvp.name}`,
      )
      handleRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not promote attendee.')
    } finally {
      setBusyId(null)
    }
  }

  function handleRefresh() {
    startRefresh(() => router.refresh())
  }

  async function handleScanTicketCode(ticketCode: string): Promise<{ ok: boolean; label: string }> {
    if (isCancelled || busyId || refreshing)
      return {
        ok: false,
        label: isCancelled
          ? 'This session is cancelled.'
          : 'Update in progress. Try again in a moment.',
      }
    const match = rsvps.find((r) => r.ticketCode.toUpperCase() === ticketCode.toUpperCase())
    if (!match) {
      const msg = `Ticket ${ticketCode} not found on this roster.`
      return { ok: false, label: msg }
    }
    if (match.status !== 'CONFIRMED') {
      const msg = `${match.name} is ${match.status.toLowerCase().replaceAll('_', ' ')} (not confirmed).`
      return { ok: false, label: msg }
    }
    if (match.checkedInAt) {
      const msg = `${match.name} already checked in${match.groupLabel ? ` (${match.groupLabel})` : ''}`
      return { ok: true, label: msg }
    }

    setBusyId(match.id)
    try {
      const response = await fetch(`/api/host/events/${eventId}/rsvps/${match.id}/checkin`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ checkedIn: true }),
      })
      const data = (await response.json()) as {
        ok?: boolean
        checkedInAt?: string | null
        error?: string
      }
      if (!response.ok) {
        const msg = data.error || 'Failed to check in guest.'
        return { ok: false, label: msg }
      }
      setRsvps((prev) =>
        prev.map((item) =>
          item.id === match.id
            ? { ...item, checkedInAt: data.checkedInAt ?? new Date().toISOString() }
            : item,
        ),
      )
      const label = `Checked in ${match.name}${match.groupLabel ? ` · ${match.groupLabel}` : ''}`
      return { ok: true, label }
    } catch {
      const msg = 'Network error checking in guest.'
      return { ok: false, label: msg }
    } finally {
      setBusyId(null)
    }
  }

  async function handleSendEmailBlast(e: React.FormEvent) {
    e.preventDefault()
    if (!blastSubject.trim() || !blastMessage.trim()) {
      toast.error('Enter both a subject and message.')
      return
    }
    const count =
      blastAudience === 'confirmed'
        ? stats.confirmed
        : blastAudience === 'waitlist'
          ? waitlistAudience
          : stats.confirmed + waitlistAudience
    if (!count) {
      toast.error('There are no guests in this group.')
      return
    }
    if (!window.confirm(`Send this email update to ${count} ${count === 1 ? 'guest' : 'guests'}?`))
      return
    setBlastSending(true)
    try {
      const res = await fetch(`/api/host/events/${eventId}/blast`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: blastSubject.trim(),
          message: blastMessage.trim(),
          audience: blastAudience,
        }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        sentCount?: number
        totalRecipients?: number
        blast?: HostBlastItem
        error?: string
      }
      if (!res.ok || !data.blast) {
        toast.error(data.error || 'Could not send email update.')
        return
      }
      setBlasts((prev) => [data.blast!, ...prev])
      setBlastSubject('')
      setBlastMessage('')
      toast.success(`Sent email update to ${data.sentCount ?? data.totalRecipients} guests`)
    } catch {
      toast.error('Network error sending email update.')
    } finally {
      setBlastSending(false)
    }
  }

  async function handleGenerateOrCopyDoorLink(rotate = false) {
    if (
      rotate &&
      !window.confirm(
        'Replace this check-in link? The previous link will stop working immediately.',
      )
    )
      return
    setDoorLinkBusy(true)
    try {
      let tokenToCopy = !rotate ? doorToken : null
      if (!tokenToCopy) {
        const res = await fetch(`/api/host/events/${eventId}/door-link`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rotate }),
        })
        const data = (await res.json()) as { ok?: boolean; doorToken?: string; error?: string }
        if (!res.ok || !data.doorToken) {
          toast.error(data.error || 'Could not create pacer door link.')
          return
        }
        tokenToCopy = data.doorToken
        setDoorToken(tokenToCopy)
      }

      const fullUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}/door/${tokenToCopy}`
          : `/door/${tokenToCopy}`
      await navigator.clipboard.writeText(fullUrl)
      setCopiedDoorLink(true)
      toast.success(rotate ? 'Rotated & copied new door link' : 'Pacer door link copied')
      setTimeout(() => setCopiedDoorLink(false), 2000)
    } catch {
      toast.error('Could not copy the door link. Please try again.')
    } finally {
      setDoorLinkBusy(false)
    }
  }

  async function handleRevokeDoorLink() {
    if (!window.confirm('Revoke this check-in link? Anyone using it will immediately lose access.'))
      return
    setDoorLinkBusy(true)
    try {
      const res = await fetch(`/api/host/events/${eventId}/door-link`, { method: 'DELETE' })
      if (!res.ok) {
        toast.error('Could not revoke door link.')
        return
      }
      setDoorToken(null)
      toast.success('Check-in link revoked')
    } catch {
      toast.error('Could not revoke the check-in link. Try again.')
    } finally {
      setDoorLinkBusy(false)
    }
  }

  return (
    <div>
      {doorMode && !isCancelled && (
        <ArrivalMode
          eventId={eventId}
          title={title}
          rsvps={rsvps}
          availableGroups={availableGroups}
          groupLabels={groupLabels}
          waiverText={waiverText}
          requireEmergencyContact={requireEmergencyContact}
          busyId={busyId}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          onCheckIn={handleToggleCheckIn}
          onScanCode={handleScanTicketCode}
          onRsvpsChange={setRsvps}
          onExit={() => {
            setDoorMode(false)
            if (initialCheckIn) window.history.replaceState(null, '', window.location.pathname)
            requestAnimationFrame(() => arrivalButton.current?.focus({ preventScroll: true }))
          }}
        />
      )}
      <div className="flex flex-col-reverse justify-between gap-y-2 border-b border-black/15 sm:flex-row sm:items-end sm:gap-4">
        <div
          className="flex justify-between gap-x-3 sm:justify-start sm:gap-6 lg:gap-8"
          role="group"
          aria-label="Manage session"
        >
          {(
            [
              ['guests', 'Guests'],
              ['broadcast', 'Messages'],
              ['share', 'Share & export'],
            ] as const
          ).map(([key, label]) => (
            <button
              type="button"
              key={key}
              aria-pressed={activeTab === key}
              onClick={() => setActiveTab(key)}
              className="-mb-px min-h-12 border-b-2 border-transparent text-[14px] font-medium text-[#5A5B55] hover:text-black aria-pressed:border-black aria-pressed:text-black max-[355px]:text-[13px] lg:min-h-14 lg:text-[16px]"
            >
              {label}
            </button>
          ))}
        </div>
        {!isCancelled && (
          <div className="grid grid-cols-[1.38fr_1fr] gap-2 text-sm font-semibold sm:mb-3 sm:flex lg:gap-3">
            <button
              ref={arrivalButton}
              type="button"
              onClick={() => setDoorMode(true)}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#F4EB7A] px-3 hover:bg-[#EBE063] sm:px-4 lg:px-5"
            >
              <ScanLine className="size-[18px]" aria-hidden />
              Check-in mode
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-full border border-black/20 px-2 hover:border-black sm:px-4 lg:px-5"
            >
              {copied ? (
                <Check className="size-4" aria-hidden />
              ) : (
                <Copy className="size-4" aria-hidden />
              )}
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
        )}
      </div>

      {activeTab === 'guests' && (
        <section aria-label="Guest list">
          <div
            role="group"
            aria-label="Filter by booking status"
            className="mt-5 grid grid-cols-3 gap-2 sm:gap-3 lg:mt-6 lg:grid-cols-4 lg:gap-4"
          >
            {(
              [
                ['confirmed', 'Booked', stats.confirmed],
                ['checked_in', 'Checked in', stats.checkedIn],
                ['waitlist', 'Waitlist', stats.waiting],
              ] as const
            ).map(([key, label, value]) => (
              <button
                type="button"
                key={key}
                onClick={() => setFilter(filter === key ? 'all' : key)}
                aria-pressed={filter === key}
                className="flex flex-col gap-1 rounded-2xl border border-black/10 bg-white p-3 text-left hover:border-black/50 aria-pressed:border-black aria-pressed:bg-[#F7F3C5] max-[355px]:px-2 sm:gap-1.5 sm:px-5 sm:py-4"
              >
                <span className="text-[12px] font-medium text-[#53544F] sm:text-sm">{label}</span>
                <span className="text-[26px] font-semibold leading-tight tracking-[-0.045em] tabular-nums sm:text-[30px]">
                  {value}
                  {key === 'confirmed' && capacity !== null && (
                    <span className="ml-1 text-[15px] font-normal tracking-tight text-[#62635B] sm:text-[17px]">
                      / {capacity}
                    </span>
                  )}
                </span>
              </button>
            ))}
            <div className="hidden flex-col justify-center gap-1.5 rounded-2xl border border-black/10 bg-white px-5 py-4 lg:flex">
              <span className="text-sm font-medium text-[#53544F]">
                {priceCents > 0 ? 'Collected' : isCancelled ? 'Cancelled bookings' : 'Spots left'}
              </span>
              <span className="text-[30px] font-semibold leading-tight tracking-[-0.045em] tabular-nums">
                {priceCents > 0
                  ? formatSgd(collectedCents)
                  : isCancelled
                    ? cancelledCount
                    : (stats.spotsLeft ?? 'No limit')}
              </span>
            </div>
          </div>
          {(stats.held > 0 || priceCents > 0) && (
            <div className="mt-3 flex flex-wrap gap-3 text-[13px] font-medium text-[#54554F]">
              {stats.pending > 0 && (
                <button
                  type="button"
                  className="underline underline-offset-4"
                  onClick={() => setFilter('pending')}
                >
                  {stats.pending} awaiting payment
                </button>
              )}
              {stats.offered > 0 && (
                <button
                  type="button"
                  className="underline underline-offset-4"
                  onClick={() => setFilter('offered')}
                >
                  {stats.offered} offered a spot
                </button>
              )}
              {priceCents > 0 && (
                <span className="lg:hidden">{formatSgd(collectedCents)} collected</span>
              )}
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-2.5 lg:mt-6 lg:gap-3">
            <div className="relative w-full lg:w-auto lg:flex-1">
              <Search
                aria-hidden
                className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-[#65665E]"
              />
              <input
                type="search"
                aria-label="Search guests"
                placeholder="Name, email, phone or ticket code"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-12 w-full min-w-0 rounded-xl border border-black/15 bg-white pl-11 pr-3 text-[16px] placeholder:text-[14px] placeholder:text-[#72736D] focus:border-black focus:outline-none focus:ring-1 focus:ring-black max-[355px]:placeholder:text-[13px]"
              />
            </div>
            <select
              aria-label="Booking status"
              value={filter}
              onChange={(e) => setFilter(e.target.value as StatusFilter)}
              className="h-11 min-w-0 max-w-full flex-1 rounded-xl border border-black/15 bg-transparent pl-2 text-[13px] font-medium focus:border-black lg:h-12 lg:w-[188px] lg:flex-none lg:pl-3 lg:text-sm"
            >
              <option value="all">All guests ({rsvps.length})</option>
              <option value="confirmed">Booked ({stats.confirmed})</option>
              <option value="checked_in">Checked in ({stats.checkedIn})</option>
              <option value="remaining">Yet to arrive ({stats.confirmed - stats.checkedIn})</option>
              <option value="waitlist">Waitlist ({stats.waiting})</option>
              <option value="offered">Offer sent ({stats.offered})</option>
              <option value="pending">Payment pending ({stats.pending})</option>
              <option value="cancelled">Cancelled ({cancelledCount})</option>
              <option value="expired">
                Expired ({rsvps.filter((r) => r.status === 'EXPIRED').length})
              </option>
            </select>
            {availableGroups.length > 0 && (
              <select
                aria-label="Guest group"
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="h-11 min-w-0 flex-1 rounded-xl border border-black/15 bg-transparent pl-2 text-[13px] font-medium lg:h-12 lg:max-w-[180px] lg:pl-3 lg:text-sm"
              >
                <option value="all">All groups</option>
                {availableGroups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              aria-label="Refresh guest list"
              title="Refresh guest list"
              onClick={handleRefresh}
              disabled={refreshing || !!busyId}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-black/15 text-[#565750] hover:border-black disabled:opacity-50 lg:size-12"
            >
              <RefreshCw
                className={`size-[17px] ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden
              />
            </button>
          </div>
          {hasFilters && (
            <div className="mt-3 flex items-center justify-between text-[13px]">
              <p role="status">
                {filteredRsvps.length} {filteredRsvps.length === 1 ? 'guest' : 'guests'}
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="min-h-9 font-semibold underline underline-offset-4"
              >
                Clear filters
              </button>
            </div>
          )}
          {filteredRsvps.length > 0 ? (
            <div className="mt-3 lg:mt-6">
              <HostGuestList
                guests={filteredRsvps}
                waitlistPositions={waitlistPositions}
                blockedEmails={blockedEmails}
                blockBusyEmail={blockBusyEmail}
                busyId={busyId}
                onToggleCheckIn={handleToggleCheckIn}
                onRelease={handleReleaseSpot}
                onPromote={handlePromote}
                onToggleBlock={handleToggleBlockAttendee}
                isCancelled={isCancelled}
                priceCents={priceCents}
              />
            </div>
          ) : (
            <div className="mt-4 border-t border-black/10 py-10 text-center">
              <h2 className="text-xl font-semibold tracking-tight">
                {hasFilters ? 'No matching guests' : 'No bookings yet'}
              </h2>
              <p className="mt-1 text-sm text-[#60615A]">
                {hasFilters
                  ? 'Try another name or change the filters.'
                  : isCancelled
                    ? 'This session was cancelled.'
                    : 'Share your session link to get the first booking.'}
              </p>
            </div>
          )}
        </section>
      )}

      {activeTab === 'broadcast' && (
        <div className="mt-5 space-y-4">
          {/* 1-Click Email Blast to Attendees */}
          <form
            onSubmit={handleSendEmailBlast}
            className="rounded-2xl border border-[#E8E5DF] bg-white p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[#0A0A0A]">
                  Email update to guests
                </h2>
                <p className="mt-1 text-[13px] leading-snug text-[#5C5B55]">
                  Guests can reply directly to your host email.
                </p>
              </div>
              <div className="inline-flex flex-wrap rounded-lg border border-[#E8E5DF] bg-[#FAF9F6] p-0.5">
                {(
                  [
                    { id: 'confirmed', label: `Confirmed (${stats.confirmed})` },
                    { id: 'waitlist', label: `Waitlist (${waitlistAudience})` },
                    {
                      id: 'all',
                      label: `All (${stats.confirmed + waitlistAudience})`,
                    },
                  ] as const
                ).map((aud) => (
                  <button
                    key={aud.id}
                    type="button"
                    aria-pressed={blastAudience === aud.id}
                    onClick={() => setBlastAudience(aud.id)}
                    className={`min-h-10 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      blastAudience === aud.id
                        ? 'bg-white text-[#0A0A0A] shadow-xs'
                        : 'text-[#6B665E] hover:text-[#0A0A0A]'
                    }`}
                  >
                    {aud.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              <input
                type="text"
                value={blastSubject}
                onChange={(e) => setBlastSubject(e.target.value)}
                maxLength={160}
                aria-label="Email subject"
                placeholder="Subject"
                className="min-h-11 w-full rounded-lg border border-[#E2DFD9] bg-[#FAF9F6]/60 px-3 text-base text-[#0A0A0A] placeholder:text-[#716D66] placeholder:text-sm focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
              />
              <textarea
                rows={3}
                value={blastMessage}
                onChange={(e) => setBlastMessage(e.target.value)}
                maxLength={2000}
                aria-label="Email message"
                placeholder="Write your update for guests…"
                className="w-full rounded-lg border border-[#E2DFD9] bg-[#FAF9F6]/60 p-3 text-base leading-relaxed text-[#0A0A0A] placeholder:text-[#716D66] placeholder:text-sm focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
              />
              <div className="flex items-center justify-end">
                <button
                  type="submit"
                  disabled={blastSending || !blastSubject.trim() || !blastMessage.trim()}
                  className="inline-flex min-h-11 justify-center items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#262626] disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {blastSending ? 'Sending…' : 'Send email update'}
                </button>
              </div>
            </div>

            {blasts.length > 0 && (
              <div className="mt-4 border-t border-[#ECE9E2] pt-3.5">
                <p className="text-[11px] font-medium text-[#78736A]">Sent updates</p>
                <div className="mt-2 divide-y divide-[#ECE9E2] rounded-lg border border-[#ECE9E2] bg-[#FAF9F6]/50">
                  {blasts.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#0A0A0A]">{b.subject}</p>
                        <p className="truncate text-[11px] text-[#6B665E]">{b.body}</p>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-[#78736A]">
                        {b.recipientCount} sent
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </form>

          <div className="rounded-2xl border border-[#E8E5DF] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[#0A0A0A]">
                  Live weather &amp; status
                </h2>
                <p className="mt-1 text-[13px] leading-snug text-[#5C5B55]">
                  Updates <span className="font-mono">/e/{slug}</span> and your Live Map pin
                  immediately.
                </p>
              </div>
              {beacon && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#292524]">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      beacon.status === 'ON_DRY' ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                  {beacon.status === 'ON_DRY'
                    ? 'Dry & On'
                    : beacon.status === 'SHELTERED'
                      ? 'Sheltered'
                      : 'Delayed 15m'}
                </span>
              )}
            </div>

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <input
                type="text"
                value={beaconNote}
                onChange={(e) => setBeaconNote(e.target.value)}
                maxLength={140}
                aria-label="Weather update note"
                placeholder="Optional meeting instructions"
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#E2DFD9] bg-[#FAF9F6]/60 px-3 text-base text-[#0A0A0A] placeholder:text-[#716D66] placeholder:text-sm focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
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
                      className={`inline-flex min-h-11 justify-center items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors disabled:opacity-60 ${
                        active
                          ? opt.key === 'ON_DRY'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-500 text-white'
                          : 'border border-[#E2DFD9] bg-white text-[#0A0A0A] hover:border-[#0A0A0A]'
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

          <div className="flex flex-col gap-3 rounded-2xl border border-[#E8E5DF] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-[#0A0A0A]">
                WhatsApp or Telegram invite
              </h2>
              <p className="mt-1 text-[13px] leading-snug text-[#5C5B55]">
                Copy an invite with the latest availability and weather update.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyWhatsAppBlast}
              className="inline-flex min-h-11 justify-center shrink-0 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#262626]"
            >
              {copiedBlast ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <MessageSquare className="h-3.5 w-3.5" />
              )}
              {copiedBlast ? 'Copied message' : 'Copy invite'}
            </button>
          </div>
        </div>
      )}

      {activeTab === 'share' && (
        <div className="mt-5 divide-y divide-[#ECE9E2] overflow-hidden rounded-2xl border border-[#E8E5DF] bg-white">
          {canInvite && (
            <div className="flex flex-col gap-3 bg-[#F6F4E2] px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[19px] font-semibold tracking-[-0.035em]">Invite guests</h2>
                <p className="mt-1 text-sm leading-snug text-[#55564F]">
                  Edit your message or save a photo for Instagram Stories.
                </p>
              </div>
              <Link
                href={`/host/events/${eventId}?invite=1`}
                prefetch={false}
                className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-[#F4EB7A] px-5 text-sm font-semibold hover:bg-[#EBE063]"
              >
                <Share2 className="size-[17px]" aria-hidden /> Open invitation
              </Link>
            </div>
          )}
          <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-base font-semibold tracking-tight text-[#0A0A0A]">
                Public RSVP link
              </p>
              <p className="mt-0.5 truncate font-mono text-xs text-[#6B665E]">{publicPath}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex min-h-11 justify-center items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3 text-xs font-medium text-white hover:bg-[#262626]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <Link
                href={publicPath}
                target="_blank"
                className="inline-flex min-h-11 justify-center items-center gap-1 rounded-lg border border-[#E2DFD9] bg-white px-3 text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A]"
              >
                Open
                <ArrowUpRight className="h-3.5 w-3.5 text-[#6B665E]" />
              </Link>
            </div>
          </div>

          <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-base font-semibold tracking-tight text-[#0A0A0A]">
                Volunteer check-in link
              </p>
              <p className="mt-1 text-[13px] leading-snug text-[#5C5B55]">
                {doorToken
                  ? 'Anyone with this link can scan tickets and check guests in. They cannot edit your session.'
                  : 'Let a trusted volunteer check guests in without signing in. Only share this link with your team.'}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={doorLinkBusy}
                onClick={() => handleGenerateOrCopyDoorLink(false)}
                className="inline-flex min-h-11 justify-center items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3 text-xs font-medium text-white hover:bg-[#262626] disabled:opacity-50"
              >
                {copiedDoorLink ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <KeyRound className="h-3.5 w-3.5" />
                )}
                {copiedDoorLink
                  ? 'Copied'
                  : doorToken
                    ? 'Copy check-in link'
                    : 'Create & copy link'}
              </button>
              {doorToken && (
                <>
                  <button
                    type="button"
                    disabled={doorLinkBusy}
                    onClick={() => handleGenerateOrCopyDoorLink(true)}
                    className="inline-flex min-h-11 justify-center items-center rounded-lg border border-[#E2DFD9] bg-white px-2.5 text-xs font-medium text-[#57534E] hover:border-[#0A0A0A] hover:text-[#0A0A0A] disabled:opacity-50"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    disabled={doorLinkBusy}
                    onClick={handleRevokeDoorLink}
                    className="inline-flex min-h-11 justify-center items-center rounded-lg border border-red-200 bg-white px-2.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    Revoke
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-base font-semibold tracking-tight text-[#0A0A0A]">
                Guest list (CSV)
              </p>
              <p className="mt-1 text-[13px] leading-snug text-[#5C5B55]">
                Includes private details such as contact information, waiver signatures and check-in
                times. Keep this file secure.
              </p>
            </div>
            <a
              href={`/api/host/events/${eventId}/export`}
              download={`${slug}-roster.csv`}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-[#E2DFD9] bg-white px-3 text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A]"
            >
              <Download className="h-3.5 w-3.5 text-[#6B665E]" />
              Download CSV
            </a>
          </div>
        </div>
      )}
    </div>
  )
}
