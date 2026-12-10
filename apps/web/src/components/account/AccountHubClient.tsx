'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowUpRight,
  AtSign,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  QrCode,
  Sparkles,
  Ticket,
  User,
} from 'lucide-react'
import { toast } from 'sonner'
import { getCategoryLabel } from '@/lib/directory-constants'
import { formatSgEventDateTime, formatSgd } from '@/lib/hosted-events'
import { getDefaultCoverForCategory } from '@/lib/sg-spots'
import { DuplicateEventButton } from '@/components/host/DuplicateEventButton'
import { HostSignOutButton } from '@/components/host/HostSignOutButton'

export interface AccountProfileData {
  id: string
  email: string
  name: string | null
  clubName: string | null
  handle: string | null
  bio: string | null
  instagram: string | null
  homeArea: string | null
  phone: string | null
}

export interface MyTicketItem {
  id: string
  ticketCode: string
  status: string
  amountCents: number
  goingSolo: boolean
  expiresAt: string | null
  checkedInAt: string | null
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
  tickets,
  hostedEvents,
  initialTab,
}: AccountHubClientProps) {
  const router = useRouter()
  const [tab, setTab] = useState<'going' | 'hosting' | 'profile'>(initialTab)
  const [profile, setProfile] = useState<AccountProfileData>(initialProfile)

  // Profile form state
  const [name, setName] = useState(initialProfile.name ?? '')
  const [clubName, setClubName] = useState(initialProfile.clubName ?? '')
  const [handle, setHandle] = useState(initialProfile.handle ?? '')
  const [bio, setBio] = useState(initialProfile.bio ?? '')
  const [instagram, setInstagram] = useState(initialProfile.instagram ?? '')
  const [homeArea, setHomeArea] = useState(initialProfile.homeArea ?? '')
  const [phone, setPhone] = useState(initialProfile.phone ?? '')
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [copiedPublicLink, setCopiedPublicLink] = useState(false)

  const [nowMs] = useState(() => Date.now())
  const upcomingTickets = tickets.filter(
    (t) => new Date(t.event.startsAt).getTime() >= nowMs - 3 * 60 * 60 * 1000,
  )
  const pastTickets = tickets.filter(
    (t) => new Date(t.event.startsAt).getTime() < nowMs - 3 * 60 * 60 * 1000,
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
      toast.success('Profile updated!')
      router.refresh()
    } catch {
      setProfileError('Network error while saving profile.')
    } finally {
      setSavingProfile(false)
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
      toast.success('Public host calendar link copied!')
      setTimeout(() => setCopiedPublicLink(false), 2000)
    } catch {
      toast.error('Could not copy automatically.')
    }
  }

  const displayName = profile.clubName || profile.name || profile.email.split('@')[0]
  const initials = displayName.trim().slice(0, 2).toUpperCase() || 'SB'

  return (
    <div className="space-y-8">
      {/* Unified Profile Header */}
      <div className="flex flex-col gap-5 border-b border-black/10 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#0A0A0A] text-lg font-bold tracking-tight text-white">
            {initials}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-3xl">
              {displayName}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#525252]">
              <span className="font-mono">{profile.email}</span>
              {profile.handle && (
                <Link
                  href={`/h/${profile.handle}`}
                  className="inline-flex items-center gap-1 font-semibold text-[#0A0A0A] underline underline-offset-4"
                >
                  /h/{profile.handle}
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/host/new"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#262626]"
          >
            <Plus className="h-4 w-4" />
            Create event
          </Link>
          {profile.handle && (
            <button
              type="button"
              onClick={handleCopyPublicCalendar}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-black/15 bg-white px-4 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
            >
              {copiedPublicLink ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedPublicLink ? 'Copied link' : 'Share /h/ link'}
            </button>
          )}
          <HostSignOutButton />
        </div>
      </div>

      {/* 3-Tab Switcher (Luma-Style) */}
      <div className="inline-flex rounded-full border border-black/10 bg-[#F6F6F5] p-1">
        {(
          [
            { id: 'going', label: `My Passes (${upcomingTickets.length})`, icon: Ticket },
            { id: 'hosting', label: `Hosting (${hostedEvents.length})`, icon: Calendar },
            { id: 'profile', label: 'Profile & Bio', icon: User },
          ] as const
        ).map((item) => {
          const Icon = item.icon
          const active = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#0A0A0A] text-white'
                  : 'text-[#525252] hover:text-[#0A0A0A]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          )
        })}
      </div>

      {/* TAB 1: GOING / MY PASSES */}
      {tab === 'going' && (
        <div className="space-y-6">
          {upcomingTickets.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-black/15 bg-[#F6F6F5]/60 px-6 py-12 text-center">
              <p className="text-base font-semibold text-[#0A0A0A]">No upcoming QR passes yet</p>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-[#525252]">
                Any SweatBuddies session you RSVP to with{' '}
                <span className="font-mono text-[#0A0A0A]">{profile.email}</span> automatically
                shows up here with 1-tap QR access.
              </p>
              <Link
                href="/"
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-[#0A0A0A] px-5 text-xs font-semibold text-white hover:bg-[#262626]"
              >
                Explore Live Singapore Map
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="space-y-3.5">
              {upcomingTickets.map((item) => {
                const { dateLabel, timeLabel } = formatSgEventDateTime(
                  item.event.startsAt,
                  item.event.endsAt,
                )
                const coverSrc =
                  item.event.coverImage || getDefaultCoverForCategory(item.event.category)
                const isOffered = item.status === 'OFFERED'
                const isWaitlisted = item.status === 'WAITLISTED'
                const isConfirmed = item.status === 'CONFIRMED'

                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-4 rounded-2xl border border-black/10 bg-white p-4 transition-colors hover:border-black/25 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                  >
                    <div className="flex min-w-0 items-start gap-4">
                      <div className="hidden h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-black/10 bg-[#F6F6F5] sm:block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={coverSrc}
                          alt={item.event.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                              isConfirmed
                                ? 'bg-emerald-50 text-emerald-800'
                                : isOffered
                                  ? 'bg-amber-100 text-amber-950'
                                  : 'bg-[#F6F6F5] text-[#404040]'
                            }`}
                          >
                            {isConfirmed
                              ? 'Confirmed'
                              : isOffered
                                ? 'Spot Offered · Claim Now'
                                : isWaitlisted
                                  ? 'Waitlisted'
                                  : item.status}
                          </span>
                          <span className="font-mono text-[11px] text-[#737373]">
                            {item.ticketCode}
                          </span>
                          {item.goingSolo && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F6F6F5] px-2 py-0.5 text-[10px] font-semibold text-[#404040]">
                              <Sparkles className="h-2.5 w-2.5" />
                              Going solo
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 text-base font-semibold text-[#0A0A0A]">
                          {item.event.title}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#525252]">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-[#737373]" />
                            {dateLabel} · {timeLabel}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-[#737373]" />
                            {item.event.locationName}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Link
                        href={`/e/${item.event.slug}/ticket/${item.ticketCode}`}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors ${
                          isOffered
                            ? 'bg-amber-500 text-white hover:bg-amber-600'
                            : 'bg-[#0A0A0A] text-white hover:bg-[#262626]'
                        }`}
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        {isOffered ? 'Claim Spot' : isConfirmed ? 'Open QR Pass' : 'View Status'}
                      </Link>
                      <Link
                        href={`/e/${item.event.slug}`}
                        className="inline-flex h-9 items-center gap-1 rounded-full border border-black/15 bg-white px-3.5 text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
                      >
                        Event page
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {pastTickets.length > 0 && (
            <div className="border-t border-black/10 pt-6">
              <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#737373]">
                Past sessions ({pastTickets.length})
              </h2>
              <div className="mt-3 divide-y divide-black/10 rounded-2xl border border-black/10 bg-white">
                {pastTickets.map((item) => {
                  const { dateLabel } = formatSgEventDateTime(item.event.startsAt, item.event.endsAt)
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#0A0A0A]">{item.event.title}</p>
                        <p className="text-xs text-[#737373]">
                          {dateLabel} · {item.event.locationName}
                        </p>
                      </div>
                      <Link
                        href={`/e/${item.event.slug}`}
                        className="shrink-0 text-xs font-semibold text-[#525252] underline underline-offset-4 hover:text-[#0A0A0A]"
                      >
                        View
                      </Link>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: HOSTING */}
      {tab === 'hosting' && (
        <div className="space-y-4">
          {hostedEvents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-black/15 bg-[#F6F6F5]/60 px-6 py-12 text-center">
              <p className="text-base font-semibold text-[#0A0A0A]">
                You haven&apos;t hosted a session yet
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-[#525252]">
                Publish a standalone RSVP link with 1-tap waivers, PayNow/Card tickets, and
                automatic listing on the Live Singapore Map.
              </p>
              <Link
                href="/host/new"
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-[#0A0A0A] px-5 text-xs font-semibold text-white hover:bg-[#262626]"
              >
                <Plus className="h-4 w-4" />
                Create your first session
              </Link>
            </div>
          ) : (
            hostedEvents.map((event) => {
              const { dateLabel, timeLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
              const coverSrc = event.coverImage || getDefaultCoverForCategory(event.category)
              const isPast = new Date(event.startsAt).getTime() < nowMs

              return (
                <div
                  key={event.id}
                  className="flex flex-col gap-4 rounded-2xl border border-black/10 bg-white p-4 transition-colors hover:border-black/25 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                >
                  <div className="flex min-w-0 items-start gap-4">
                    <div className="hidden h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-black/10 bg-[#F6F6F5] sm:block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={coverSrc}
                        alt={event.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#0A0A0A] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white">
                          {getCategoryLabel(event.category)}
                        </span>
                        <span className="rounded-full bg-[#F6F6F5] px-2.5 py-0.5 text-xs font-semibold text-[#0A0A0A]">
                          {formatSgd(event.priceCents)}
                        </span>
                        {event.listedOnMap && !isPast && event.status === 'PUBLISHED' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Live SG Map
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1.5 text-base font-semibold text-[#0A0A0A]">
                        {event.title}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#525252]">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#737373]" />
                          {dateLabel} · {timeLabel}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-[#737373]" />
                          {event.locationName}
                        </span>
                      </div>
                      <p className="mt-2 font-mono text-xs text-[#525252]">
                        <strong className="text-[#0A0A0A]">{event.confirmedCount}</strong>
                        {event.capacity ? ` / ${event.capacity}` : ''} confirmed ·{' '}
                        <strong className="text-[#0A0A0A]">{event.checkedInCount}</strong> checked in
                        {event.waitlistCount > 0 ? ` · ${event.waitlistCount} waitlisted` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link
                      href={`/host/events/${event.id}`}
                      className="inline-flex h-9 items-center rounded-full bg-[#0A0A0A] px-4 text-xs font-semibold text-white hover:bg-[#262626]"
                    >
                      Open roster
                    </Link>
                    <Link
                      href={`/host/events/${event.id}/edit`}
                      className="inline-flex h-9 items-center gap-1 rounded-full border border-black/15 bg-white px-3 text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Link>
                    <DuplicateEventButton eventId={event.id} compact />
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}

      {/* TAB 3: PROFILE & PUBLIC HOST CALENDAR */}
      {tab === 'profile' && (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <form
            onSubmit={handleSaveProfile}
            className="space-y-5 rounded-2xl border border-black/10 bg-white p-6"
          >
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-[#0A0A0A]">
                Profile &amp; Public Host Page
              </h2>
              <p className="mt-1 text-xs text-[#525252]">
                Used on your public <span className="font-mono">/h/</span> calendar link, your
                Hosted By card on sessions, and to pre-fill your 1-tap RSVPs.
              </p>
            </div>

            {profileError && (
              <div
                role="alert"
                className="rounded-xl border border-black/20 bg-[#F6F6F5] px-4 py-3 text-xs font-medium text-[#0A0A0A]"
              >
                {profileError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-name" className="block text-xs font-semibold text-[#0A0A0A]">
                  Your name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Tan"
                  className="mt-1.5 h-10 w-full rounded-xl border border-black/15 px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="profile-club" className="block text-xs font-semibold text-[#0A0A0A]">
                  Club / Crew name
                </label>
                <input
                  id="profile-club"
                  type="text"
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  placeholder="Marina Sunrise Crew"
                  className="mt-1.5 h-10 w-full rounded-xl border border-black/15 px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="profile-handle" className="block text-xs font-semibold text-[#0A0A0A]">
                Public link-in-bio handle
              </label>
              <div className="mt-1.5 flex items-center rounded-xl border border-black/15 bg-white focus-within:border-[#0A0A0A]">
                <span className="pl-3.5 font-mono text-xs text-[#737373]">sweatbuddies/h/</span>
                <input
                  id="profile-handle"
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  placeholder="marina-sunrise"
                  className="h-10 min-w-0 flex-1 bg-transparent px-1.5 font-mono text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="profile-bio" className="block text-xs font-semibold text-[#0A0A0A]">
                Short bio
              </label>
              <textarea
                id="profile-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Weekly easy-pace 5K runs around Marina Bay followed by iced kopi. All paces & solo runners welcome!"
                className="mt-1.5 w-full rounded-xl border border-black/15 p-3 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="profile-ig" className="block text-xs font-semibold text-[#0A0A0A]">
                  Instagram handle
                </label>
                <div className="mt-1.5 flex items-center rounded-xl border border-black/15 bg-white focus-within:border-[#0A0A0A]">
                  <span className="pl-3 text-xs text-[#737373]">@</span>
                  <input
                    id="profile-ig"
                    type="text"
                    value={instagram}
                    onChange={(e) => setInstagram(e.target.value)}
                    placeholder="marinaruncrew"
                    className="h-10 min-w-0 flex-1 bg-transparent px-1.5 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="profile-area" className="block text-xs font-semibold text-[#0A0A0A]">
                  Usual SG area
                </label>
                <select
                  id="profile-area"
                  value={homeArea}
                  onChange={(e) => setHomeArea(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                >
                  <option value="">Select area</option>
                  {SG_HOME_AREAS.map((area) => (
                    <option key={area} value={area}>
                      {area}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="profile-phone" className="block text-xs font-semibold text-[#0A0A0A]">
                  Mobile / WhatsApp
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+65 9123 4567"
                  className="mt-1.5 h-10 w-full rounded-xl border border-black/15 px-3 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex h-11 items-center justify-center rounded-full bg-[#0A0A0A] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#262626] disabled:opacity-60"
              >
                {savingProfile ? 'Saving…' : 'Save profile'}
              </button>
            </div>
          </form>

          {/* Public Host Calendar Preview Card */}
          <div className="rounded-2xl border border-black/10 bg-[#F6F6F5]/75 p-5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
              Your Link-in-Bio Page
            </p>
            <div className="mt-3 flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0A0A0A] text-sm font-bold text-white">
                {initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#0A0A0A]">{displayName}</p>
                <p className="truncate font-mono text-[11px] text-[#737373]">
                  {profile.handle ? `/h/${profile.handle}` : 'Set a handle to activate'}
                </p>
              </div>
            </div>

            {bio && <p className="mt-3 text-xs leading-relaxed text-[#404040]">{bio}</p>}

            <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#525252]">
              {homeArea && (
                <span className="rounded-full bg-white px-2.5 py-1 font-medium">{homeArea}</span>
              )}
              {instagram && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-medium">
                  <AtSign className="h-3 w-3" />{instagram.replace(/^@/, '')}
                </span>
              )}
            </div>

            {profile.handle && (
              <div className="mt-4 flex flex-col gap-2">
                <Link
                  href={`/h/${profile.handle}`}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 text-xs font-semibold text-white hover:bg-[#262626]"
                >
                  Open public page
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={handleCopyPublicCalendar}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-black/15 bg-white px-4 text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
                >
                  {copiedPublicLink ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedPublicLink ? 'Link copied!' : 'Copy link for IG bio'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
