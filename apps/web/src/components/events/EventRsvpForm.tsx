'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowRight, Check, ChevronDown, Clock, Lock, Mail, X } from 'lucide-react'
import { formatSgd, type EventGroupBucketStat } from '@/lib/hosted-events'
import { validateGuestSignup } from '@/lib/guest-signup'
import { EventCoverVisual } from './EventCoverVisual'

interface EventRsvpFormProps {
  slug: string
  title: string
  category: string
  coverImage: string | null
  dateLabel: string
  timeLabel: string
  priceCents: number
  waiverText: string
  isFull: boolean
  spotsLeft: number | null
  waitlistCount: number
  isCancelled: boolean
  groupBuckets?: EventGroupBucketStat[]
  requireEmergencyContact?: boolean
  cancelCutoffHours?: number | null
  defaultAttendee?: {
    name?: string | null
    email?: string | null
    phone?: string | null
  }
}

type Issue = ReturnType<typeof validateGuestSignup>

const primaryButton =
  'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full bg-[#F4EB7A] px-6 text-[15px] font-semibold leading-tight tracking-[-0.02em] text-black transition-colors hover:bg-[#EBE063] disabled:cursor-wait disabled:opacity-70'
const checkStyle = 'size-[19px] shrink-0 cursor-pointer rounded border-black/20 accent-[#171813]'

function GuestField({
  id,
  label,
  value,
  onChange,
  issue,
  type = 'text',
  autoComplete,
  placeholder,
  hint,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  issue: Issue
  type?: 'text' | 'email' | 'tel'
  autoComplete: string
  placeholder?: string
  hint?: string
}) {
  const invalid = issue?.field === id
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2">
        <label htmlFor={id} className="text-[13px] font-semibold tracking-[-0.01em]">
          {label}
        </label>
        {hint && (
          <span id={id + '-hint'} className="text-xs text-[#62635E]">
            {hint}
          </span>
        )}
      </div>
      <input
        id={id}
        type={type}
        required
        autoComplete={autoComplete}
        maxLength={type === 'tel' ? 40 : type === 'email' ? 255 : 160}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? 'signup-error' : hint ? id + '-hint' : undefined}
        className="h-12 w-full min-w-0 scroll-my-6 [@media(max-height:730px)]:h-11 rounded-xl border border-black/15 bg-white px-3.5 text-base text-[#131410] outline-none placeholder:text-[#777873] focus:border-black focus:ring-1 focus:ring-black aria-invalid:border-red-700 aria-invalid:ring-red-700 sm:text-[15px]"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {invalid && <IssueMessage message={issue.message} />}
    </div>
  )
}

function IssueMessage({ message }: { message: string }) {
  return (
    <p
      role="alert"
      id="signup-error"
      className="mt-1.5 text-[13px] font-medium leading-snug text-red-800"
    >
      {message}
    </p>
  )
}

function spotsLabel(n: number | null) {
  if (n === null) return 'Spots available'
  return n === 1 ? '1 spot left' : `${n} spots left`
}

export function EventRsvpForm({
  slug,
  title,
  category,
  coverImage,
  dateLabel,
  timeLabel,
  priceCents,
  waiverText,
  isFull,
  spotsLeft,
  waitlistCount,
  isCancelled,
  groupBuckets = [],
  requireEmergencyContact = false,
  cancelCutoffHours = null,
  defaultAttendee,
}: EventRsvpFormProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(defaultAttendee?.name ?? '')
  const [email, setEmail] = useState(defaultAttendee?.email ?? '')
  const [phone, setPhone] = useState(defaultAttendee?.phone ?? '')
  const [selectedGroup, setSelectedGroup] = useState(
    groupBuckets.length === 1 ? groupBuckets[0].label : '',
  )
  const [emergencyContactName, setEmergencyContactName] = useState('')
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('')
  const [goingSolo, setGoingSolo] = useState(false)
  const [waiverAccepted, setWaiverAccepted] = useState(false)
  const [signature, setSignature] = useState<string | null>(null)
  const [waiverExpanded, setWaiverExpanded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [recovery, setRecovery] = useState(false)
  const [issue, setIssue] = useState<Issue>(null)
  const [error, setError] = useState('')
  // A final spot can be taken while the sheet is open. Only that group changes to waitlist.
  const [filled, setFilled] = useState<string[]>([])
  const headingRef = useRef<HTMLHeadingElement>(null)
  const activeGroup = groupBuckets.find((group) => group.label === selectedGroup)
  const groupFull = (group: EventGroupBucketStat) =>
    isFull || group.isFull || filled.includes(group.label)
  const full =
    isFull || (groupBuckets.length > 0 ? groupBuckets.every(groupFull) : filled.includes(''))
  const waiting = full || Boolean(activeGroup && groupFull(activeGroup))
  const lineSize = activeGroup?.waitlistCount ?? waitlistCount
  const isPaid = priceCents > 0
  const price = formatSgd(priceCents)
  const signedName = (signature ?? name).trim()
  const availability = full ? 'Waitlist open' : spotsLabel(spotsLeft)
  const submitLabel = waiting
    ? 'Join waitlist'
    : isPaid
      ? `Continue to payment · ${price}`
      : 'Confirm my spot'

  if (isCancelled)
    return (
      <p role="status" className="mt-5 font-semibold">
        This session was cancelled
      </p>
    )

  function clearError() {
    setIssue(null)
    setError('')
  }

  function showIssue(issue: NonNullable<Issue>) {
    setIssue(issue)
    const target = document.getElementById(issue.field)
    target?.focus({ preventScroll: true })
    target?.scrollIntoView?.({ block: 'center' })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (busy || recovery) return
    clearError()
    const problem = validateGuestSignup({
      name,
      email,
      phone,
      selectedGroup: activeGroup?.label ?? '',
      groupRequired: groupBuckets.length > 0,
      emergencyContactName,
      emergencyContactPhone,
      requireEmergencyContact,
      waiverAccepted,
      waiverSignedName: signedName,
    })
    if (problem) {
      showIssue(problem)
      return
    }
    if (signedName.length < 2) {
      showIssue({ field: 'guest-signature', message: 'Type your full name to sign the waiver.' })
      return
    }

    setBusy(true)
    try {
      const response = await fetch(`/api/events/${encodeURIComponent(slug)}/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          groupLabel: activeGroup?.label,
          emergencyContactName: requireEmergencyContact ? emergencyContactName.trim() : undefined,
          emergencyContactPhone: requireEmergencyContact ? emergencyContactPhone.trim() : undefined,
          goingSolo,
          waiverAccepted,
          waiverSignedName: signedName,
          joinWaitlist: waiting,
        }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        if (response.status === 409 && result?.waitlistAvailable) {
          setFilled((current) => [...current, selectedGroup])
          setError(
            activeGroup
              ? 'The last spot in this group was taken. Choose another group or join the waitlist.'
              : 'The last spot was taken. You can still join the waitlist.',
          )
        } else {
          setError(result?.error || 'We couldn’t finish your sign-up. Please try again.')
        }
        setBusy(false)
        return
      }
      if (result?.recoveryRequired) {
        setRecovery(true)
        setBusy(false)
        return
      }
      if (result?.checkoutUrl) {
        window.location.assign(result.checkoutUrl)
        return
      }
      if (result?.ticketUrl) {
        router.push(result.ticketUrl)
        return
      }
      setError('We couldn’t verify your reservation. Check your email before trying again.')
      setBusy(false)
    } catch {
      setError('We lost the connection. Check your email before trying again.')
      setBusy(false)
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!busy) {
          setOpen(next)
          clearError()
        }
      }}
    >
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-black/10 bg-[#FAF9F6] px-[5%] pb-[max(14px,env(safe-area-inset-bottom))] pt-3.5 lg:static lg:mt-6 lg:p-0 lg:pt-5">
        <div className="mx-auto flex max-w-[592px] items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[22px] font-semibold leading-tight tracking-[-0.04em] lg:text-[26px]">
              {price}
            </p>
            <p className="mt-0.5 text-[13px] font-medium text-[#585953] lg:text-sm">
              {availability}
            </p>
          </div>
          <Dialog.Trigger
            className={`${primaryButton} min-w-[51%] max-[360px]:px-4 lg:min-w-[55%] lg:text-base`}
          >
            {full ? 'Join waitlist' : 'Join session'}{' '}
            <ArrowRight className="size-[18px]" aria-hidden />
          </Dialog.Trigger>
        </div>
      </div>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[3px]" />
        <Dialog.Content
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            headingRef.current?.focus()
          }}
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[95dvh] w-full max-w-[508px] flex-col overflow-hidden rounded-t-[28px] bg-[#FAF9F6] text-[#0A0A0A] shadow-2xl [overflow-wrap:anywhere] sm:bottom-auto sm:top-1/2 sm:max-h-[92dvh] sm:-translate-y-1/2 sm:rounded-[28px]"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-4 sm:px-7 sm:pt-5 [@media(max-height:730px)]:py-2">
            <Dialog.Title
              ref={headingRef}
              tabIndex={-1}
              className="text-[28px] font-semibold leading-tight tracking-[-0.05em] outline-none"
            >
              {recovery ? 'Check your email' : waiting ? 'Join the waitlist' : 'Your details'}
            </Dialog.Title>
            <Dialog.Close
              type="button"
              disabled={busy}
              aria-label="Close sign-up"
              className="-mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-black/5"
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">
            {title} · {dateLabel} · {timeLabel}
          </Dialog.Description>

          {recovery ? (
            <div className="overflow-y-auto px-5 pb-6 sm:px-7">
              <Mail className="mb-3 size-6" aria-hidden />
              <p role="status" className="text-[15px] leading-relaxed">
                We sent a private link to <strong>{email.trim()}</strong> for your existing
                reservation. Use that link to see your status or manage your spot.
              </p>
              <button
                type="button"
                onClick={() => {
                  setRecovery(false)
                  setWaiverAccepted(false)
                }}
                className="mt-4 min-h-11 text-sm font-medium underline underline-offset-4"
              >
                Use a different email
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-4 sm:px-7 [@media(max-height:730px)]:pb-2">
                <div className="flex items-center gap-3 border-b border-black/10 pb-4">
                  <div className="size-[58px] shrink-0 overflow-hidden rounded-xl bg-black/5">
                    <EventCoverVisual
                      coverImage={coverImage}
                      title={title}
                      category={category}
                      size="thumb"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-[16px] font-semibold leading-snug tracking-[-0.025em]">
                      {title}
                    </p>
                    <p className="mt-0.5 text-pretty text-[13px] leading-snug text-[#5C5D57]">
                      {dateLabel} · {timeLabel}
                    </p>
                  </div>
                </div>
                <fieldset
                  disabled={busy}
                  className="mt-4 flex min-w-0 flex-col gap-3.5 [@media(max-height:730px)]:gap-2"
                >
                  <legend className="sr-only">Guest information</legend>
                  {groupBuckets.length > 0 && (
                    <fieldset className="min-w-0">
                      <legend className="mb-2 text-sm font-semibold">Choose your group</legend>
                      <div className="grid grid-cols-2 gap-2">
                        {groupBuckets.map((group, i) => {
                          const selected = activeGroup?.label === group.label
                          return (
                            <label
                              key={group.label}
                              className={`relative flex min-w-0 cursor-pointer items-center justify-between gap-1 rounded-xl border p-3 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${selected ? 'border-black bg-white ring-1 ring-black' : 'border-black/15 bg-white'}`}
                            >
                              <input
                                id={i === 0 ? 'guest-group' : `guest-group-${i}`}
                                className="sr-only"
                                type="radio"
                                name="guest-group"
                                required
                                checked={selected}
                                value={group.label}
                                onChange={() => {
                                  setSelectedGroup(group.label)
                                  clearError()
                                }}
                                aria-describedby={
                                  issue?.field === 'guest-group' ? 'signup-error' : undefined
                                }
                              />
                              <span className="min-w-0">
                                <span className="block font-semibold">{group.label}</span>
                                <span className="text-xs text-[#565751]">
                                  {groupFull(group) ? 'Waitlist' : spotsLabel(group.spotsLeft)}
                                </span>
                              </span>
                              {selected && <Check className="size-4 shrink-0" aria-hidden />}
                            </label>
                          )
                        })}
                      </div>
                      {issue?.field === 'guest-group' && <IssueMessage message={issue.message} />}
                    </fieldset>
                  )}
                  {waiting && (
                    <p
                      role="status"
                      className="rounded-xl bg-[#EEEDE6] px-3.5 py-3 text-sm leading-snug text-[#40413D]"
                    >
                      {lineSize > 0 && (
                        <strong>
                          {lineSize === 1 ? '1 person is' : `${lineSize} people are`} waiting.{' '}
                        </strong>
                      )}
                      {isPaid
                        ? `No charge today. If a spot opens, we’ll email you a link to pay ${price}.`
                        : 'If a spot opens, we’ll automatically confirm your place and email your ticket.'}
                    </p>
                  )}
                  <GuestField
                    id="guest-name"
                    label="Full name"
                    hint="First name shown on session page"
                    value={name}
                    issue={issue}
                    autoComplete="name"
                    placeholder="Alex Tan"
                    onChange={(value) => {
                      setName(value)
                      setWaiverAccepted(false)
                      clearError()
                    }}
                  />
                  <GuestField
                    id="guest-email"
                    label={waiting ? 'Email for waitlist updates' : 'Email for your ticket'}
                    type="email"
                    value={email}
                    issue={issue}
                    autoComplete="email"
                    placeholder="alex@example.com"
                    onChange={(value) => {
                      setEmail(value)
                      clearError()
                    }}
                  />
                  <GuestField
                    id="guest-phone"
                    label="Mobile number"
                    type="tel"
                    value={phone}
                    issue={issue}
                    autoComplete="tel"
                    placeholder="+65 9123 4567"
                    onChange={(value) => {
                      setPhone(value)
                      clearError()
                    }}
                  />
                  {requireEmergencyContact && (
                    <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2">
                      <legend className="mb-2 text-sm font-semibold">Emergency contact</legend>
                      <GuestField
                        id="guest-emergency-name"
                        label="Contact name"
                        value={emergencyContactName}
                        issue={issue}
                        autoComplete="off"
                        onChange={(value) => {
                          setEmergencyContactName(value)
                          clearError()
                        }}
                      />
                      <GuestField
                        id="guest-emergency-phone"
                        label="Contact phone"
                        type="tel"
                        value={emergencyContactPhone}
                        issue={issue}
                        autoComplete="off"
                        onChange={(value) => {
                          setEmergencyContactPhone(value)
                          clearError()
                        }}
                      />
                    </fieldset>
                  )}
                  <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
                    <input
                      className={checkStyle}
                      type="checkbox"
                      checked={goingSolo}
                      onChange={(e) => setGoingSolo(e.target.checked)}
                    />
                    <span>
                      I’m coming solo <span className="text-[#62635E]">(optional)</span>
                    </span>
                  </label>

                  <div className="border-t border-black/10 pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        aria-expanded={waiverExpanded}
                        aria-controls="guest-waiver-text"
                        className="inline-flex min-h-8 items-center gap-1 text-[13px] font-medium underline underline-offset-4"
                        onClick={() => setWaiverExpanded(!waiverExpanded)}
                      >
                        {waiverExpanded ? 'Hide waiver' : 'Read liability waiver'}
                        <ChevronDown
                          className={`size-4 ${waiverExpanded ? 'rotate-180' : ''}`}
                          aria-hidden
                        />
                      </button>
                      <button
                        type="button"
                        className="min-h-8 text-[13px] font-medium text-[#5A5B56] hover:underline"
                        onClick={() => {
                          setSignature(signature === null ? name : null)
                          setWaiverAccepted(false)
                          clearError()
                        }}
                      >
                        {signature === null ? 'Edit signature' : 'Use full name'}
                      </button>
                    </div>
                    <p
                      id="guest-waiver-text"
                      hidden={!waiverExpanded}
                      className="mb-2 mt-1 whitespace-pre-line text-[13px] leading-relaxed text-[#555650]"
                    >
                      {waiverText}
                    </p>
                    {signature !== null && (
                      <div className="my-2">
                        <GuestField
                          id="guest-signature"
                          autoComplete="off"
                          label="Full name for signature"
                          value={signature}
                          issue={issue}
                          onChange={(value) => {
                            setSignature(value)
                            setWaiverAccepted(false)
                            clearError()
                          }}
                        />
                      </div>
                    )}
                    <label className="mt-1 flex min-h-9 cursor-pointer items-start gap-3 text-sm leading-relaxed">
                      <input
                        id="guest-waiver"
                        type="checkbox"
                        required
                        className={`${checkStyle} mt-0.5`}
                        checked={waiverAccepted}
                        aria-invalid={issue?.field === 'guest-waiver' || undefined}
                        aria-describedby={
                          issue?.field === 'guest-waiver' ? 'signup-error' : undefined
                        }
                        onChange={(e) => {
                          setWaiverAccepted(e.target.checked)
                          clearError()
                        }}
                      />
                      <span>
                        I agree to the liability waiver and sign{' '}
                        {signedName ? (
                          <span>
                            as <strong className="font-semibold">{signedName}</strong>.
                          </span>
                        ) : (
                          'with my full name.'
                        )}
                      </span>
                    </label>
                    {issue?.field === 'guest-waiver' && <IssueMessage message={issue.message} />}
                  </div>
                </fieldset>
                {cancelCutoffHours !== null && cancelCutoffHours > 0 && (
                  <p className="mt-2 text-[13px] leading-snug text-[#585953]">
                    Cancel at least {cancelCutoffHours} {cancelCutoffHours === 1 ? 'hour' : 'hours'}{' '}
                    before the session starts.
                  </p>
                )}
              </div>
              <div className="shrink-0 border-t border-black/10 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3.5 sm:px-7 sm:pb-5">
                {error && (
                  <p role="alert" className="mb-3 text-sm font-medium text-red-800">
                    {error}
                  </p>
                )}
                <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
                  {busy ? (
                    waiting ? (
                      'Joining waitlist…'
                    ) : isPaid ? (
                      'Opening checkout…'
                    ) : (
                      'Confirming…'
                    )
                  ) : (
                    <>
                      {waiting ? (
                        <Clock className="size-4" aria-hidden />
                      ) : isPaid ? (
                        <Lock className="size-4" aria-hidden />
                      ) : null}
                      {submitLabel}
                      {!isPaid && !waiting && <ArrowRight className="size-[18px]" aria-hidden />}
                    </>
                  )}
                </button>
                <p className="mt-2.5 text-center text-xs text-[#5B5C55]">
                  {waiting
                    ? 'Joining the waitlist doesn’t guarantee a spot.'
                    : isPaid
                      ? 'Pay by card or PayNow through Stripe.'
                      : 'Free · No account needed'}
                </p>
              </div>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
