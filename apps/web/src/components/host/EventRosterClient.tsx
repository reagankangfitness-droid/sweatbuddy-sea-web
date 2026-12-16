'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowUpRight,
  Camera,
  Check,
  CloudRain,
  Copy,
  Download,
  Image as ImageIcon,
  KeyRound,
  MessageSquare,
  RefreshCw,
  ScanLine,
  Search,
  Send,
  ShieldBan,
  Sparkles,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  formatSgd,
  type AttendeeReliability,
  type PublicHostedEventBeacon,
} from '@/lib/hosted-events'
import { buildWhatsAppBlastMessage } from '@/lib/sg-spots'
import { QrScannerModal } from '@/components/host/QrScannerModal'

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
  justCreated?: boolean
}

type WorkspaceTab = 'guests' | 'broadcast' | 'share'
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
  waiverText = '',
  requireEmergencyContact = false,
  initialDoorToken = null,
  initialBlasts = [],
  initialRsvps,
  initialBlockedEmails = [],
  initialBeacon,
  justCreated = false,
}: EventRosterClientProps) {
  const router = useRouter()
  const [blockedEmails, setBlockedEmails] = useState<Set<string>>(
    () => new Set(initialBlockedEmails.map((e) => e.toLowerCase())),
  )
  const [blockBusyEmail, setBlockBusyEmail] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('guests')
  const [doorMode, setDoorMode] = useState(false)
  const [doorRemainingOnly, setDoorRemainingOnly] = useState(false)
  const [showCreatedBanner, setShowCreatedBanner] = useState(justCreated)
  const [scannerOpen, setScannerOpen] = useState(false)

  // Walk-in modal state
  const [walkInOpen, setWalkInOpen] = useState(false)
  const [walkInName, setWalkInName] = useState('')
  const [walkInEmail, setWalkInEmail] = useState('')
  const [walkInPhone, setWalkInPhone] = useState('')
  const [walkInEmergencyName, setWalkInEmergencyName] = useState('')
  const [walkInEmergencyPhone, setWalkInEmergencyPhone] = useState('')
  const [walkInGroup, setWalkInGroup] = useState(groupLabels[0] ?? '')
  const [walkInWaiver, setWalkInWaiver] = useState(false)
  const [walkInBusy, setWalkInBusy] = useState(false)
  const [walkInError, setWalkInError] = useState<string | null>(null)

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
  const [refreshing, setRefreshing] = useState(false)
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
        currentlyBlocked
          ? `Unblocked ${rsvp.name}`
          : `${rsvp.name} blocked from future sessions`,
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

    if (filter === 'waitlist') {
      return [...matches].sort((a, b) => {
        if (a.status === 'OFFERED' && b.status !== 'OFFERED') return -1
        if (b.status === 'OFFERED' && a.status !== 'OFFERED') return 1
        return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
      })
    }

    return matches
  }, [rsvps, query, filter, groupFilter])

  const doorList = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rsvps
      .filter((r) => r.status === 'CONFIRMED')
      .filter((r) => (!doorRemainingOnly ? true : !r.checkedInAt))
      .filter((r) =>
        groupFilter === 'all'
          ? true
          : (r.groupLabel ?? '').toLowerCase() === groupFilter.toLowerCase(),
      )
      .filter((r) =>
        !q
          ? true
          : r.name.toLowerCase().includes(q) ||
            r.ticketCode.toLowerCase().includes(q) ||
            (r.groupLabel ?? '').toLowerCase().includes(q),
      )
      .sort((a, b) => {
        // Unchecked guests first for fast tapping, then alphabetical
        if (Boolean(a.checkedInAt) !== Boolean(b.checkedInAt)) {
          return a.checkedInAt ? 1 : -1
        }
        return a.name.localeCompare(b.name)
      })
  }, [rsvps, query, doorRemainingOnly, groupFilter])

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
      toast.success(nextCheckedIn ? `Checked in ${rsvp.name}` : `Unchecked ${rsvp.name}`)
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
          ? `Confirmed ${rsvp.name} from waitlist`
          : `Sent 15m spot offer to ${rsvp.name}`,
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

  async function handleScanTicketCode(ticketCode: string): Promise<{ ok: boolean; label: string }> {
    const match = rsvps.find((r) => r.ticketCode.toUpperCase() === ticketCode.toUpperCase())
    if (!match) {
      const msg = `Ticket ${ticketCode} not found on this roster.`
      toast.error(msg)
      return { ok: false, label: msg }
    }
    if (match.status !== 'CONFIRMED') {
      const msg = `${match.name} is ${match.status.toLowerCase()} (not confirmed).`
      toast.error(msg)
      return { ok: false, label: msg }
    }
    if (match.checkedInAt) {
      const msg = `${match.name} already checked in${match.groupLabel ? ` (${match.groupLabel})` : ''}`
      toast.success(msg)
      return { ok: true, label: msg }
    }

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
        toast.error(msg)
        return { ok: false, label: msg }
      }
      setRsvps((prev) =>
        prev.map((item) =>
          item.id === match.id ? { ...item, checkedInAt: data.checkedInAt ?? new Date().toISOString() } : item,
        ),
      )
      const label = `Checked in ${match.name}${match.groupLabel ? ` · ${match.groupLabel}` : ''}`
      toast.success(label)
      return { ok: true, label }
    } catch {
      const msg = 'Network error checking in guest.'
      toast.error(msg)
      return { ok: false, label: msg }
    }
  }

  async function handleAddWalkIn(e: React.FormEvent) {
    e.preventDefault()
    setWalkInError(null)
    if (!walkInName.trim() || !walkInEmail.trim()) {
      setWalkInError('Enter guest name and email.')
      return
    }
    if (
      requireEmergencyContact &&
      (walkInEmergencyName.trim().length < 2 || walkInEmergencyPhone.trim().length < 6)
    ) {
      setWalkInError('Enter an emergency contact name and phone number.')
      return
    }
    if (!walkInWaiver) {
      setWalkInError('Guest must accept the liability waiver.')
      return
    }

    setWalkInBusy(true)
    try {
      const res = await fetch(`/api/host/events/${eventId}/walkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: walkInName.trim(),
          email: walkInEmail.trim(),
          phone: walkInPhone.trim() || undefined,
          emergencyContactName: walkInEmergencyName.trim() || undefined,
          emergencyContactPhone: walkInEmergencyPhone.trim() || undefined,
          groupLabel: walkInGroup.trim() || undefined,
          waiverAccepted: true,
        }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        alreadyRegistered?: boolean
        rsvp?: Omit<RosterRsvpItem, 'reliability'>
        error?: string
      }
      if (!res.ok || !data.rsvp) {
        setWalkInError(data.error || 'Could not register walk-in guest.')
        return
      }

      const added: RosterRsvpItem = {
        ...data.rsvp,
        reliability: {
          attendedCount: 0,
          noShowCount: 0,
          tier: 'first_timer',
          badgeLabel: 'First-timer',
        },
      }
      setRsvps((prev) => {
        const exists = prev.some((r) => r.id === added.id)
        return exists
          ? prev.map((r) => r.id === added.id ? {
              ...r,
              checkedInAt: added.checkedInAt,
              emergencyContactName: added.emergencyContactName,
              emergencyContactPhone: added.emergencyContactPhone,
            } : r)
          : [added, ...prev]
      })
      toast.success(
        data.alreadyRegistered
          ? `${added.name} was already on the roster — checked in!`
          : `Added & checked in ${added.name}`,
      )
      setWalkInName('')
      setWalkInEmail('')
      setWalkInPhone('')
      setWalkInEmergencyName('')
      setWalkInEmergencyPhone('')
      setWalkInWaiver(false)
      setWalkInOpen(false)
    } catch {
      setWalkInError('Network error adding walk-in guest.')
    } finally {
      setWalkInBusy(false)
    }
  }

  async function handleSendEmailBlast(e: React.FormEvent) {
    e.preventDefault()
    if (!blastSubject.trim() || !blastMessage.trim()) {
      toast.error('Enter both a subject and message.')
      return
    }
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
      await navigator.clipboard.writeText(fullUrl).catch(() => undefined)
      setCopiedDoorLink(true)
      toast.success(rotate ? 'Rotated & copied new door link' : 'Pacer door link copied')
      setTimeout(() => setCopiedDoorLink(false), 2000)
    } finally {
      setDoorLinkBusy(false)
    }
  }

  async function handleRevokeDoorLink() {
    setDoorLinkBusy(true)
    try {
      const res = await fetch(`/api/host/events/${eventId}/door-link`, { method: 'DELETE' })
      if (!res.ok) {
        toast.error('Could not revoke door link.')
        return
      }
      setDoorToken(null)
      toast.success('Pacer door link revoked')
    } finally {
      setDoorLinkBusy(false)
    }
  }

  // RESY-STYLE 1-TAP DOOR CHECK-IN MODE
  if (doorMode) {
    const progressPct =
      stats.confirmedCount > 0
        ? Math.min(100, Math.round((stats.checkedInCount / stats.confirmedCount) * 100))
        : 0

    return (
      <div className="space-y-4">
        {/* High-contrast Door Header */}
        <div className="rounded-xl border border-[#0A0A0A] bg-[#0A0A0A] p-4 text-white">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#F4EB7A]">
                [ Door check-in ]
              </p>
              <p className="mt-0.5 text-2xl font-semibold tabular-nums tracking-[-0.02em]">
                {stats.checkedInCount}{' '}
                <span className="text-base font-normal text-white/60">
                  / {stats.confirmedCount} arrived
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setWalkInOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Walk-in
              </button>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#F4EB7A] px-3 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#EBE063]"
              >
                <Camera className="h-3.5 w-3.5" />
                Scan QR
              </button>
              <button
                type="button"
                onClick={() => setDoorMode(false)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20"
              >
                <X className="h-3.5 w-3.5" />
                Exit
              </button>
            </div>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Sticky Search + Remaining Toggle */}
        <div className="sticky top-16 z-20 space-y-2.5 bg-[#FAF9F6] pb-2 pt-1">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78736A]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or SB- code…"
                className="h-11 w-full rounded-xl border border-[#DFDCD5] bg-white pl-9 pr-3 text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setDoorRemainingOnly((prev) => !prev)}
              className={`h-11 shrink-0 rounded-xl border px-3.5 text-xs font-medium transition-colors ${
                doorRemainingOnly
                  ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                  : 'border-[#DFDCD5] bg-white text-[#44403C]'
              }`}
            >
              {doorRemainingOnly ? 'Unchecked only' : 'All'}
            </button>
          </div>

          {availableGroups.length > 0 && (
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => setGroupFilter('all')}
                className={`h-8 shrink-0 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                  groupFilter === 'all'
                    ? 'bg-[#0A0A0A] text-white'
                    : 'border border-[#E2DFD9] bg-white text-[#57534E]'
                }`}
              >
                All groups
              </button>
              {availableGroups.map((label) => {
                const active = groupFilter.toLowerCase() === label.toLowerCase()
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setGroupFilter(active ? 'all' : label)}
                    className={`h-8 shrink-0 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#0A0A0A] text-white'
                        : 'border border-[#E2DFD9] bg-white text-[#57534E]'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Full-Row Single-Tap Check-In Targets */}
        {doorList.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DFDCD5] bg-white/60 px-6 py-12 text-center text-sm text-[#6B665E]">
            {stats.confirmedCount === 0
              ? 'No confirmed guests yet.'
              : doorRemainingOnly
                ? 'Everyone is checked in!'
                : 'No matching guests.'}
          </div>
        ) : (
          <div className="divide-y divide-[#ECE9E2] overflow-hidden rounded-xl border border-[#E8E5DF] bg-white">
            {doorList.map((rsvp) => {
              const isCheckedIn = Boolean(rsvp.checkedInAt)
              return (
                <button
                  key={rsvp.id}
                  type="button"
                  disabled={busyId === rsvp.id}
                  onClick={() => handleToggleCheckIn(rsvp)}
                  className={`flex min-h-[64px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors active:bg-[#F5F3EE] disabled:opacity-50 ${
                    isCheckedIn ? 'bg-[#FAF9F6]/80' : 'bg-white hover:bg-[#FAF9F6]/50'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors ${
                        isCheckedIn
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-[#D6D3CD] bg-[#FAF9F6] text-[#44403C]'
                      }`}
                    >
                      {isCheckedIn ? (
                        <Check className="h-4 w-4 stroke-[2.5]" />
                      ) : (
                        rsvp.name.trim().charAt(0).toUpperCase()
                      )}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-semibold ${
                          isCheckedIn ? 'text-[#78736A]' : 'text-[#0A0A0A]'
                        }`}
                      >
                        {rsvp.name}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#78736A]">
                        <span className="font-mono">{rsvp.ticketCode}</span>
                        {rsvp.groupLabel ? ` · ${rsvp.groupLabel}` : ''}
                        {rsvp.goingSolo ? ' · Solo' : ''}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium ${
                      isCheckedIn
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'border border-[#E2DFD9] bg-white text-[#0A0A0A]'
                    }`}
                  >
                    {isCheckedIn ? 'Arrived' : 'Tap to check in'}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        <QrScannerModal
          open={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onScanCode={handleScanTicketCode}
        />

        {walkInOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Add walk-in guest"
          >
            <form
              onSubmit={handleAddWalkIn}
              className="w-full max-w-md rounded-t-2xl border border-[#E8E5DF] bg-white p-5 shadow-2xl sm:rounded-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#0A0A0A]">Add walk-in guest</h2>
                <button
                  type="button"
                  onClick={() => setWalkInOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B665E] hover:bg-[#FAF9F6]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-xs text-[#6B665E]">
                Registers guest, captures liability waiver, and checks them in immediately.
              </p>

              {walkInError && (
                <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
                  {walkInError}
                </p>
              )}

              <div className="mt-4 space-y-3">
                <input
                  type="text"
                  required
                  placeholder="Full name *"
                  value={walkInName}
                  onChange={(e) => setWalkInName(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#E2DFD9] px-3 text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:outline-none"
                />
                <input
                  type="email"
                  required
                  placeholder="Email address *"
                  value={walkInEmail}
                  onChange={(e) => setWalkInEmail(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#E2DFD9] px-3 text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:outline-none"
                />
                <input
                  type="tel"
                  placeholder="Mobile (optional)"
                  value={walkInPhone}
                  onChange={(e) => setWalkInPhone(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#E2DFD9] px-3 text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:outline-none"
                />
                <input
                  type="text"
                  required={requireEmergencyContact}
                  minLength={requireEmergencyContact ? 2 : undefined}
                  maxLength={160}
                  aria-label="Emergency contact name"
                  placeholder={`Emergency contact name${requireEmergencyContact ? ' *' : ' (optional)'}`}
                  value={walkInEmergencyName}
                  onChange={(e) => setWalkInEmergencyName(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#E2DFD9] px-3 text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:outline-none"
                />
                <input
                  type="tel"
                  required={requireEmergencyContact}
                  minLength={requireEmergencyContact ? 6 : undefined}
                  maxLength={40}
                  aria-label="Emergency contact phone"
                  placeholder={`Emergency contact phone${requireEmergencyContact ? ' *' : ' (optional)'}`}
                  value={walkInEmergencyPhone}
                  onChange={(e) => setWalkInEmergencyPhone(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#E2DFD9] px-3 text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:outline-none"
                />
                {availableGroups.length > 0 && (
                  <select
                    value={walkInGroup}
                    onChange={(e) => setWalkInGroup(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#E2DFD9] bg-white px-3 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                  >
                    <option value="">Select pace / wave group</option>
                    {availableGroups.map((label) => (
                      <option key={label} value={label}>
                        {label}
                      </option>
                    ))}
                  </select>
                )}

                <div className="rounded-lg border border-[#E8E5DF] bg-[#FAF9F6] p-3">
                  {waiverText && (
                    <p className="max-h-20 overflow-y-auto text-[11px] leading-relaxed text-[#57534E]">
                      {waiverText}
                    </p>
                  )}
                  <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs font-medium text-[#0A0A0A]">
                    <input
                      type="checkbox"
                      checked={walkInWaiver}
                      onChange={(e) => setWalkInWaiver(e.target.checked)}
                      className="h-4 w-4 rounded border-[#D6D3CD] accent-[#0A0A0A]"
                    />
                    Guest accepts the liability waiver
                  </label>
                </div>
              </div>

              <button
                type="submit"
                disabled={walkInBusy}
                className="mt-4 inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#0A0A0A] px-4 text-sm font-medium text-white hover:bg-[#262626] disabled:opacity-50"
              >
                {walkInBusy ? 'Checking in…' : 'Register & check in'}
              </button>
            </form>
          </div>
        )}
      </div>
    )
  }

  return (
    <div>
      {/* Slim Dismissible Published Strip */}
      {showCreatedBanner && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#0A0A0A] px-4 py-3 text-white">
          <p className="text-xs font-medium">
            Session is live. Share your link in WhatsApp, Telegram, or IG bio.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex h-7 items-center gap-1 rounded-md bg-white px-2.5 text-xs font-medium text-[#0A0A0A] hover:bg-white/90"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy link'}
            </button>
            <button
              type="button"
              onClick={() => setShowCreatedBanner(false)}
              aria-label="Dismiss"
              className="rounded-md p-1 text-white/60 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Luma-Style Underline Tab Bar + Right-Side Quick Controls */}
      <div className="flex flex-col gap-3 border-b border-[#E8E5DF] pb-3 sm:flex-row sm:items-end sm:justify-between sm:pb-0">
        <div className="flex items-center gap-6">
          {(
            [
              { id: 'guests', label: 'Guests', count: stats.confirmedCount },
              { id: 'broadcast', label: 'Broadcast', count: null },
              { id: 'share', label: 'Share & Export', count: null },
            ] as const
          ).map((t) => {
            const active = activeTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`relative pb-3 text-sm font-medium transition-colors ${
                  active ? 'text-[#0A0A0A]' : 'text-[#78736A] hover:text-[#0A0A0A]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {t.label}
                  {t.count !== null && (
                    <span className="font-mono text-xs tabular-nums text-[#8A847A]">
                      {t.count}
                    </span>
                  )}
                  {t.id === 'broadcast' && beacon && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        beacon.status === 'ON_DRY' ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                  )}
                </span>
                {active && (
                  <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-[#0A0A0A]" />
                )}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-1.5 sm:pb-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2DFD9] bg-white px-2.5 text-xs font-medium text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#6B665E]" />
            )}
            {copied ? 'Copied' : 'Copy link'}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('guests')
              setDoorMode(true)
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#F4EB7A] px-3 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#EBE063]"
          >
            <ScanLine className="h-3.5 w-3.5" />
            Door mode
          </button>
        </div>
      </div>

      {/* TAB 1: GUESTS (Default — Straight to Roster) */}
      {activeTab === 'guests' && (
        <div className="mt-5 space-y-5">
          {/* Stripe-Style Single Hairline Stat Strip */}
          <div className="grid grid-cols-2 gap-y-3 border-b border-[#E8E5DF] pb-4 sm:grid-cols-4">
            <div className="pr-4">
              <p className="text-xs text-[#6B665E]">Confirmed</p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums tracking-[-0.02em] text-[#0A0A0A]">
                {stats.confirmedCount}
                {capacity !== null && (
                  <span className="text-sm font-normal text-[#8A847A]"> / {capacity}</span>
                )}
              </p>
            </div>
            <div className="pr-4 sm:border-l sm:border-[#E8E5DF] sm:pl-5">
              <p className="text-xs text-[#6B665E]">Checked in</p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums tracking-[-0.02em] text-[#0A0A0A]">
                {stats.checkedInCount}
              </p>
            </div>
            <div className="pr-4 sm:border-l sm:border-[#E8E5DF] sm:pl-5">
              <p className="text-xs text-[#6B665E]">Waitlist</p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums tracking-[-0.02em] text-[#0A0A0A]">
                {stats.waitlistCount}
                {stats.offeredCount > 0 && (
                  <span className="ml-1.5 text-xs font-normal text-amber-700">
                    +{stats.offeredCount} offered
                  </span>
                )}
              </p>
            </div>
            <div className="sm:border-l sm:border-[#E8E5DF] sm:pl-5">
              <p className="text-xs text-[#6B665E]">
                {priceCents > 0 ? 'Collected' : 'Spots left'}
              </p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums tracking-[-0.02em] text-[#0A0A0A]">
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

          {/* Compact Search + Filter Toolbar */}
          <div className="space-y-2.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78736A]" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name, email, phone, or SB- code…"
                  className="h-9 w-full rounded-lg border border-[#E2DFD9] bg-white pl-8.5 pr-3 text-xs text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <a
                  href={`/api/host/events/${eventId}/export`}
                  download={`${slug}-roster.csv`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2DFD9] bg-white px-3 text-xs font-medium text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
                >
                  <Download className="h-3.5 w-3.5 text-[#6B665E]" />
                  CSV
                </a>
                <button
                  type="button"
                  onClick={handleRefresh}
                  title="Refresh roster"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2DFD9] bg-white text-[#57534E] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Quiet Status Filters + Group Filter */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { key: 'all', label: `All (${rsvps.length})` },
                    { key: 'confirmed', label: `Confirmed (${stats.confirmedCount})` },
                    { key: 'checked_in', label: `Arrived (${stats.checkedInCount})` },
                    { key: 'waitlist', label: `Waitlist (${stats.waitlistTabCount})` },
                    ...(stats.pendingCount > 0
                      ? [{ key: 'pending' as const, label: `Pending (${stats.pendingCount})` }]
                      : []),
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setFilter(t.key)}
                    className={`h-7 rounded-md px-2.5 text-xs font-medium tabular-nums transition-colors ${
                      filter === t.key
                        ? 'bg-[#0A0A0A] text-white'
                        : 'text-[#57534E] hover:bg-[#EFECE6] hover:text-[#0A0A0A]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {availableGroups.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setGroupFilter('all')}
                    className={`h-7 rounded-md border px-2 text-xs font-medium transition-colors ${
                      groupFilter === 'all'
                        ? 'border-[#0A0A0A] bg-white text-[#0A0A0A]'
                        : 'border-transparent text-[#6B665E] hover:text-[#0A0A0A]'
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
                        className={`h-7 rounded-md border px-2 text-xs font-medium tabular-nums transition-colors ${
                          active
                            ? 'border-[#0A0A0A] bg-white text-[#0A0A0A]'
                            : 'border-[#E8E5DF] bg-white/70 text-[#57534E] hover:border-[#0A0A0A]'
                        }`}
                      >
                        {label} · {count}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Stripe-Style Hairline Attendee Table */}
          {filteredRsvps.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DFDCD5] bg-white/60 px-6 py-12 text-center">
              <p className="text-sm font-medium text-[#0A0A0A]">
                {rsvps.length === 0 ? 'No RSVPs yet' : 'No matching guests'}
              </p>
              <p className="mt-1 text-xs text-[#6B665E]">
                {rsvps.length === 0
                  ? 'Share your link above — guests appear here in real time.'
                  : 'Clear your search or try another filter.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#ECE9E2] overflow-hidden rounded-xl border border-[#E8E5DF] bg-white">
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
                    className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-[#FAF9F6]/60 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                          isCheckedIn
                            ? 'bg-emerald-600 text-white'
                            : isWaitlisted && queuePos
                              ? 'bg-[#0A0A0A] font-mono text-[11px] text-white'
                              : 'bg-[#F3F0EA] text-[#44403C]'
                        }`}
                      >
                        {isCheckedIn ? (
                          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                        ) : isWaitlisted && queuePos ? (
                          `#${queuePos}`
                        ) : (
                          rsvp.name.trim().charAt(0).toUpperCase()
                        )}
                      </span>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <p className="text-sm font-semibold text-[#0A0A0A]">{rsvp.name}</p>
                          <span className="font-mono text-[11px] text-[#8A847A]">
                            {rsvp.ticketCode}
                          </span>
                          {rsvp.groupLabel && (
                            <span className="rounded border border-[#E8E5DF] bg-[#FAF9F6] px-1.5 py-0.5 text-[11px] font-medium text-[#292524]">
                              {rsvp.groupLabel}
                            </span>
                          )}
                          {/* Host-only attendance reliability (never shown publicly) */}
                          {rsvp.reliability.tier === 'regular' && (
                            <span className="text-[11px] font-medium text-emerald-700">
                              · {rsvp.reliability.badgeLabel}
                            </span>
                          )}
                          {rsvp.reliability.tier === 'returning' && (
                            <span className="text-[11px] font-medium text-[#44403C]">
                              · {rsvp.reliability.badgeLabel}
                            </span>
                          )}
                          {rsvp.reliability.tier === 'flake' && (
                            <span className="text-[11px] font-medium text-amber-700">
                              · {rsvp.reliability.badgeLabel}
                            </span>
                          )}
                          {blockedEmails.has(rsvp.email.trim().toLowerCase()) && (
                            <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                              Blocked
                            </span>
                          )}
                          {rsvp.goingSolo && (
                            <span className="text-[11px] text-[#78736A]">· Solo</span>
                          )}
                        </div>

                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#6B665E]">
                          <span className="truncate">{rsvp.email}</span>
                          {rsvp.phone && <span>· {rsvp.phone}</span>}
                          <span className="text-[#8A847A]">
                            · Waiver ✓{rsvp.waiverSignedName ? ` (${rsvp.waiverSignedName})` : ''}
                          </span>
                          {!isConfirmed && (
                            <span
                              className={`font-medium ${
                                isOffered || isPending ? 'text-amber-700' : 'text-[#57534E]'
                              }`}
                            >
                              ·{' '}
                              {isOffered
                                ? 'Offered (15m hold)'
                                : isWaitlisted
                                  ? 'Waitlist'
                                  : isPending
                                    ? 'Pending payment'
                                    : rsvp.status.toLowerCase()}
                            </span>
                          )}
                          {isConfirmed && rsvp.amountCents > 0 && (
                            <span className="font-mono text-[11px] text-[#292524]">
                              · Paid {formatSgd(rsvp.amountCents)}
                            </span>
                          )}
                        </div>

                        {rsvp.emergencyContactName && rsvp.emergencyContactPhone && (
                          <p className="mt-0.5 text-[11px] text-[#78736A]">
                            ICE: <span className="text-[#44403C]">{rsvp.emergencyContactName}</span>{' '}
                            ({rsvp.emergencyContactPhone})
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5 pl-11 sm:pl-4">
                      {isConfirmed && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === rsvp.id}
                            onClick={() => handleToggleCheckIn(rsvp)}
                            className={`inline-flex h-8 min-w-[96px] items-center justify-center gap-1 rounded-lg px-3 text-xs font-medium transition-colors disabled:opacity-40 ${
                              isCheckedIn
                                ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : 'bg-[#0A0A0A] text-white hover:bg-[#262626]'
                            }`}
                          >
                            {isCheckedIn && <Check className="h-3.5 w-3.5" />}
                            {isCheckedIn ? 'Arrived' : 'Check in'}
                          </button>

                          {!isCheckedIn && (
                            <button
                              type="button"
                              disabled={busyId === rsvp.id}
                              onClick={() => handleReleaseSpot(rsvp)}
                              title="Cancel spot and promote next on waitlist"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2DFD9] bg-white text-[#78736A] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A] disabled:opacity-40"
                            >
                              <UserMinus className="h-3.5 w-3.5" />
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
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0A0A0A] px-3 text-xs font-medium text-white transition-colors hover:bg-[#262626] disabled:opacity-40"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            {priceCents > 0 ? 'Send offer' : 'Promote'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === rsvp.id}
                            onClick={() => handleReleaseSpot(rsvp)}
                            className="inline-flex h-8 items-center rounded-lg border border-[#E2DFD9] bg-white px-2.5 text-xs font-medium text-[#57534E] hover:border-[#0A0A0A] hover:text-[#0A0A0A] disabled:opacity-40"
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
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2DFD9] bg-white px-3 text-xs font-medium text-[#57534E] hover:border-[#0A0A0A] hover:text-[#0A0A0A] disabled:opacity-40"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                          Pass to next
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={blockBusyEmail === rsvp.email.trim().toLowerCase()}
                        onClick={() => handleToggleBlockAttendee(rsvp)}
                        title={
                          blockedEmails.has(rsvp.email.trim().toLowerCase())
                            ? 'Unblock attendee for future sessions'
                            : 'Block attendee from future sessions'
                        }
                        aria-label={
                          blockedEmails.has(rsvp.email.trim().toLowerCase())
                            ? `Unblock ${rsvp.name}`
                            : `Block ${rsvp.name}`
                        }
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors disabled:opacity-40 ${
                          blockedEmails.has(rsvp.email.trim().toLowerCase())
                            ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                            : 'border-[#E2DFD9] bg-white text-[#78736A] hover:border-red-300 hover:text-red-700'
                        }`}
                      >
                        <ShieldBan className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: BROADCAST (Email Blast + Weather Beacon + WhatsApp/Telegram) */}
      {activeTab === 'broadcast' && (
        <div className="mt-5 space-y-4">
          {/* 1-Click Email Blast to Attendees */}
          <form
            onSubmit={handleSendEmailBlast}
            className="rounded-xl border border-[#E8E5DF] bg-white p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#0A0A0A]">Email update to guests</h2>
                <p className="mt-0.5 text-xs text-[#6B665E]">
                  Sends straight to attendee inboxes with replies routed to your host email.
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-[#E8E5DF] bg-[#FAF9F6] p-0.5">
                {(
                  [
                    { id: 'confirmed', label: `Confirmed (${stats.confirmedCount})` },
                    { id: 'waitlist', label: `Waitlist (${stats.waitlistTabCount})` },
                    {
                      id: 'all',
                      label: `All (${stats.confirmedCount + stats.waitlistTabCount})`,
                    },
                  ] as const
                ).map((aud) => (
                  <button
                    key={aud.id}
                    type="button"
                    onClick={() => setBlastAudience(aud.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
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
                placeholder="Subject (e.g. Rain update — bag drop moved under bridge)"
                className="h-9 w-full rounded-lg border border-[#E2DFD9] bg-[#FAF9F6]/60 px-3 text-xs text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
              />
              <textarea
                rows={3}
                value={blastMessage}
                onChange={(e) => setBlastMessage(e.target.value)}
                maxLength={2000}
                placeholder="Write your update for guests…"
                className="w-full rounded-lg border border-[#E2DFD9] bg-[#FAF9F6]/60 p-3 text-xs leading-relaxed text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
              />
              <div className="flex items-center justify-end">
                <button
                  type="submit"
                  disabled={blastSending || !blastSubject.trim() || !blastMessage.trim()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#262626] disabled:opacity-50"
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

          <div className="rounded-xl border border-[#E8E5DF] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#0A0A0A]">Live weather &amp; status</h2>
                <p className="mt-0.5 text-xs text-[#6B665E]">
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
                placeholder="Optional note (e.g. Meet under covered gallery)"
                className="h-9 min-w-0 flex-1 rounded-lg border border-[#E2DFD9] bg-[#FAF9F6]/60 px-3 text-xs text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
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
                      className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors disabled:opacity-60 ${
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

          <div className="flex flex-col gap-3 rounded-xl border border-[#E8E5DF] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#0A0A0A]">
                WhatsApp &amp; Telegram blast
              </h2>
              <p className="mt-0.5 text-xs text-[#6B665E]">
                Pre-formatted invite with live remaining spots and your latest weather status.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyWhatsAppBlast}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#262626]"
            >
              {copiedBlast ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <MessageSquare className="h-3.5 w-3.5" />
              )}
              {copiedBlast ? 'Copied message' : 'Copy blast text'}
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: SHARE & EXPORT */}
      {activeTab === 'share' && (
        <div className="mt-5 divide-y divide-[#ECE9E2] overflow-hidden rounded-xl border border-[#E8E5DF] bg-white">
          <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#0A0A0A]">Public RSVP link</p>
              <p className="mt-0.5 truncate font-mono text-xs text-[#6B665E]">{publicPath}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3 text-xs font-medium text-white hover:bg-[#262626]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <Link
                href={publicPath}
                target="_blank"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2DFD9] bg-white px-3 text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A]"
              >
                Open
                <ArrowUpRight className="h-3.5 w-3.5 text-[#6B665E]" />
              </Link>
            </div>
          </div>

          <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[#0A0A0A]">IG Story share card (9:16)</p>
              <p className="mt-0.5 text-xs text-[#6B665E]">
                Auto-rendered vertical poster with your theme and live remaining spot count.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <a
                href={`/api/events/${slug}/story`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2DFD9] bg-white px-3 text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A]"
              >
                <ImageIcon className="h-3.5 w-3.5 text-[#6B665E]" />
                Preview
              </a>
              <a
                href={`/api/events/${slug}/story?download=1`}
                download={`${slug}-story.png`}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3 text-xs font-medium text-white hover:bg-[#262626]"
              >
                <Download className="h-3.5 w-3.5" />
                Download PNG
              </a>
            </div>
          </div>

          <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#0A0A0A]">
                Pacer / co-host door check-in link
              </p>
              <p className="mt-0.5 text-xs text-[#6B665E]">
                {doorToken
                  ? 'Active — anyone with this link can scan QR passes and check guests in (no edit access).'
                  : 'Generate a scoped check-in link to share with pacers or co-hosts — no login needed.'}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={doorLinkBusy}
                onClick={() => handleGenerateOrCopyDoorLink(false)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3 text-xs font-medium text-white hover:bg-[#262626] disabled:opacity-50"
              >
                {copiedDoorLink ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <KeyRound className="h-3.5 w-3.5" />
                )}
                {copiedDoorLink
                  ? 'Copied'
                  : doorToken
                    ? 'Copy door link'
                    : 'Create & copy link'}
              </button>
              {doorToken && (
                <>
                  <button
                    type="button"
                    disabled={doorLinkBusy}
                    onClick={() => handleGenerateOrCopyDoorLink(true)}
                    className="inline-flex h-8 items-center rounded-lg border border-[#E2DFD9] bg-white px-2.5 text-xs font-medium text-[#57534E] hover:border-[#0A0A0A] hover:text-[#0A0A0A] disabled:opacity-50"
                  >
                    Rotate
                  </button>
                  <button
                    type="button"
                    disabled={doorLinkBusy}
                    onClick={handleRevokeDoorLink}
                    className="inline-flex h-8 items-center rounded-lg border border-red-200 bg-white px-2.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    Revoke
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[#0A0A0A]">Attendee roster CSV</p>
              <p className="mt-0.5 text-xs text-[#6B665E]">
                Includes ticket codes, pace groups, digital waiver signatures &amp; IPs, ICE
                contacts, refunds, and check-in timestamps.
              </p>
            </div>
            <a
              href={`/api/host/events/${eventId}/export`}
              download={`${slug}-roster.csv`}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#E2DFD9] bg-white px-3 text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A]"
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
