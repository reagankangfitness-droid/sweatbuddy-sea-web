'use client'

import { useMemo, useState } from 'react'
import { Camera, Check, RefreshCw, Search, UserPlus, X } from 'lucide-react'
import { toast } from 'sonner'
import { QrScannerModal } from '@/components/host/QrScannerModal'

export interface DoorGuestItem {
  id: string
  ticketCode: string
  name: string
  groupLabel: string | null
  goingSolo: boolean
  checkedInAt: string | null
  emergencyContactName: string | null
  emergencyContactPhone: string | null
}

interface DoorCheckInClientProps {
  doorToken: string
  eventTitle: string
  dateLabel: string
  timeLabel: string
  locationName: string
  hostName: string
  waiverText: string
  requireEmergencyContact: boolean
  groupLabels: string[]
  initialGuests: DoorGuestItem[]
}

export function DoorCheckInClient({
  doorToken,
  eventTitle,
  dateLabel,
  timeLabel,
  locationName,
  hostName,
  waiverText,
  requireEmergencyContact,
  groupLabels,
  initialGuests,
}: DoorCheckInClientProps) {
  const [guests, setGuests] = useState<DoorGuestItem[]>(initialGuests)
  const [query, setQuery] = useState('')
  const [groupFilter, setGroupFilter] = useState('all')
  const [remainingOnly, setRemainingOnly] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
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

  const checkedInCount = useMemo(
    () => guests.filter((g) => Boolean(g.checkedInAt)).length,
    [guests],
  )
  const progressPct =
    guests.length > 0 ? Math.min(100, Math.round((checkedInCount / guests.length) * 100)) : 0

  const availableGroups = useMemo(() => {
    const set = new Set<string>(groupLabels)
    for (const g of guests) {
      if (g.groupLabel) set.add(g.groupLabel)
    }
    return Array.from(set)
  }, [groupLabels, guests])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return guests
      .filter((g) => (!remainingOnly ? true : !g.checkedInAt))
      .filter((g) =>
        groupFilter === 'all'
          ? true
          : (g.groupLabel ?? '').toLowerCase() === groupFilter.toLowerCase(),
      )
      .filter((g) =>
        !q
          ? true
          : g.name.toLowerCase().includes(q) ||
            g.ticketCode.toLowerCase().includes(q) ||
            (g.groupLabel ?? '').toLowerCase().includes(q),
      )
      .sort((a, b) => {
        if (Boolean(a.checkedInAt) !== Boolean(b.checkedInAt)) {
          return a.checkedInAt ? 1 : -1
        }
        return a.name.localeCompare(b.name)
      })
  }, [guests, query, remainingOnly, groupFilter])

  async function handleToggle(guest: DoorGuestItem) {
    if (busyId === guest.id) return
    const nextCheckedIn = !guest.checkedInAt
    const optimistic = nextCheckedIn ? new Date().toISOString() : null
    setBusyId(guest.id)
    setGuests((prev) =>
      prev.map((item) => (item.id === guest.id ? { ...item, checkedInAt: optimistic } : item)),
    )

    try {
      const res = await fetch(`/api/door/${doorToken}/checkin`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rsvpId: guest.id, checkedIn: nextCheckedIn }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        checkedInAt?: string | null
        error?: string
      }
      if (!res.ok) throw new Error(data.error || 'Could not update check-in.')

      setGuests((prev) =>
        prev.map((item) =>
          item.id === guest.id ? { ...item, checkedInAt: data.checkedInAt ?? null } : item,
        ),
      )
      toast.success(nextCheckedIn ? `Checked in ${guest.name}` : `Unchecked ${guest.name}`)
    } catch (err) {
      setGuests((prev) =>
        prev.map((item) =>
          item.id === guest.id ? { ...item, checkedInAt: guest.checkedInAt } : item,
        ),
      )
      toast.error(err instanceof Error ? err.message : 'Check-in failed.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleScanCode(ticketCode: string): Promise<{ ok: boolean; label: string }> {
    try {
      const res = await fetch(`/api/door/${doorToken}/checkin`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticketCode, checkedIn: true }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        rsvpId?: string
        name?: string
        groupLabel?: string | null
        alreadyCheckedIn?: boolean
        checkedInAt?: string | null
        error?: string
      }
      if (!res.ok || !data.rsvpId) {
        const msg = data.error || `Ticket ${ticketCode} not found.`
        toast.error(msg)
        return { ok: false, label: msg }
      }

      setGuests((prev) =>
        prev.map((item) =>
          item.id === data.rsvpId ? { ...item, checkedInAt: data.checkedInAt ?? null } : item,
        ),
      )

      const label = data.alreadyCheckedIn
        ? `${data.name} already checked in${data.groupLabel ? ` (${data.groupLabel})` : ''}`
        : `Checked in ${data.name}${data.groupLabel ? ` · ${data.groupLabel}` : ''}`
      toast.success(label)
      return { ok: true, label }
    } catch {
      const msg = 'Network error scanning ticket.'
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
      const res = await fetch(`/api/door/${doorToken}/walkin`, {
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
        guest?: DoorGuestItem
        error?: string
      }
      if (!res.ok || !data.guest) {
        setWalkInError(data.error || 'Could not add walk-in guest.')
        return
      }

      const added = data.guest
      setGuests((prev) => {
        const exists = prev.some((g) => g.id === added.id)
        return exists
          ? prev.map((g) => (g.id === added.id ? added : g))
          : [added, ...prev]
      })
      toast.success(
        data.alreadyRegistered
          ? `${added.name} was already registered — checked in!`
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
      setWalkInError('Network error adding walk-in.')
    } finally {
      setWalkInBusy(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-16 pt-5">
      {/* Dark High-Contrast Resy-Style Door Header */}
      <div className="rounded-2xl bg-[#0A0A0A] p-5 text-white shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-[#F4EB7A]">
              [ Door check-in · {hostName} ]
            </p>
            <h1 className="mt-1 truncate text-lg font-semibold tracking-[-0.02em]">
              {eventTitle}
            </h1>
            <p className="mt-0.5 truncate text-xs text-white/70">
              {dateLabel} · {timeLabel} · {locationName}
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            aria-label="Refresh list"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white hover:bg-white/20"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-4 flex items-end justify-between">
          <p className="text-2xl font-semibold tabular-nums tracking-[-0.02em]">
            {checkedInCount}{' '}
            <span className="text-sm font-normal text-white/60">/ {guests.length} arrived</span>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setWalkInOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Walk-in
            </button>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#F4EB7A] px-3 text-xs font-semibold text-[#0A0A0A] hover:bg-[#EBE063]"
            >
              <Camera className="h-3.5 w-3.5" />
              Scan QR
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

      {/* Sticky Search + Filters */}
      <div className="sticky top-0 z-20 space-y-2.5 bg-[#FAF9F6] pb-3 pt-4">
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
            onClick={() => setRemainingOnly((prev) => !prev)}
            className={`h-11 shrink-0 rounded-xl border px-3 text-xs font-medium transition-colors ${
              remainingOnly
                ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                : 'border-[#DFDCD5] bg-white text-[#44403C]'
            }`}
          >
            {remainingOnly ? 'Unchecked' : 'All'}
          </button>
        </div>

        {availableGroups.length > 0 && (
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setGroupFilter('all')}
              className={`h-8 shrink-0 rounded-lg px-2.5 text-xs font-medium ${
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
                  className={`h-8 shrink-0 rounded-lg px-2.5 text-xs font-medium ${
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

      {/* Full-row single-tap guest list */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DFDCD5] bg-white/70 px-6 py-12 text-center text-sm text-[#6B665E]">
          {guests.length === 0
            ? 'No confirmed guests yet.'
            : remainingOnly
              ? 'Everyone is checked in!'
              : 'No matching guests.'}
        </div>
      ) : (
        <div className="divide-y divide-[#ECE9E2] overflow-hidden rounded-xl border border-[#E8E5DF] bg-white">
          {filtered.map((guest) => {
            const isCheckedIn = Boolean(guest.checkedInAt)
            return (
              <button
                key={guest.id}
                type="button"
                disabled={busyId === guest.id}
                onClick={() => handleToggle(guest)}
                className={`flex min-h-[64px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors active:bg-[#F5F3EE] disabled:opacity-50 ${
                  isCheckedIn ? 'bg-[#FAF9F6]/80' : 'bg-white'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                      isCheckedIn
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-[#D6D3CD] bg-[#FAF9F6] text-[#44403C]'
                    }`}
                  >
                    {isCheckedIn ? (
                      <Check className="h-4 w-4 stroke-[2.5]" />
                    ) : (
                      guest.name.trim().charAt(0).toUpperCase()
                    )}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`truncate text-sm font-semibold ${
                        isCheckedIn ? 'text-[#78736A]' : 'text-[#0A0A0A]'
                      }`}
                    >
                      {guest.name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#78736A]">
                      <span className="font-mono">{guest.ticketCode}</span>
                      {guest.groupLabel ? ` · ${guest.groupLabel}` : ''}
                      {guest.goingSolo ? ' · Solo' : ''}
                    </p>
                    {guest.emergencyContactName && guest.emergencyContactPhone && (
                      <p className="mt-0.5 truncate text-[11px] text-[#8A847A]">
                        ICE: {guest.emergencyContactName} ({guest.emergencyContactPhone})
                      </p>
                    )}
                  </div>
                </div>

                <span
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium ${
                    isCheckedIn
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'border border-[#E2DFD9] bg-white text-[#0A0A0A]'
                  }`}
                >
                  {isCheckedIn ? 'Arrived' : 'Check in'}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {/* QR Scanner Modal */}
      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScanCode={handleScanCode}
      />

      {/* Walk-In Registration Modal */}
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
              Registers, records their waiver, and checks them in immediately.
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
                <p className="max-h-20 overflow-y-auto text-[11px] leading-relaxed text-[#57534E]">
                  {waiverText}
                </p>
                <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs font-medium text-[#0A0A0A]">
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
