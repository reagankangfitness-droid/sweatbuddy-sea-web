'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock,
  LocateFixed,
  MapPin,
  Plus,
  Search,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { filterCommunities, type DirectoryCommunity } from '@/lib/directory'
import {
  DIRECTORY_CATEGORIES,
  formatJoinPlatform,
  getCategoryLabel,
  SINGAPORE_REGIONS,
} from '@/lib/directory-constants'
import { formatSgd } from '@/lib/hosted-events'
import {
  formatDistanceKm,
  getEventTimeInfo,
  haversineKm,
  matchesTimeFilter,
  type LiveMapEvent,
  type LiveTimeFilter,
} from '@/lib/live-map'
import { CommunityCover } from '@/components/directory/CommunityCover'
import { LiveMapCanvas, type UserCoordinates } from '@/components/directory/LiveMapCanvas'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'

interface LiveRadarHomeProps {
  liveEvents: LiveMapEvent[]
  communities: DirectoryCommunity[]
  serverNowMs: number
  initialMode?: 'live' | 'clubs'
  initialQuery?: string
  initialCategory?: string | null
  initialRegion?: string | null
  initialWhen?: string | null
  initialBeginner?: boolean
  initialSolo?: boolean
  initialFree?: boolean
}

export function LiveRadarHome({
  liveEvents,
  communities,
  serverNowMs,
  initialMode = 'live',
  initialQuery = '',
  initialCategory = null,
  initialRegion = null,
  initialWhen = null,
  initialBeginner = false,
  initialSolo = false,
  initialFree = false,
}: LiveRadarHomeProps) {
  const [mode, setMode] = useState<'live' | 'clubs'>(initialMode)
  const [timeFilter, setTimeFilter] = useState<LiveTimeFilter>('all')
  const [category, setCategory] = useState<string | null>(initialCategory)
  const [query, setQuery] = useState(initialQuery)

  // Club-mode secondary filters
  const [region, setRegion] = useState<string | null>(initialRegion)
  const [beginner, setBeginner] = useState(initialBeginner)
  const [solo, setSolo] = useState(initialSolo)
  const [free, setFree] = useState(initialFree)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [userLocation, setUserLocation] = useState<UserCoordinates | null>(null)
  const [locating, setLocating] = useState(false)
  const [flyToUserKey, setFlyToUserKey] = useState(0)
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState(false)
  const [nowMs, setNowMs] = useState(serverNowMs)

  // Tick live countdowns every 60 seconds
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now())
    }, 60_000)
    return () => window.clearInterval(interval)
  }, [])

  // Counts for Today / Tomorrow / Weekend pills
  const timeCounts = useMemo(() => {
    let today = 0
    let tomorrow = 0
    let weekend = 0
    for (const ev of liveEvents) {
      if (category && ev.category !== category) continue
      const info = getEventTimeInfo(ev.startsAtIso, nowMs)
      if (info.isToday) today++
      if (info.isTomorrow) tomorrow++
      if (info.isWeekend) weekend++
    }
    return { today, tomorrow, weekend }
  }, [liveEvents, category, nowMs])

  // Filtered & optionally distance-sorted live events
  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = liveEvents.filter((ev) => {
      if (category && ev.category !== category) return false
      if (!matchesTimeFilter(ev.startsAtIso, timeFilter, nowMs)) return false
      if (!q) return true
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.clubName.toLowerCase().includes(q) ||
        ev.place.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q)
      )
    })

    if (userLocation) {
      return [...list].sort((a, b) => {
        const distA = haversineKm(userLocation.lat, userLocation.lng, a.latitude, a.longitude)
        const distB = haversineKm(userLocation.lat, userLocation.lng, b.latitude, b.longitude)
        return distA - distB
      })
    }

    return list
  }, [liveEvents, category, timeFilter, query, nowMs, userLocation])

  // Filtered clubs (for 'All clubs' mode)
  const filteredClubs = useMemo(() => {
    const list = filterCommunities(communities, {
      q: query,
      category,
      region,
      when: initialWhen,
      beginner,
      solo,
      free,
    })

    if (userLocation) {
      return [...list].sort((a, b) => {
        const distA = haversineKm(userLocation.lat, userLocation.lng, a.latitude, a.longitude)
        const distB = haversineKm(userLocation.lat, userLocation.lng, b.latitude, b.longitude)
        return distA - distB
      })
    }

    return list
  }, [communities, query, category, region, initialWhen, beginner, solo, free, userLocation])

  const selectedEvent = useMemo(
    () => (mode === 'live' ? filteredEvents.find((e) => e.id === selectedId) ?? null : null),
    [mode, filteredEvents, selectedId],
  )

  const selectedClub = useMemo(
    () => (mode === 'clubs' ? filteredClubs.find((c) => c.slug === selectedId) ?? null : null),
    [mode, filteredClubs, selectedId],
  )

  // Clear selection if filtered out
  useEffect(() => {
    if (!selectedId) return
    if (mode === 'live' && !filteredEvents.some((e) => e.id === selectedId)) {
      setSelectedId(null)
    } else if (mode === 'clubs' && !filteredClubs.some((c) => c.slug === selectedId)) {
      setSelectedId(null)
    }
  }, [mode, filteredEvents, filteredClubs, selectedId])

  function handleNearMe() {
    if (userLocation) {
      setFlyToUserKey((k) => k + 1)
      toast('Centered on your location')
      return
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast.error('Location is not supported by your browser.')
      return
    }

    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords
        // Verify user is roughly in/near Singapore; otherwise still sort & let them know
        const inSg =
          latitude > 1.1 && latitude < 1.52 && longitude > 103.55 && longitude < 104.15
        if (!inSg) {
          toast('You appear to be outside Singapore—showing all Singapore sessions.')
          setLocating(false)
          return
        }
        setUserLocation({ lat: latitude, lng: longitude })
        setFlyToUserKey((k) => k + 1)
        setLocating(false)
        toast.success('Sorted by nearest sessions to you')
      },
      () => {
        setLocating(false)
        toast.error('Could not access location—allow location permission to sort nearby.')
      },
      { enableHighAccuracy: false, timeout: 8000 },
    )
  }

  function switchMode(nextMode: 'live' | 'clubs') {
    setMode(nextMode)
    setSelectedId(null)
    setHoveredId(null)
  }

  const distanceFor = (lat: number, lng: number) =>
    userLocation ? formatDistanceKm(haversineKm(userLocation.lat, userLocation.lng, lat, lng)) : null

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#0A0A0A]">
      <SiteHeader />

      {/* OPTION A: Full-Bleed Live Map + Floating Desktop Rail / Mobile Bottom Sheet */}
      <div className="relative flex flex-1 flex-col lg:h-[calc(100dvh-64px)] lg:min-h-[620px] lg:overflow-hidden">
        {/* Map Stage: full-bleed on desktop; top 52dvh on mobile (shrinks when sheet expanded) */}
        <div
          className={`relative w-full transition-all duration-300 lg:absolute lg:inset-0 lg:h-full ${
            mobileSheetExpanded ? 'h-[26dvh] min-h-[180px]' : 'h-[52dvh] min-h-[300px]'
          }`}
        >
          <LiveMapCanvas
            mode={mode}
            liveEvents={filteredEvents}
            communities={filteredClubs}
            selectedId={selectedId}
            hoveredId={hoveredId}
            onSelect={setSelectedId}
            onHover={setHoveredId}
            userLocation={userLocation}
            flyToUserKey={flyToUserKey}
            nowMs={nowMs}
          />

          {/* Floating Top Filter Bar (Overlaid across the map) */}
          <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-col gap-2 lg:left-[428px] lg:right-4 lg:top-4">
            <div className="no-scrollbar pointer-events-auto flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {/* Mobile mode switch pill */}
              <div className="inline-flex shrink-0 items-center rounded-full border border-black/10 bg-white/95 p-0.5 shadow-md backdrop-blur-md lg:hidden">
                <button
                  type="button"
                  onClick={() => switchMode('live')}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors ${
                    mode === 'live' ? 'bg-[#0A0A0A] text-white' : 'text-[#525252]'
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Live
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('clubs')}
                  className={`inline-flex h-8 items-center rounded-full px-3 text-xs font-semibold transition-colors ${
                    mode === 'clubs' ? 'bg-[#0A0A0A] text-white' : 'text-[#525252]'
                  }`}
                >
                  Clubs
                </button>
              </div>

              {/* Time pills in Live mode */}
              {mode === 'live' && (
                <div className="inline-flex shrink-0 items-center gap-1 rounded-full border border-black/10 bg-white/95 p-1 shadow-md backdrop-blur-md">
                  {(
                    [
                      { key: 'all', label: 'This week' },
                      {
                        key: 'today',
                        label: timeCounts.today > 0 ? `Today (${timeCounts.today})` : 'Today',
                        dot: timeCounts.today > 0,
                      },
                      {
                        key: 'tomorrow',
                        label:
                          timeCounts.tomorrow > 0
                            ? `Tomorrow (${timeCounts.tomorrow})`
                            : 'Tomorrow',
                      },
                      {
                        key: 'weekend',
                        label:
                          timeCounts.weekend > 0 ? `Weekend (${timeCounts.weekend})` : 'Weekend',
                      },
                    ] as Array<{ key: LiveTimeFilter; label: string; dot?: boolean }>
                  ).map((pill) => (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => setTimeFilter(pill.key)}
                      className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors ${
                        timeFilter === pill.key
                          ? 'bg-[#0A0A0A] text-white'
                          : 'text-[#404040] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]'
                      }`}
                    >
                      {pill.dot && (
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                      )}
                      {pill.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Category pills */}
              <div className="inline-flex shrink-0 items-center gap-1 rounded-full border border-black/10 bg-white/95 p-1 shadow-md backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setCategory(null)}
                  className={`h-7 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors ${
                    category === null
                      ? 'bg-[#0A0A0A] text-white'
                      : 'text-[#404040] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]'
                  }`}
                >
                  All
                </button>
                {DIRECTORY_CATEGORIES.map((cat) => (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => setCategory(category === cat.slug ? null : cat.slug)}
                    className={`h-7 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors ${
                      category === cat.slug
                        ? 'bg-[#0A0A0A] text-white'
                        : 'text-[#404040] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]'
                    }`}
                  >
                    {cat.shortLabel}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Floating Near Me GPS Button (Bottom-Right of Map, clear of zoom controls) */}
          <div className="absolute bottom-7 right-14 z-20 lg:bottom-8 lg:right-14">
            <button
              type="button"
              onClick={handleNearMe}
              disabled={locating}
              className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold shadow-lg backdrop-blur-md transition-all ${
                userLocation
                  ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                  : 'border-black/15 bg-white/95 text-[#0A0A0A] hover:border-[#0A0A0A]'
              }`}
            >
              <LocateFixed className={`h-3.5 w-3.5 ${locating ? 'animate-pulse' : ''}`} />
              {locating ? 'Locating…' : userLocation ? 'Near me' : 'Near me'}
            </button>
          </div>

          {/* Floating Selected Event / Club Map Preview Card */}
          {selectedEvent && (
            <div className="absolute bottom-16 left-3 right-3 z-30 lg:bottom-6 lg:left-[428px] lg:right-auto lg:w-[380px]">
              <SelectedLiveEventCard
                event={selectedEvent}
                nowMs={nowMs}
                distanceLabel={distanceFor(selectedEvent.latitude, selectedEvent.longitude)}
                onClose={() => setSelectedId(null)}
              />
            </div>
          )}

          {selectedClub && (
            <div className="absolute bottom-16 left-3 right-3 z-30 lg:bottom-6 lg:left-[428px] lg:right-auto lg:w-[380px]">
              <SelectedClubCard
                club={selectedClub}
                distanceLabel={distanceFor(selectedClub.latitude, selectedClub.longitude)}
                onClose={() => setSelectedId(null)}
              />
            </div>
          )}
        </div>

        {/* DESKTOP FLOATING LEFT RAIL + MOBILE SCROLLABLE BOTTOM SHEET */}
        <aside
          className="relative z-20 -mt-5 flex flex-1 flex-col rounded-t-3xl border-t border-black/10 bg-white shadow-[0_-10px_35px_rgba(10,10,10,0.1)] lg:pointer-events-auto lg:absolute lg:bottom-4 lg:left-4 lg:top-4 lg:mt-0 lg:w-[396px] lg:rounded-3xl lg:border lg:bg-white/95 lg:shadow-[0_18px_50px_rgba(10,10,10,0.14)] lg:backdrop-blur-xl"
          aria-label="Live Singapore sessions feed"
        >
          {/* Mobile sheet drag handle + expand toggle */}
          <div className="flex items-center justify-between px-4 pb-1 pt-2.5 lg:hidden">
            <div className="w-16" />
            <button
              type="button"
              onClick={() => setMobileSheetExpanded((prev) => !prev)}
              aria-label={mobileSheetExpanded ? 'Show more map' : 'Expand session list'}
              className="h-1.5 w-10 rounded-full bg-black/15"
            />
            <button
              type="button"
              onClick={() => setMobileSheetExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#525252]"
            >
              {mobileSheetExpanded ? (
                <>
                  Map <ChevronDown className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Expand <ChevronUp className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>

          {/* Rail Header: Segmented Switch + Live Telemetry + Search */}
          <div className="border-b border-black/10 px-4 pb-3.5 pt-2 lg:px-5 lg:pt-4">
            {/* Desktop Mode Switcher */}
            <div className="hidden items-center gap-1 rounded-full bg-[#F6F6F5] p-1 lg:grid lg:grid-cols-2">
              <button
                type="button"
                onClick={() => switchMode('live')}
                className={`inline-flex h-9 items-center justify-center gap-2 rounded-full text-xs font-semibold transition-all ${
                  mode === 'live'
                    ? 'bg-[#0A0A0A] text-white shadow-sm'
                    : 'text-[#525252] hover:text-[#0A0A0A]'
                }`}
              >
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                Live sessions ({liveEvents.length})
              </button>
              <button
                type="button"
                onClick={() => switchMode('clubs')}
                className={`inline-flex h-9 items-center justify-center rounded-full text-xs font-semibold transition-all ${
                  mode === 'clubs'
                    ? 'bg-[#0A0A0A] text-white shadow-sm'
                    : 'text-[#525252] hover:text-[#0A0A0A]'
                }`}
              >
                All clubs ({communities.length})
              </button>
            </div>

            {/* Headline & live count */}
            <div className="mt-1 flex items-center justify-between gap-2 lg:mt-3.5">
              <div className="min-w-0">
                <h1 className="flex items-center gap-2 text-base font-semibold tracking-tight text-[#0A0A0A]">
                  {mode === 'live' ? (
                    <>
                      <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                      <span className="truncate">
                        {filteredEvents.length}{' '}
                        {filteredEvents.length === 1 ? 'session' : 'sessions'}{' '}
                        {timeFilter === 'today'
                          ? 'happening today'
                          : timeFilter === 'tomorrow'
                            ? 'tomorrow'
                            : timeFilter === 'weekend'
                              ? 'this weekend'
                              : 'live this week'}
                      </span>
                    </>
                  ) : (
                    <span className="truncate">
                      {filteredClubs.length} independent Singapore{' '}
                      {filteredClubs.length === 1 ? 'club' : 'clubs'}
                    </span>
                  )}
                </h1>
                <p className="mt-0.5 text-xs text-[#737373]">
                  {userLocation
                    ? 'Sorted nearest to you · Singapore'
                    : mode === 'live'
                      ? timeCounts.today > 0
                        ? `${timeCounts.today} happening today · Tap a pin or RSVP directly`
                        : 'Independent run clubs, racquet sports, social fitness & Pilates'
                      : 'Verified schedules & direct official join links'}
                </p>
              </div>
              {userLocation && (
                <button
                  type="button"
                  onClick={() => setUserLocation(null)}
                  className="shrink-0 text-[11px] font-semibold text-[#525252] underline underline-offset-2 hover:text-[#0A0A0A]"
                >
                  Reset GPS
                </button>
              )}
            </div>

            {/* Search input */}
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#737373]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  mode === 'live'
                    ? 'Search runs, padel, Marina Bay…'
                    : 'Search clubs, areas, pace…'
                }
                aria-label="Search live Singapore sessions and clubs"
                className="h-10 w-full rounded-full border border-black/15 bg-[#F6F6F5] pl-9 pr-8 text-xs text-[#0A0A0A] placeholder:text-[#737373] transition-colors focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#737373] hover:bg-black/5 hover:text-[#0A0A0A]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Extra quick filters when in All Clubs mode */}
            {mode === 'clubs' && (
              <div className="no-scrollbar mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <select
                  aria-label="Filter by Singapore area"
                  value={region ?? ''}
                  onChange={(e) => setRegion(e.target.value || null)}
                  className={`h-7 shrink-0 rounded-full border px-2.5 text-[11px] font-semibold outline-none ${
                    region
                      ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                      : 'border-black/15 bg-white text-[#404040]'
                  }`}
                >
                  <option value="">All areas</option>
                  {SINGAPORE_REGIONS.map((r) => (
                    <option key={r.slug} value={r.slug} className="text-[#0A0A0A]">
                      {r.label}
                    </option>
                  ))}
                </select>
                <QuickChip active={beginner} onClick={() => setBeginner((v) => !v)}>
                  First-timer
                </QuickChip>
                <QuickChip active={solo} onClick={() => setSolo((v) => !v)}>
                  Solo-friendly
                </QuickChip>
                <QuickChip active={free} onClick={() => setFree((v) => !v)}>
                  Free
                </QuickChip>
              </div>
            )}
          </div>

          {/* Scrollable Feed Body */}
          <div className="flex-1 overflow-y-auto px-3 py-3 lg:px-4">
            {mode === 'live' ? (
              filteredEvents.length > 0 ? (
                <div className="space-y-2.5">
                  {filteredEvents.map((ev) => {
                    const info = getEventTimeInfo(ev.startsAtIso, nowMs)
                    const active = selectedId === ev.id
                    const dist = distanceFor(ev.latitude, ev.longitude)

                    return (
                      <div
                        key={ev.id}
                        onMouseEnter={() => setHoveredId(ev.id)}
                        onMouseLeave={() => setHoveredId(null)}
                        onClick={() => setSelectedId(ev.id)}
                        className={`group cursor-pointer rounded-2xl border p-3.5 transition-all ${
                          active
                            ? 'border-[#0A0A0A] bg-[#F6F6F5] shadow-sm'
                            : 'border-black/10 bg-white hover:border-black/30 hover:bg-[#FAF9F7]'
                        }`}
                      >
                        <div className="flex gap-3">
                          {/* Compact Thumbnail */}
                          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#F6F6F5]">
                            <CommunityCover
                              src={ev.coverImage}
                              name={ev.clubName}
                              category={ev.category}
                              sizes="64px"
                              variant="thumb"
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            {/* Relative Countdown + Distance + Category */}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                  info.isLivePulse
                                    ? 'bg-[#0A0A0A] text-white'
                                    : 'bg-[#F6F6F5] text-[#404040]'
                                }`}
                              >
                                {info.isLivePulse && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                )}
                                {info.relativeLabel}
                              </span>
                              {dist && (
                                <span className="font-mono text-[10px] font-medium text-[#525252]">
                                  {dist}
                                </span>
                              )}
                              <span className="font-mono text-[10px] uppercase text-[#737373]">
                                · {getCategoryLabel(ev.category)}
                              </span>
                            </div>

                            <h2 className="mt-1 truncate text-sm font-semibold text-[#0A0A0A]">
                              {ev.title}
                            </h2>
                            <p className="truncate text-xs text-[#525252]">{ev.clubName}</p>
                            <p className="mt-1 flex items-center gap-1 truncate text-xs text-[#737373]">
                              <MapPin className="h-3 w-3 shrink-0" />
                              <span className="truncate">{ev.place}</span>
                            </p>
                          </div>
                        </div>

                        {/* Card Footer Action Row */}
                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-black/5 pt-2.5">
                          <div className="font-mono text-[11px] text-[#525252]">
                            {ev.hostedEventSlug ? (
                              ev.isFull ? (
                                <span>
                                  Full · {ev.waitlistCount > 0 ? `${ev.waitlistCount} waiting` : 'Waitlist open'}
                                </span>
                              ) : ev.spotsLeft !== null ? (
                                <span className="font-semibold text-[#0A0A0A]">
                                  {ev.spotsLeft} {ev.spotsLeft === 1 ? 'spot' : 'spots'} left
                                </span>
                              ) : (
                                <span>Open RSVP</span>
                              )
                            ) : (
                              <span>{ev.timeLabel}</span>
                            )}
                          </div>

                          <div
                            className="flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {ev.clubSlug && (
                              <Link
                                href={`/communities/${ev.clubSlug}`}
                                className="rounded-full px-2.5 py-1.5 text-xs font-medium text-[#525252] transition-colors hover:bg-black/5 hover:text-[#0A0A0A]"
                              >
                                Club
                              </Link>
                            )}

                            {ev.hostedEventSlug ? (
                              <Link
                                href={`/e/${ev.hostedEventSlug}`}
                                className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0A0A0A] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-85"
                              >
                                {ev.isFull
                                  ? 'Waitlist'
                                  : ev.priceCents && ev.priceCents > 0
                                    ? `Ticket · ${formatSgd(ev.priceCents)}`
                                    : 'RSVP'}
                                <ArrowRight className="h-3 w-3" />
                              </Link>
                            ) : ev.externalUrl ? (
                              <a
                                href={ev.externalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-8 items-center gap-1 rounded-full border border-black/15 bg-white px-3 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] hover:bg-[#F6F6F5]"
                              >
                                {formatJoinPlatform(ev.joinPlatform)}
                                <ArrowUpRight className="h-3 w-3" />
                              </a>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-black/10 bg-[#F6F6F5] px-5 py-10 text-center">
                  <p className="text-sm font-semibold text-[#0A0A0A]">
                    No sessions match this window
                  </p>
                  <p className="mt-1 text-xs text-[#525252]">
                    Try expanding to the full week or browsing all {communities.length} Singapore
                    clubs.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTimeFilter('all')
                        setCategory(null)
                        setQuery('')
                      }}
                      className="rounded-full bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-white"
                    >
                      Show full week
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('clubs')}
                      className="rounded-full border border-black/15 bg-white px-4 py-2 text-xs font-semibold text-[#0A0A0A]"
                    >
                      Browse all clubs
                    </button>
                  </div>
                </div>
              )
            ) : filteredClubs.length > 0 ? (
              <div className="space-y-2.5">
                {filteredClubs.map((club) => {
                  const active = selectedId === club.slug
                  const dist = distanceFor(club.latitude, club.longitude)

                  return (
                    <div
                      key={club.slug}
                      onMouseEnter={() => setHoveredId(club.slug)}
                      onMouseLeave={() => setHoveredId(null)}
                      onClick={() => setSelectedId(club.slug)}
                      className={`cursor-pointer rounded-2xl border p-3.5 transition-all ${
                        active
                          ? 'border-[#0A0A0A] bg-[#F6F6F5]'
                          : 'border-black/10 bg-white hover:border-black/30 hover:bg-[#FAF9F7]'
                      }`}
                    >
                      <div className="flex gap-3">
                        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#F6F6F5]">
                          <CommunityCover
                            src={club.coverImage}
                            name={club.name}
                            category={club.category}
                            sizes="64px"
                            variant="thumb"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                              {getCategoryLabel(club.category)}
                              {dist ? ` · ${dist}` : ''}
                            </span>
                            {club.priceType === 'free' && (
                              <span className="rounded-full bg-[#0A0A0A] px-2 py-0.5 font-mono text-[9px] font-semibold uppercase text-white">
                                Free
                              </span>
                            )}
                          </div>
                          <Link
                            href={`/communities/${club.slug}`}
                            onClick={(e) => e.stopPropagation()}
                            className="mt-0.5 block truncate text-sm font-semibold text-[#0A0A0A] hover:underline"
                          >
                            {club.name}
                          </Link>
                          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[#525252]">
                            <Clock className="h-3 w-3 shrink-0 text-[#737373]" />
                            <span className="truncate">{club.usualSchedule}</span>
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[#737373]">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span className="truncate">
                              {club.meetingPoint || club.usualArea}
                            </span>
                          </p>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-black/10 bg-[#F6F6F5] px-5 py-10 text-center">
                <p className="text-sm font-semibold text-[#0A0A0A]">No clubs match your filters</p>
                <button
                  type="button"
                  onClick={() => {
                    setCategory(null)
                    setRegion(null)
                    setBeginner(false)
                    setSolo(false)
                    setFree(false)
                    setQuery('')
                  }}
                  className="mt-3 rounded-full bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-white"
                >
                  Reset filters
                </button>
              </div>
            )}
          </div>

          {/* Rail Footer Utility Strip */}
          <div className="flex items-center justify-between gap-2 border-t border-black/10 px-4 py-3 text-xs">
            <Link
              href="/this-week"
              className="inline-flex items-center gap-1.5 font-medium text-[#525252] transition-colors hover:text-[#0A0A0A]"
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Full 7-day board
            </Link>
            <Link
              href="/host/new"
              className="inline-flex items-center gap-1 font-semibold text-[#0A0A0A] hover:underline"
            >
              <Plus className="h-3.5 w-3.5" />
              Host a session
            </Link>
          </div>
        </aside>
      </div>

      {/* Footer below fold on mobile */}
      <div className="lg:hidden">
        <SiteFooter />
      </div>
    </div>
  )
}

function QuickChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-7 shrink-0 rounded-full border px-2.5 text-[11px] font-semibold transition-colors ${
        active
          ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
          : 'border-black/15 bg-white text-[#404040] hover:border-black/40'
      }`}
    >
      {children}
    </button>
  )
}

function SelectedLiveEventCard({
  event,
  nowMs,
  distanceLabel,
  onClose,
}: {
  event: LiveMapEvent
  nowMs: number
  distanceLabel: string | null
  onClose: () => void
}) {
  const info = getEventTimeInfo(event.startsAtIso, nowMs)

  return (
    <div className="rounded-2xl border border-black/15 bg-white p-4 shadow-[0_18px_48px_rgba(10,10,10,0.22)]">
      <div className="flex gap-3.5">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#F6F6F5]">
          <CommunityCover
            src={event.coverImage}
            name={event.clubName}
            category={event.category}
            sizes="80px"
            variant="thumb"
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                info.isLivePulse ? 'bg-[#0A0A0A] text-white' : 'bg-[#F6F6F5] text-[#404040]'
              }`}
            >
              {info.isLivePulse && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
              {info.relativeLabel}
              {distanceLabel ? ` · ${distanceLabel}` : ''}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close session preview"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#737373] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="mt-1 truncate text-sm font-semibold text-[#0A0A0A]">{event.title}</p>
          <p className="truncate text-xs text-[#525252]">{event.clubName}</p>
          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[#737373]">
            <MapPin className="h-3 w-3 shrink-0" />
            <span className="truncate">{event.place}</span>
          </p>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {event.hostedEventSlug ? (
              <Link
                href={`/e/${event.hostedEventSlug}`}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0A0A0A] px-3.5 text-xs font-semibold text-white hover:opacity-85"
              >
                {event.isFull
                  ? 'Join waitlist'
                  : event.priceCents && event.priceCents > 0
                    ? `Get ticket · ${formatSgd(event.priceCents)}`
                    : '1-Tap RSVP'}
                <ArrowRight className="h-3 w-3" />
              </Link>
            ) : event.externalUrl ? (
              <a
                href={event.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0A0A0A] px-3.5 text-xs font-semibold text-white hover:opacity-85"
              >
                Join via {formatJoinPlatform(event.joinPlatform)}
                <ArrowUpRight className="h-3 w-3" />
              </a>
            ) : null}

            {event.clubSlug && (
              <Link
                href={`/communities/${event.clubSlug}`}
                className="inline-flex h-8 items-center rounded-full border border-black/15 px-3 text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
              >
                Club details
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function SelectedClubCard({
  club,
  distanceLabel,
  onClose,
}: {
  club: DirectoryCommunity
  distanceLabel: string | null
  onClose: () => void
}) {
  return (
    <div className="rounded-2xl border border-black/15 bg-white p-4 shadow-[0_18px_48px_rgba(10,10,10,0.22)]">
      <div className="flex gap-3.5">
        <Link
          href={`/communities/${club.slug}`}
          className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#F6F6F5]"
        >
          <CommunityCover
            src={club.coverImage}
            name={club.name}
            category={club.category}
            sizes="80px"
            variant="thumb"
          />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Link
              href={`/communities/${club.slug}`}
              className="truncate text-sm font-semibold text-[#0A0A0A] hover:underline"
            >
              {club.name}
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close club preview"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#737373] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-0.5 font-mono text-[10px] uppercase text-[#737373]">
            {getCategoryLabel(club.category)}
            {distanceLabel ? ` · ${distanceLabel}` : ''}
          </p>
          <p className="mt-1 flex items-center gap-1 truncate text-xs text-[#525252]">
            <Clock className="h-3 w-3 shrink-0 text-[#737373]" />
            <span className="truncate">{club.usualSchedule}</span>
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <Link
              href={`/communities/${club.slug}`}
              className="inline-flex h-8 items-center rounded-full bg-[#0A0A0A] px-3.5 text-xs font-semibold text-white hover:opacity-85"
            >
              View details
            </Link>
            <a
              href={club.primaryJoinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1 rounded-full border border-black/15 px-3 text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
            >
              {formatJoinPlatform(club.joinPlatform)}
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
