'use client'

import {
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Check, ChevronDown, RefreshCw, ScanLine, Search, Undo2, UserPlus, X } from 'lucide-react'
import { toast } from 'sonner'
import { QrScannerModal } from './QrScannerModal'
import type { RosterRsvpItem } from './EventRosterClient'

interface ArrivalModeProps {
  eventId: string
  title: string
  rsvps: RosterRsvpItem[]
  availableGroups: string[]
  groupLabels: string[]
  waiverText: string
  requireEmergencyContact: boolean
  busyId: string | null
  refreshing: boolean
  onRefresh: () => void
  onCheckIn: (guest: RosterRsvpItem) => void
  onScanCode: (ticketCode: string) => Promise<{ ok: boolean; label: string }>
  onRsvpsChange: Dispatch<SetStateAction<RosterRsvpItem[]>>
  onExit: () => void
}

const primary =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#F4EB7A] px-5 text-[15px] font-semibold tracking-[-0.015em] text-[#10110F] transition-colors hover:bg-[#FFF692] disabled:opacity-60'
const secondary =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/25 px-4 text-[15px] font-medium transition-colors hover:bg-white/10 disabled:opacity-60'
const shell = 'mx-auto w-full max-w-[860px] px-[5%] sm:px-8'
const field =
  'mt-1.5 block h-12 w-full min-w-0 rounded-xl border border-black/15 bg-white px-3.5 text-base font-normal text-[#10110F] focus:border-black focus:outline-none focus:ring-1 focus:ring-black'

function initials(name: string) {
  const words = name.trim().split(/\s+/)
  const first = words[0].charAt(0)
  return (first + (words.length > 1 ? words[words.length - 1].charAt(0) : '')).toUpperCase()
}

export function ArrivalMode({
  eventId,
  title,
  rsvps,
  availableGroups,
  groupLabels,
  waiverText,
  requireEmergencyContact,
  busyId,
  refreshing,
  onRefresh,
  onCheckIn,
  onScanCode,
  onRsvpsChange,
  onExit,
}: ArrivalModeProps) {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('')
  const [remainingOnly, setRemainingOnly] = useState(false)
  const [scannerOpen, setScannerOpen] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const scanButton = useRef<HTMLButtonElement>(null)
  const selectedGroup = availableGroups.includes(group) ? group : ''
  const confirmed = useMemo(
    () =>
      rsvps.filter(
        (guest) =>
          guest.status === 'CONFIRMED' &&
          (!selectedGroup || guest.groupLabel?.toLowerCase() === selectedGroup.toLowerCase()),
      ),
    [rsvps, selectedGroup],
  )
  const arrived = confirmed.filter((guest) => guest.checkedInAt).length
  const remaining = confirmed.length - arrived
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase()
    return confirmed
      .filter((guest) => {
        if (remainingOnly && guest.checkedInAt) return false
        return (
          !term ||
          [guest.name, guest.ticketCode, guest.groupLabel].some((value) =>
            value?.toLowerCase().includes(term),
          )
        )
      })
      .sort(
        (a, b) =>
          Number(Boolean(a.checkedInAt)) - Number(Boolean(b.checkedInAt)) ||
          a.name.localeCompare(b.name),
      )
  }, [confirmed, remainingOnly, query])

  function clearFilters() {
    setQuery('')
    setGroup('')
    setRemainingOnly(false)
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onExit()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[59] bg-[#10110F]" />
        <Dialog.Content
          className="fixed inset-0 z-[60] h-dvh overflow-y-auto overscroll-contain bg-[#10110F] pb-[max(2rem,env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] text-white outline-none [overflow-wrap:anywhere]"
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            heading.current?.focus()
          }}
        >
          <div className={shell}>
            <div className="flex items-center justify-between gap-3 border-b border-white/15 py-2.5 sm:py-4">
              <div className="min-w-0">
                <Dialog.Title
                  ref={heading}
                  tabIndex={-1}
                  className="text-[24px] font-semibold leading-tight tracking-[-0.045em] outline-none sm:text-[30px]"
                >
                  Check-in
                </Dialog.Title>
                <Dialog.Description className="mt-0.5 line-clamp-2 text-[14px] text-white/70 sm:text-[15px]">
                  {title}
                  {selectedGroup && ` · ${selectedGroup}`}
                </Dialog.Description>
              </div>
              <button
                type="button"
                aria-label="Refresh arrivals"
                title="Refresh arrivals"
                disabled={!!busyId || refreshing}
                onClick={onRefresh}
                className="ml-auto inline-flex size-11 shrink-0 items-center justify-center rounded-full text-white/85 hover:bg-white/10 disabled:opacity-60"
              >
                <RefreshCw
                  className={`size-[18px] ${refreshing ? 'animate-spin' : ''}`}
                  aria-hidden
                />
              </button>
              <Dialog.Close
                aria-label="Exit check-in"
                className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-2.5 text-sm font-medium hover:bg-white/10"
              >
                Exit <X className="size-[18px]" aria-hidden />
              </Dialog.Close>
            </div>
            <div className="flex flex-col gap-5 pt-5 sm:flex-row sm:items-center sm:gap-10 sm:pt-7">
              <div className="flex-1">
                <div
                  role="status"
                  aria-atomic="true"
                  className="flex items-baseline gap-2.5 leading-none"
                >
                  <span className="text-[38px] font-semibold tabular-nums tracking-[-0.055em] text-[#F4EB7A] sm:text-[46px]">
                    {arrived}
                  </span>
                  <span className="text-[17px] font-medium tracking-[-0.025em] text-white/80">
                    of {confirmed.length} checked in
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Guest arrivals"
                  aria-valuenow={arrived}
                  aria-valuemin={0}
                  aria-valuemax={confirmed.length || 1}
                  aria-valuetext={`${arrived} of ${confirmed.length} checked in`}
                  className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15"
                >
                  <div
                    className="h-full rounded-full bg-[#F4EB7A] transition-[width] motion-reduce:transition-none"
                    style={{
                      width: `${confirmed.length ? (100 * arrived) / confirmed.length : 0}%`,
                    }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:w-[320px]">
                <WalkInDialog
                  eventId={eventId}
                  groupLabels={groupLabels.length ? groupLabels : availableGroups}
                  selectedGroup={selectedGroup}
                  requireEmergencyContact={requireEmergencyContact}
                  waiverText={waiverText}
                  onRsvpsChange={onRsvpsChange}
                />
                <button
                  ref={scanButton}
                  type="button"
                  aria-haspopup="dialog"
                  className={primary}
                  onClick={() => {
                    toast.dismiss('roster-check-in')
                    setScannerOpen(true)
                  }}
                >
                  <ScanLine className="size-5" aria-hidden /> Scan QR
                </button>
              </div>
            </div>
          </div>

          <div className="sticky top-0 z-10 bg-[#10110F]">
            <div className={shell}>
              <div className="border-b border-white/15 pb-3 pt-4 sm:flex sm:items-center sm:gap-3 sm:py-5">
                <div className="relative min-w-0 flex-1">
                  <Search
                    className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-white/60"
                    aria-hidden
                  />
                  <input
                    ref={search}
                    type="search"
                    autoComplete="off"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    aria-label="Search by name, group or ticket code"
                    placeholder="Name or ticket code"
                    className="h-12 w-full rounded-2xl border border-white/15 bg-[#212320] pl-11 pr-11 text-base text-white outline-none placeholder:text-white/60 focus:border-[#F4EB7A] [&::-webkit-search-cancel-button]:appearance-none"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      className="absolute right-0 top-0 inline-flex size-12 items-center justify-center rounded-full hover:bg-white/10"
                      onClick={() => {
                        setQuery('')
                        search.current?.focus()
                      }}
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  )}
                </div>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 sm:mt-0 sm:flex-nowrap">
                  <div
                    role="group"
                    aria-label="Arrival filter"
                    className="inline-flex shrink-0 gap-0.5 rounded-full bg-[#252724] p-0.5 text-[13px] font-medium"
                  >
                    {[
                      { label: 'All', only: false, count: confirmed.length },
                      { label: 'Remaining', only: true, count: remaining },
                    ].map(({ label, only, count }) => (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={only === remainingOnly}
                        onClick={() => setRemainingOnly(only)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-white/80 transition-colors hover:text-white aria-pressed:bg-[#FAF9F6] aria-pressed:text-black"
                      >
                        {label} <span className="tabular-nums opacity-75">{count}</span>
                      </button>
                    ))}
                  </div>
                  {availableGroups.length > 0 && (
                    <div className="relative min-w-0 max-w-[140px] flex-1 sm:w-[128px] sm:flex-none">
                      <select
                        aria-label="Filter by group"
                        value={selectedGroup}
                        onChange={(e) => setGroup(e.target.value)}
                        className="h-11 w-full min-w-0 appearance-none truncate rounded-full border border-white/20 bg-[#10110F] pl-3 pr-7 text-[13px] font-medium text-white focus:border-[#F4EB7A]"
                      >
                        <option value="">All groups</option>
                        {availableGroups.map((label) => (
                          <option value={label} key={label}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2"
                        aria-hidden
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className={shell}>
            {matches.length === 0 ? (
              <div className="px-4 py-12 text-center text-white/70">
                <p role="status" className="font-medium text-white">
                  {!confirmed.length
                    ? selectedGroup
                      ? 'No confirmed guests in this group'
                      : 'No confirmed guests yet'
                    : remainingOnly && !remaining
                      ? 'Everyone is checked in!'
                      : 'No matching guests'}
                </p>
                {(confirmed.length > 0 || selectedGroup) && (
                  <button
                    type="button"
                    className="mt-2 min-h-11 text-sm font-medium text-[#F4EB7A] underline underline-offset-4"
                    onClick={clearFilters}
                  >
                    Show all guests
                  </button>
                )}
              </div>
            ) : (
              <ul aria-label="Confirmed guests" className="divide-y divide-white/10">
                {matches.map((guest) => {
                  const checked = Boolean(guest.checkedInAt)
                  return (
                    <li key={guest.id}>
                      <button
                        type="button"
                        aria-label={`${checked ? 'Undo check-in for' : 'Check in'} ${guest.name}, ${guest.ticketCode}`}
                        disabled={busyId === guest.id}
                        onClick={() => onCheckIn(guest)}
                        className="flex min-h-[74px] w-full scroll-mt-36 items-center justify-between gap-2 rounded-xl py-3 text-left transition-colors hover:bg-white/5 focus-visible:outline-[#F4EB7A] active:bg-white/10 disabled:opacity-50 sm:min-h-20 sm:gap-4 sm:px-2"
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <span
                            aria-hidden
                            className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold sm:size-11 ${checked ? 'bg-[#F4EB7A] text-[#10110F]' : 'bg-[#2D302A] text-white/90'}`}
                          >
                            {checked ? (
                              <Check className="size-[19px] stroke-[2.5]" />
                            ) : (
                              initials(guest.name)
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-base font-semibold leading-snug tracking-[-0.02em] sm:text-[17px]">
                              {guest.name}
                            </span>
                            <span className="mt-0.5 block text-[13px] leading-snug text-white/65">
                              {guest.ticketCode}
                              {guest.groupLabel && ` · ${guest.groupLabel}`}
                              {guest.goingSolo ? ' · Solo' : ''}
                            </span>
                          </span>
                        </span>
                        <span
                          className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold sm:px-4 sm:text-sm ${checked ? 'border-transparent text-white/75' : 'border-white/35 text-white'}`}
                        >
                          {busyId === guest.id ? (
                            'Saving…'
                          ) : checked ? (
                            <>
                              <Undo2 className="size-3.5" aria-hidden />
                              Undo
                            </>
                          ) : (
                            'Check in'
                          )}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
          <QrScannerModal
            open={scannerOpen}
            onClose={() => {
              setScannerOpen(false)
              scanButton.current?.focus()
            }}
            onScanCode={onScanCode}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

type WalkInProps = Pick<
  ArrivalModeProps,
  'eventId' | 'groupLabels' | 'waiverText' | 'requireEmergencyContact' | 'onRsvpsChange'
> & { selectedGroup: string }

function WalkInDialog({
  eventId,
  groupLabels,
  selectedGroup,
  waiverText,
  requireEmergencyContact,
  onRsvpsChange,
}: WalkInProps) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const errorRef = useRef<HTMLParagraphElement>(null)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = new FormData(e.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    const name = value('name')
    const email = value('email')
    const emergencyContactName = value('emergencyContactName')
    const emergencyContactPhone = value('emergencyContactPhone')
    const fail = (message: string) => {
      setError(message)
      requestAnimationFrame(() => errorRef.current?.focus())
    }
    if (name.length < 2 || !email) return fail('Enter the guest’s full name and email address.')
    if (
      requireEmergencyContact &&
      (emergencyContactName.length < 2 || emergencyContactPhone.length < 6)
    )
      return fail('Enter an emergency contact name and phone number.')
    if (!form.has('waiverAccepted'))
      return fail('The guest must accept the liability waiver before check-in.')

    setError('')
    setBusy(true)
    try {
      const response = await fetch(`/api/host/events/${encodeURIComponent(eventId)}/walkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          phone: value('phone') || undefined,
          groupLabel: value('groupLabel') || undefined,
          emergencyContactName: emergencyContactName || undefined,
          emergencyContactPhone: emergencyContactPhone || undefined,
          waiverAccepted: true,
        }),
      })
      const result = (await response.json()) as {
        rsvp?: Omit<RosterRsvpItem, 'reliability'>
        alreadyRegistered?: boolean
        error?: string
      }
      if (!response.ok || !result.rsvp)
        return fail(result.error || 'Couldn’t add this walk-in. Check the details and try again.')
      const added = result.rsvp
      onRsvpsChange((current) => {
        const existing = current.find((guest) => guest.id === added.id)
        if (existing)
          return current.map((guest) => (guest.id === added.id ? { ...guest, ...added } : guest))
        const entry: RosterRsvpItem = {
          ...added,
          reliability: {
            attendedCount: 0,
            noShowCount: 0,
            tier: 'first_timer',
            badgeLabel: 'First-timer',
          },
        }
        // The walk-in endpoint cancels any open holds or waitlist entries for the same email.
        const updated = current.map((guest) =>
          guest.email.trim().toLowerCase() === added.email.trim().toLowerCase() &&
          ['WAITLISTED', 'OFFERED', 'PENDING_PAYMENT'].includes(guest.status)
            ? { ...guest, status: 'CANCELLED', cancelledAt: added.checkedInAt, expiresAt: null }
            : guest,
        )
        return [entry, ...updated]
      })
      toast.success(
        result.alreadyRegistered
          ? `Checked in ${added.name} from the guest list`
          : `Added and checked in ${added.name}`,
      )
      setOpen(false)
    } catch {
      fail('Couldn’t reach the server. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!busy) {
          setError('')
          setOpen(next)
        }
      }}
    >
      <Dialog.Trigger className={secondary}>
        <UserPlus className="size-[18px]" aria-hidden />
        Walk-in
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm" />
        <Dialog.Content
          className="fixed inset-x-0 bottom-0 z-[71] mx-auto flex max-h-[95dvh] w-full max-w-[506px] flex-col overflow-hidden rounded-t-[28px] bg-[#FAF9F6] px-5 text-[#10110F] shadow-2xl sm:bottom-auto sm:top-1/2 sm:max-h-[92dvh] sm:-translate-y-1/2 sm:rounded-[28px] sm:px-7"
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            document.getElementById('walk-in-title')?.focus()
          }}
        >
          <div className="flex items-center justify-between gap-2 pt-4">
            <Dialog.Title className="text-[26px] font-semibold leading-tight tracking-[-0.045em]">
              <span id="walk-in-title" tabIndex={-1} className="outline-none">
                Add a walk-in
              </span>
            </Dialog.Title>
            <Dialog.Close
              aria-label="Close walk-in form"
              disabled={busy}
              className="-mr-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-black/5"
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="mt-1 text-sm leading-snug text-[#585953]">
            This checks the guest in immediately. No payment is collected.
          </Dialog.Description>
          <form onSubmit={submit} className="mt-4 flex min-h-0 flex-col">
            <div className="-mx-1 min-h-0 overflow-y-auto overscroll-contain px-1 pb-4 pt-0.5">
              <fieldset disabled={busy} className="grid min-w-0 gap-3.5 text-[13px] font-semibold">
                <label>
                  Full name
                  <input
                    name="name"
                    autoComplete="off"
                    required
                    minLength={2}
                    maxLength={160}
                    className={field}
                  />
                </label>
                <label>
                  Email address
                  <input
                    type="email"
                    name="email"
                    autoComplete="off"
                    required
                    maxLength={255}
                    className={field}
                  />
                </label>
                <label>
                  Mobile number (optional)
                  <input
                    type="tel"
                    name="phone"
                    autoComplete="off"
                    maxLength={40}
                    className={field}
                  />
                </label>
                {groupLabels.length > 0 && (
                  <label>
                    Group
                    <select
                      name="groupLabel"
                      defaultValue={
                        groupLabels.includes(selectedGroup) ? selectedGroup : groupLabels[0]
                      }
                      className={field}
                    >
                      {groupLabels.map((label) => (
                        <option key={label} value={label}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="min-w-0">
                    Emergency contact name{!requireEmergencyContact && ' (optional)'}
                    <input
                      name="emergencyContactName"
                      autoComplete="off"
                      maxLength={160}
                      minLength={requireEmergencyContact ? 2 : undefined}
                      required={requireEmergencyContact}
                      className={field}
                    />
                  </label>
                  <label className="min-w-0">
                    Emergency contact phone{!requireEmergencyContact && ' (optional)'}
                    <input
                      type="tel"
                      name="emergencyContactPhone"
                      autoComplete="off"
                      maxLength={40}
                      minLength={requireEmergencyContact ? 6 : undefined}
                      required={requireEmergencyContact}
                      className={field}
                    />
                  </label>
                </div>
                <div className="border-t border-black/10 pt-3">
                  {waiverText && (
                    <details className="mb-2 font-normal">
                      <summary className="cursor-pointer py-1 font-medium underline underline-offset-4">
                        Read liability waiver
                      </summary>
                      <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-[#585953] [overflow-wrap:anywhere]">
                        {waiverText}
                      </p>
                    </details>
                  )}
                  <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm font-medium">
                    <input
                      name="waiverAccepted"
                      type="checkbox"
                      required
                      className="size-[19px] shrink-0 accent-[#171813]"
                    />
                    The guest accepts the liability waiver
                  </label>
                </div>
              </fieldset>
            </div>
            <div className="border-t border-black/10 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3.5">
              {error && (
                <p
                  role="alert"
                  ref={errorRef}
                  tabIndex={-1}
                  className="mb-3 text-sm font-medium text-red-800 outline-none"
                >
                  {error}
                </p>
              )}
              <button type="submit" disabled={busy} className={`${primary} w-full`}>
                {busy ? 'Checking in…' : 'Register and check in'}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
