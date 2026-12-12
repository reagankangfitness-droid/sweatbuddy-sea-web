'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Activity,
  ArrowUpRight,
  AtSign,
  Check,
  Copy,
  ExternalLink,
  Pencil,
  Plus,
  QrCode,
  ShieldBan,
  ThumbsUp,
} from 'lucide-react'
import { toast } from 'sonner'
import { formatSgEventDateTime, formatSgd } from '@/lib/hosted-events'
import type { HostTrustSummary } from '@/lib/host-trust-shared'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import { DuplicateEventButton } from '@/components/host/DuplicateEventButton'
import { HostSignOutButton } from '@/components/host/HostSignOutButton'
import { VerifiedHostBadge } from '@/components/trust/VerifiedHostBadge'

export interface AccountProfileData {
  id: string
  email: string
  name: string | null
  clubName: string | null
  handle: string | null
  bio: string | null
  instagram: string | null
  stravaUrl?: string | null
  homeArea: string | null
  phone: string | null
  isVerified?: boolean
  stripeAccountId?: string | null
  stripeChargesEnabled?: boolean
}

export interface BlockedAttendeeItem {
  id: string
  email: string
  name: string | null
  reason: string | null
  createdAt: string
}

export interface MyTicketItem {
  id: string
  ticketCode: string
  status: string
  amountCents: number
  goingSolo: boolean
  expiresAt: string | null
  checkedInAt: string | null
  hasFeedback?: boolean
  event: {
    id: string
    slug: string
    title: string
    category: string
    startsAt: string
    endsAt: string | null
    locationName: string
    coverImage: string | null
    status: string
    hostName: string
  }
}

export interface MyHostedItem {
  id: string
  slug: string
  title: string
  category: string
  startsAt: string
  endsAt: string | null
  locationName: string
  coverImage: string | null
  listedOnMap: boolean
  capacity: number | null
  priceCents: number
  status: string
  confirmedCount: number
  checkedInCount: number
  waitlistCount: number
}

interface AccountHubClientProps {
  initialProfile: AccountProfileData
  hostTrust?: HostTrustSummary | null
  initialBlockedAttendees?: BlockedAttendeeItem[]
  tickets: MyTicketItem[]
  hostedEvents: MyHostedItem[]
  initialTab: 'going' | 'hosting' | 'profile'
}

const SG_HOME_AREAS = [
  'Marina Bay',
  'East Coast',
  'Kallang',
  'CBD / River',
  'Central / Orchard',
  'MacRitchie / Bishan',
  'West',
  'North-East',
  'Sentosa',
]

export function AccountHubClient({
  initialProfile,
  hostTrust = null,
  initialBlockedAttendees = [],
  tickets,
  hostedEvents,
  initialTab,
}: AccountHubClientProps) {
  const router = useRouter()
  const [tab, setTab] = useState<'going' | 'hosting' | 'profile'>(initialTab)
  const [profile, setProfile] = useState<AccountProfileData>(initialProfile)
  const [blockedList, setBlockedList] = useState<BlockedAttendeeItem[]>(initialBlockedAttendees)
  const [unblockingEmail, setUnblockingEmail] = useState<string | null>(null)

  const [name, setName] = useState(initialProfile.name ?? '')
  const [clubName, setClubName] = useState(initialProfile.clubName ?? '')
  const [handle, setHandle] = useState(initialProfile.handle ?? '')
  const [bio, setBio] = useState(initialProfile.bio ?? '')
  const [instagram, setInstagram] = useState(initialProfile.instagram ?? '')
  const [stravaUrl, setStravaUrl] = useState(initialProfile.stravaUrl ?? '')
  const [homeArea, setHomeArea] = useState(initialProfile.homeArea ?? '')
  const [phone, setPhone] = useState(initialProfile.phone ?? '')
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [copiedPublicLink, setCopiedPublicLink] = useState(false)
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null)
  const [stripeBusy, setStripeBusy] = useState(false)
  const [stripeConnected, setStripeConnected] = useState(
    Boolean(initialProfile.stripeAccountId && initialProfile.stripeChargesEnabled),
  )
  const [stripePending, setStripePending] = useState(
    Boolean(initialProfile.stripeAccountId && !initialProfile.stripeChargesEnabled),
  )

  const [nowMs] = useState(() => Date.now())
  const upcomingTickets = tickets.filter(
    (t) => new Date(t.event.startsAt).getTime() >= nowMs - 3 * 60 * 60 * 1000,
  )
  const pastTickets = tickets.filter(
    (t) => new Date(t.event.startsAt).getTime() < nowMs - 3 * 60 * 60 * 1000,
  )

  const upcomingHosted = hostedEvents.filter(
    (e) => new Date(e.startsAt).getTime() >= nowMs - 3 * 60 * 60 * 1000,
  )
  const pastHosted = hostedEvents.filter(
    (e) => new Date(e.startsAt).getTime() < nowMs - 3 * 60 * 60 * 1000,
  )

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault()
    setProfileError(null)
    setSavingProfile(true)
    try {
      const response = await fetch('/api/account/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          clubName,
          handle,
          bio,
          instagram,
          stravaUrl,
          homeArea,
          phone,
        }),
      })
      const data = (await response.json()) as {
        ok?: boolean
        error?: string
        account?: AccountProfileData
      }
      if (!response.ok || !data.account) {
        setProfileError(data.error || 'Could not save profile.')
        return
      }
      setProfile(data.account)
      setHandle(data.account.handle ?? '')
      setInstagram(data.account.instagram ?? '')
      setStravaUrl(data.account.stravaUrl ?? '')
      toast.success('Profile updated')
      router.refresh()
    } catch {
      setProfileError('Network error while saving profile.')
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleUnblockAttendee(email: string) {
    setUnblockingEmail(email)
    try {
      const response = await fetch('/api/host/blocks', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      if (!response.ok) {
        toast.error('Could not unblock attendee right now.')
        return
      }
      setBlockedList((prev) => prev.filter((item) => item.email !== email))
      toast.success('Attendee unblocked')
    } catch {
      toast.error('Network error while unblocking.')
    } finally {
      setUnblockingEmail(null)
    }
  }

  async function handleCopyPublicCalendar() {
    if (!profile.handle) return
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/h/${profile.handle}`
        : `/h/${profile.handle}`
    try {
      await navigator.clipboard.writeText(url)
      setCopiedPublicLink(true)
      toast.success('Public link copied')
      setTimeout(() => setCopiedPublicLink(false), 1800)
    } catch {
      toast.error('Could not copy automatically.')
    }
  }

  async function handleCopyEventLink(slug: string) {
    const url =
      typeof window !== 'undefined' ? `${window.location.origin}/e/${slug}` : `/e/${slug}`
    try {
      await navigator.clipboard.writeText(url)
      setCopiedSlug(slug)
      toast.success('Event link copied')
      setTimeout(() => setCopiedSlug(null), 1800)
    } catch {
      toast.error('Could not copy automatically.')
    }
  }

  async function handleConnectStripe() {
    if (stripeBusy) return
    setStripeBusy(true)
    try {
      const response = await fetch('/api/host/stripe/connect', { method: 'POST' })
      const data = (await response.json()) as {
        ok?: boolean
        url?: string
        chargesEnabled?: boolean
        error?: string
      }
      if (!response.ok || !data.url) {
        toast.error(data.error || 'Could not start Stripe payout setup.')
        return
      }
      if (data.chargesEnabled) {
        setStripeConnected(true)
        setStripePending(false)
      } else {
        setStripePending(true)
      }
      window.location.href = data.url
    } catch {
      toast.error('Network error connecting Stripe.')
    } finally {
      setStripeBusy(false)
    }
  }

  async function handleRefreshStripeStatus() {
    if (stripeBusy) return
    setStripeBusy(true)
    try {
      const response = await fetch('/api/host/stripe/status')
      const data = (await response.json()) as {
        hasAccount?: boolean
        chargesEnabled?: boolean
      }
      if (response.ok) {
        setStripeConnected(Boolean(data.chargesEnabled))
        setStripePending(Boolean(data.hasAccount && !data.chargesEnabled))
        toast.success(
          data.chargesEnabled ? 'Stripe payouts active' : 'Onboarding still pending in Stripe',
        )
      }
    } catch {
      toast.error('Could not check Stripe status.')
    } finally {
      setStripeBusy(false)
    }
  }

  const displayName = profile.clubName || profile.name || profile.email.split('@')[0]
  const initials = displayName.trim().slice(0, 2).toUpperCase() || 'SB'

  return (
    <div>
      {/* Quiet Editorial Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0A0A0A] text-sm font-semibold tracking-tight text-white">
            {initials}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-[-0.025em] text-[#0A0A0A] sm:text-2xl">
              {displayName}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#6B665E]">
              <span>{profile.email}</span>
              {profile.handle && (
                <>
                  <span>·</span>
                  <Link
                    href={`/h/${profile.handle}`}
                    className="inline-flex items-center gap-0.5 font-mono text-[#0A0A0A] hover:underline underline-offset-4"
                  >
                    /h/{profile.handle}
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/host/new"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#262626]"
          >
            <Plus className="h-3.5 w-3.5" />
            New event
          </Link>
          {profile.handle && (
            <button
              type="button"
              onClick={handleCopyPublicCalendar}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2DFD9] bg-white px-3 text-xs font-medium text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
            >
              {copiedPublicLink ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#6B665E]" />
              )}
              {copiedPublicLink ? 'Copied' : 'Share /h/'}
            </button>
          )}
          <HostSignOutButton />
        </div>
      </div>

      {/* Luma-Style Underline Tab Bar */}
      <div className="mt-7 flex items-center gap-6 border-b border-[#E8E5DF]">
        {(
          [
            { id: 'going', label: 'Passes', count: upcomingTickets.length },
            { id: 'hosting', label: 'Hosting', count: hostedEvents.length },
            { id: 'profile', label: 'Profile', count: null },
          ] as const
        ).map((item) => {
          const active = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative pb-3 text-sm font-medium transition-colors ${
                active ? 'text-[#0A0A0A]' : 'text-[#78736A] hover:text-[#0A0A0A]'
              }`}
            >
              <span>{item.label}</span>
              {item.count !== null && (
                <span className="ml-1.5 font-mono text-xs tabular-nums text-[#8A847A]">
                  {item.count}
                </span>
              )}
              {active && (
                <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-[#0A0A0A]" />
              )}
            </button>
          )
        })}
      </div>

      {/* TAB 1: PASSES */}
      {tab === 'going' && (
        <div className="mt-6 space-y-6">
          {upcomingTickets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DFDCD5] bg-white/60 px-6 py-12 text-center">
              <p className="text-sm font-medium text-[#0A0A0A]">No upcoming passes</p>
              <p className="mx-auto mt-1 max-w-sm text-xs text-[#6B665E]">
                Sessions you RSVP to with {profile.email} will show up here with instant QR entry.
              </p>
              <Link
                href="/"
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-4 text-xs font-medium text-white hover:bg-[#262626]"
              >
                Explore Live Map
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-[#ECE9E2] overflow-hidden rounded-xl border border-[#E8E5DF] bg-white">
              {upcomingTickets.map((item) => {
                const { dateLabel, timeLabel } = formatSgEventDateTime(
                  item.event.startsAt,
                  item.event.endsAt,
                )
                const isOffered = item.status === 'OFFERED'
                const isWaitlisted = item.status === 'WAITLISTED'
                const isConfirmed = item.status === 'CONFIRMED'

                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-[#FAF9F6]/60 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[#E8E5DF] bg-[#F5F3EE]">
                        <EventCoverVisual
                          coverImage={item.event.coverImage}
                          title={item.event.title}
                          category={item.event.category}
                          size="thumb"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/e/${item.event.slug}`}
                            className="truncate text-sm font-semibold text-[#0A0A0A] hover:underline underline-offset-4"
                          >
                            {item.event.title}
                          </Link>
                          <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isConfirmed
                                  ? 'bg-emerald-500'
                                  : isOffered
                                    ? 'bg-amber-500'
                                    : 'bg-[#A8A29E]'
                              }`}
                            />
                            <span
                              className={
                                isConfirmed
                                  ? 'text-emerald-800'
                                  : isOffered
                                    ? 'text-amber-800'
                                    : 'text-[#6B665E]'
                              }
                            >
                              {isConfirmed
                                ? item.checkedInAt
                                  ? 'Checked in'
                                  : 'Confirmed'
                                : isOffered
                                  ? 'Spot offered'
                                  : isWaitlisted
                                    ? 'Waitlist'
                                    : 'Pending'}
                            </span>
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[#6B665E]">
                          {dateLabel} · {timeLabel} · {item.event.locationName}
                          <span className="ml-2 font-mono text-[11px] text-[#8A847A]">
                            {item.ticketCode}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 sm:pl-4">
                      {isOffered ? (
                        <Link
                          href={`/e/${item.event.slug}/ticket/${item.ticketCode}`}
                          className="inline-flex h-8 items-center rounded-lg bg-amber-600 px-3 text-xs font-medium text-white hover:bg-amber-700"
                        >
                          Claim spot
                        </Link>
                      ) : (
                        <Link
                          href={`/e/${item.event.slug}/ticket/${item.ticketCode}`}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3 text-xs font-medium text-white hover:bg-[#262626]"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          {isWaitlisted ? 'Status' : 'QR pass'}
                        </Link>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {pastTickets.length > 0 && (
            <div>
              <h2 className="mb-2.5 text-xs font-medium text-[#6B665E]">
                Past ({pastTickets.length})
              </h2>
              <div className="divide-y divide-[#ECE9E2] overflow-hidden rounded-xl border border-[#E8E5DF] bg-white">
                {pastTickets.map((item) => {
                  const { dateLabel } = formatSgEventDateTime(
                    item.event.startsAt,
                    item.event.endsAt,
                  )
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#0A0A0A]">{item.event.title}</p>
                        <p className="text-xs text-[#78736A]">
                          {dateLabel} · {item.event.locationName}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {item.checkedInAt && (
                          <Link
                            href={`/e/${item.event.slug}/ticket/${item.ticketCode}#feedback`}
                            className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
                              item.hasFeedback
                                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'bg-[#F4EB7A] text-[#000000] hover:bg-[#EBE063]'
                            }`}
                          >
                            <ThumbsUp className="h-3 w-3" />
                            {item.hasFeedback ? 'Rated' : 'Vibe check'}
                          </Link>
                        )}
                        <Link
                          href={`/e/${item.event.slug}`}
                          className="shrink-0 text-xs font-medium text-[#6B665E] hover:text-[#0A0A0A] hover:underline underline-offset-4"
                        >
                          View
                        </Link>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: HOSTING (Cal.com-style Connected Hairline List) */}
      {tab === 'hosting' && (
        <div className="mt-6 space-y-6">
          {hostedEvents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DFDCD5] bg-white/60 px-6 py-12 text-center">
              <p className="text-sm font-medium text-[#0A0A0A]">No hosted sessions yet</p>
              <p className="mx-auto mt-1 max-w-sm text-xs text-[#6B665E]">
                Create a standalone RSVP link with waivers, pace groups, and instant QR passes.
              </p>
              <Link
                href="/host/new"
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-4 text-xs font-medium text-white hover:bg-[#262626]"
              >
                <Plus className="h-3.5 w-3.5" />
                Create session
              </Link>
            </div>
          ) : (
            <>
              {upcomingHosted.length > 0 && (
                <div>
                  <h2 className="mb-2.5 text-xs font-medium text-[#6B665E]">
                    Upcoming ({upcomingHosted.length})
                  </h2>
                  <div className="divide-y divide-[#ECE9E2] overflow-hidden rounded-xl border border-[#E8E5DF] bg-white">
                    {upcomingHosted.map((event) => {
                      const { dateLabel, timeLabel } = formatSgEventDateTime(
                        event.startsAt,
                        event.endsAt,
                      )
                      return (
                        <div
                          key={event.id}
                          className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-[#FAF9F6]/60 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                        >
                          <div className="flex min-w-0 items-center gap-3.5">
                            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[#E8E5DF] bg-[#F5F3EE]">
                              <EventCoverVisual
                                coverImage={event.coverImage}
                                title={event.title}
                                category={event.category}
                                size="thumb"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <Link
                                  href={`/host/events/${event.id}`}
                                  className="truncate text-sm font-semibold text-[#0A0A0A] hover:underline underline-offset-4"
                                >
                                  {event.title}
                                </Link>
                                {event.status === 'CANCELLED' ? (
                                  <span className="shrink-0 text-xs font-medium text-red-700">
                                    Cancelled
                                  </span>
                                ) : event.listedOnMap ? (
                                  <span
                                    title="Live on map"
                                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
                                  />
                                ) : null}
                              </div>
                              <p className="mt-0.5 truncate text-xs text-[#6B665E]">
                                {dateLabel} · {timeLabel} · {event.locationName} ·{' '}
                                {formatSgd(event.priceCents)}
                              </p>
                              <p className="mt-1 font-mono text-[11px] tabular-nums text-[#57534E]">
                                <strong className="font-semibold text-[#0A0A0A]">
                                  {event.confirmedCount}
                                </strong>
                                {event.capacity ? `/${event.capacity}` : ''} going ·{' '}
                                {event.checkedInCount} in
                                {event.waitlistCount > 0 ? ` · ${event.waitlistCount} waitlist` : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:pl-4">
                            <button
                              type="button"
                              onClick={() => handleCopyEventLink(event.slug)}
                              title="Copy RSVP link"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2DFD9] bg-white text-[#57534E] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
                            >
                              {copiedSlug === event.slug ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <Link
                              href={`/host/events/${event.id}/edit`}
                              title="Edit event"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2DFD9] bg-white text-[#57534E] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Link>
                            <DuplicateEventButton eventId={event.id} compact />
                            <Link
                              href={`/host/events/${event.id}`}
                              className="inline-flex h-8 items-center rounded-lg bg-[#0A0A0A] px-3 text-xs font-medium text-white hover:bg-[#262626]"
                            >
                              Roster
                            </Link>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {pastHosted.length > 0 && (
                <div>
                  <h2 className="mb-2.5 text-xs font-medium text-[#6B665E]">
                    Past ({pastHosted.length})
                  </h2>
                  <div className="divide-y divide-[#ECE9E2] overflow-hidden rounded-xl border border-[#E8E5DF] bg-white">
                    {pastHosted.map((event) => {
                      const { dateLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
                      return (
                        <div
                          key={event.id}
                          className="flex items-center justify-between gap-4 px-4 py-3 text-sm sm:px-5"
                        >
                          <div className="min-w-0">
                            <Link
                              href={`/host/events/${event.id}`}
                              className="truncate font-medium text-[#0A0A0A] hover:underline underline-offset-4"
                            >
                              {event.title}
                            </Link>
                            <p className="mt-0.5 text-xs tabular-nums text-[#78736A]">
                              {dateLabel} · {event.confirmedCount} going · {event.checkedInCount}{' '}
                              checked in
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <DuplicateEventButton eventId={event.id} compact />
                            <Link
                              href={`/host/events/${event.id}`}
                              className="text-xs font-medium text-[#57534E] hover:text-[#0A0A0A] hover:underline underline-offset-4"
                            >
                              Roster
                            </Link>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: PROFILE */}
      {tab === 'profile' && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
          <form
            onSubmit={handleSaveProfile}
            className="space-y-4 rounded-xl border border-[#E8E5DF] bg-white p-5 sm:p-6"
          >
            <div>
              <h2 className="text-base font-semibold tracking-[-0.015em] text-[#0A0A0A]">
                Host profile &amp; public link
              </h2>
              <p className="mt-0.5 text-xs text-[#6B665E]">
                Shown on your <span className="font-mono">/h/</span> calendar and hosted session
                pages.
              </p>
            </div>

            {profileError && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs font-medium text-red-900"
              >
                {profileError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-name" className="block text-xs font-medium text-[#292524]">
                  Your name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Tan"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2DFD9] px-3 text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="profile-club" className="block text-xs font-medium text-[#292524]">
                  Club / crew name
                </label>
                <input
                  id="profile-club"
                  type="text"
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  placeholder="Sunrise Track Crew"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2DFD9] px-3 text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="profile-handle" className="block text-xs font-medium text-[#292524]">
                Public handle
              </label>
              <div className="mt-1.5 flex items-center rounded-lg border border-[#E2DFD9] bg-white focus-within:border-[#0A0A0A]">
                <span className="pl-3 font-mono text-xs text-[#78736A]">sweatbuddies/h/</span>
                <input
                  id="profile-handle"
                  type="text"
                  value={handle}
                  onChange={(e) =>
                    setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
                  }
                  placeholder="sunrise-track"
                  className="h-10 min-w-0 flex-1 bg-transparent px-1 font-mono text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="profile-bio" className="block text-xs font-medium text-[#292524]">
                Short bio
              </label>
              <textarea
                id="profile-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Weekly easy-pace 5K runs followed by iced coffee. All paces & solo runners welcome."
                className="mt-1.5 w-full rounded-lg border border-[#E2DFD9] p-3 text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-ig" className="block text-xs font-medium text-[#292524]">
                  Instagram handle <span className="text-[#78736A]">(public social proof)</span>
                </label>
                <div className="mt-1.5 flex items-center rounded-lg border border-[#E2DFD9] bg-white focus-within:border-[#0A0A0A]">
                  <span className="pl-3 text-xs text-[#78736A]">@</span>
                  <input
                    id="profile-ig"
                    type="text"
                    value={instagram}
                    onChange={(e) => setInstagram(e.target.value)}
                    placeholder="sunrisetrackcrew"
                    className="h-10 min-w-0 flex-1 bg-transparent px-1 text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="profile-strava" className="block text-xs font-medium text-[#292524]">
                  Strava club or profile <span className="text-[#78736A]">(optional)</span>
                </label>
                <div className="mt-1.5 flex items-center rounded-lg border border-[#E2DFD9] bg-white focus-within:border-[#0A0A0A]">
                  <Activity className="ml-3 h-3.5 w-3.5 shrink-0 text-[#FC4C02]" />
                  <input
                    id="profile-strava"
                    type="text"
                    value={stravaUrl}
                    onChange={(e) => setStravaUrl(e.target.value)}
                    placeholder="strava.com/clubs/your-crew"
                    className="h-10 min-w-0 flex-1 bg-transparent px-2 text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-area" className="block text-xs font-medium text-[#292524]">
                  Home neighbourhood
                </label>
                <input
                  id="profile-area"
                  type="text"
                  list="home-area-suggestions"
                  value={homeArea}
                  onChange={(e) => setHomeArea(e.target.value)}
                  placeholder="e.g. Waterfront, Eastside, Downtown"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2DFD9] bg-white px-3 text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:outline-none"
                />
                <datalist id="home-area-suggestions">
                  {SG_HOME_AREAS.map((area) => (
                    <option key={area} value={area} />
                  ))}
                </datalist>
              </div>

              <div>
                <label htmlFor="profile-phone" className="block text-xs font-medium text-[#292524]">
                  WhatsApp / mobile
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+65 9123 4567"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E2DFD9] px-3 text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:outline-none"
                />
              </div>
            </div>

            <div className="border-t border-[#ECE9E2] pt-4">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex h-9 items-center justify-center rounded-lg bg-[#0A0A0A] px-4 text-xs font-medium text-white transition-colors hover:bg-[#262626] disabled:opacity-60"
              >
                {savingProfile ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>

          {/* Right Column: Public Link Preview + Direct Payouts */}
          <div className="space-y-4">
            <div className="rounded-xl border border-[#E8E5DF] bg-white p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0A0A0A] text-xs font-semibold text-white">
                  {initials}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#0A0A0A]">{displayName}</p>
                  <p className="truncate font-mono text-[11px] text-[#78736A]">
                    {profile.handle ? `/h/${profile.handle}` : 'Set handle to activate'}
                  </p>
                </div>
              </div>

              {bio && <p className="mt-3 text-xs leading-relaxed text-[#57534E]">{bio}</p>}

              {(homeArea || instagram) && (
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B665E]">
                  {homeArea && <span>{homeArea}</span>}
                  {instagram && (
                    <span className="inline-flex items-center gap-0.5">
                      <AtSign className="h-3 w-3" />
                      {instagram.replace(/^@/, '')}
                    </span>
                  )}
                </div>
              )}

              {profile.handle && (
                <div className="mt-4 flex flex-col gap-2 border-t border-[#ECE9E2] pt-4">
                  <Link
                    href={`/h/${profile.handle}`}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3 text-xs font-medium text-white hover:bg-[#262626]"
                  >
                    Open public calendar
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={handleCopyPublicCalendar}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#E2DFD9] bg-white px-3 text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A]"
                  >
                    {copiedPublicLink ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-[#6B665E]" />
                    )}
                    {copiedPublicLink ? 'Copied' : 'Copy link for bio'}
                  </button>
                </div>
              )}
            </div>

            {/* Host Verification & Trust Status */}
            <div className="rounded-xl border border-[#E8E5DF] bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#0A0A0A]">Host trust &amp; verification</p>
                <VerifiedHostBadge trust={hostTrust} size="sm" />
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6B665E]">
                {hostTrust?.isVerified
                  ? `${hostTrust.verificationLabel}. Attendees see your Verified Host badge on event pages and your public calendar.`
                  : 'Earn your Verified Host badge automatically by completing Stripe KYC, hosting 2+ checked-in sessions (5+ attendees), or getting verified by SweatBuddies.'}
              </p>
              {hostTrust && (
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-[#ECE9E2] pt-3 font-mono text-[11px] text-[#57534E]">
                  <span>
                    <strong className="text-[#0A0A0A]">{hostTrust.totalCheckedIn}</strong> checked in
                  </span>
                  {hostTrust.wouldJoinAgainPct !== null && (
                    <span>
                      <strong className="text-[#0A0A0A]">{hostTrust.wouldJoinAgainPct}%</strong>{' '}
                      would join again ({hostTrust.feedbackCount})
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Host Blocklist Management */}
            {blockedList.length > 0 && (
              <div className="rounded-xl border border-[#E8E5DF] bg-white p-5">
                <div className="flex items-center gap-2">
                  <ShieldBan className="h-4 w-4 text-[#57534E]" />
                  <p className="text-sm font-semibold text-[#0A0A0A]">
                    Blocked from your sessions ({blockedList.length})
                  </p>
                </div>
                <p className="mt-1 text-xs text-[#6B665E]">
                  Blocked emails cannot RSVP to any of your future sessions.
                </p>
                <div className="mt-3 divide-y divide-[#ECE9E2]">
                  {blockedList.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#0A0A0A]">
                          {item.name || item.email}
                        </p>
                        {item.name && (
                          <p className="truncate font-mono text-[10px] text-[#78736A]">
                            {item.email}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={unblockingEmail === item.email}
                        onClick={() => handleUnblockAttendee(item.email)}
                        className="shrink-0 rounded-full border border-[#E2DFD9] px-2.5 py-1 text-[11px] font-medium text-[#57534E] hover:border-[#0A0A0A] hover:text-[#0A0A0A] disabled:opacity-50"
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Stripe Connect Direct Payouts */}
            <div className="rounded-xl border border-[#E8E5DF] bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#0A0A0A]">Direct payouts</p>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      stripeConnected
                        ? 'bg-emerald-500'
                        : stripePending
                          ? 'bg-amber-500'
                          : 'bg-[#D6D3CD]'
                    }`}
                  />
                  <span
                    className={
                      stripeConnected
                        ? 'text-emerald-800'
                        : stripePending
                          ? 'text-amber-800'
                          : 'text-[#78736A]'
                    }
                  >
                    {stripeConnected ? 'Active' : stripePending ? 'Pending' : 'Not set up'}
                  </span>
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6B665E]">
                {stripeConnected
                  ? 'Paid ticket revenue transfers automatically to your Stripe bank account.'
                  : 'Connect Stripe Express so paid session tickets settle straight to your bank.'}
              </p>
              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  disabled={stripeBusy}
                  onClick={handleConnectStripe}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3 text-xs font-medium text-white transition-colors hover:bg-[#262626] disabled:opacity-50"
                >
                  {stripeBusy
                    ? 'Connecting…'
                    : stripeConnected
                      ? 'Open Stripe dashboard'
                      : stripePending
                        ? 'Resume Stripe setup'
                        : 'Set up payouts'}
                </button>
                {stripePending && (
                  <button
                    type="button"
                    disabled={stripeBusy}
                    onClick={handleRefreshStripeStatus}
                    className="inline-flex h-8 items-center justify-center rounded-lg border border-[#E2DFD9] bg-white px-3 text-xs font-medium text-[#57534E] hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
                  >
                    Refresh payout status
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
