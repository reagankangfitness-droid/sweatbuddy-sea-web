'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudRain,
  Hand,
  LocateFixed,
  MapPin,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  Sun,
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
  isWithinBounds,
  matchesTimeFilter,
  SG_CORRIDORS,
  type LiveBeaconStatus,
  type LiveMapBounds,
  type LiveMapEvent,
  type LiveStatusBeacon,
  type LiveTimeFilter,
} from '@/lib/live-map'
import { CommunityCover } from '@/components/directory/CommunityCover'
import {
  LiveMapCanvas,
  type MapCameraTarget,
  type UserCoordinates,
} from '@/components/directory/LiveMapCanvas'
import { HomeStorySections } from '@/components/directory/HomeStorySections'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { HeaderAccountMenu } from '@/components/account/HeaderAccountMenu'
import type { AreaActivityPulse } from '@/lib/site-presence'

export interface ScrubberDay {
  date: string
  label: string
  subLabel: string
}

interface LiveRadarHomeProps {
  liveEvents: LiveMapEvent[]
  scrubberDays: ScrubberDay[]
  communities: DirectoryCommunity[]
  serverNowMs: number
  initialActivityPulse?: AreaActivityPulse
  initialMode?: 'live' | 'clubs'
  initialQuery?: string
  initialCategory?: string | null
  initialRegion?: string | null
  initialWhen?: string | null
  initialBeginner?: boolean
  initialSolo?: boolean
  initialFree?: boolean
}

const VISITOR_TOKEN_KEY = 'sb_visitor_token'
const VISITOR_NAME_KEY = 'sb_visitor_name'
const MY_PULSES_KEY = 'sb_my_pulses'
const PRESENCE_PING_KEY = 'sb_presence_ping_ms'
const PRESENCE_COOLDOWN_MS = 10 * 60 * 1000

function getOrCreateVisitorToken(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_TOKEN_KEY)
    if (existing && existing.length >= 8) return existing
    const created = `sbv_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`
    window.localStorage.setItem(VISITOR_TOKEN_KEY, created)
    return created
  } catch {
    return `sbv_${Date.now().toString(36)}`
  }
}

function formatBeaconMeta(beacon: LiveStatusBeacon, nowMs: number) {
  const minsAgo = Math.max(0, Math.round((nowMs - new Date(beacon.createdAt).getTime()) / 60_000))
  const agoLabel =
    minsAgo < 2 ? 'just now' : minsAgo < 60 ? `${minsAgo}m ago` : `${Math.floor(minsAgo / 60)}h ago`

  if (beacon.status === 'ON_DRY') {
    return {
      label: 'Dry & On',
      tone: 'emerald' as const,
      agoLabel,
    }
  }
  if (beacon.status === 'SHELTERED') {
    return {
      label: 'Moved to shelter',
      tone: 'amber' as const,
      agoLabel,
    }
  }
  return {
    label: 'Delayed 15m',
    tone: 'amber' as const,
    agoLabel,
  }
}

export function LiveRadarHome({
  liveEvents: initialLiveEvents,
  scrubberDays,
  communities,
  serverNowMs,
  initialActivityPulse,
  initialMode = 'live',
  initialQuery = '',
  initialCategory = null,
  initialRegion = null,
  initialWhen = null,
  initialBeginner = false,
  initialSolo = false,
  initialFree = false,
}: LiveRadarHomeProps) {
  const [eventsState, setEventsState] = useState<LiveMapEvent[]>(initialLiveEvents)
  const [mode, setMode] = useState<'live' | 'clubs'>(initialMode)
  const [timeFilter, setTimeFilter] = useState<LiveTimeFilter>('today')
  const [scrubberDate, setScrubberDate] = useState<string | null>(null)
  const [isPlayingScrubber, setIsPlayingScrubber] = useState(false)
  const [category, setCategory] = useState<string | null>(initialCategory)
  const [query, setQuery] = useState(initialQuery)

  // Club-mode secondary filters
  const [region, setRegion] = useState<string | null>(initialRegion)
  const [beginner, setBeginner] = useState(initialBeginner)
  const [solo, setSolo] = useState(initialSolo)
  const [free, setFree] = useState(initialFree)

  // Map interactivity state
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [rippledId, setRippledId] = useState<string | null>(null)
  const [activeCorridor, setActiveCorridor] = useState<string | null>(null)
  const [flyToTarget, setFlyToTarget] = useState<MapCameraTarget | null>(null)
  const [pendingViewportBounds, setPendingViewportBounds] = useState<LiveMapBounds | null>(null)
  const [activeBounds, setActiveBounds] = useState<LiveMapBounds | null>(null)
  const [userLocation, setUserLocation] = useState<UserCoordinates | null>(null)
  const [locating, setLocating] = useState(false)
  const [flyToUserKey, setFlyToUserKey] = useState(0)
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState(false)
  const [fullScreenMap, setFullScreenMap] = useState(false)
  const [nowMs, setNowMs] = useState(serverNowMs)
  const [activityPulse, setActivityPulse] = useState<AreaActivityPulse>(
    initialActivityPulse ?? {
      activeNearby: 0,
      browsingToday: 0,
      browsing7d: 0,
      membersCount: 0,
      goingThisWeek: 0,
      soloThisWeek: 0,
    },
  )
  const [pulseCardOpen, setPulseCardOpen] = useState(false)
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null)
  const sheetTouchStartYRef = useRef<number | null>(null)

  function openMobileSearch() {
    setMobileSheetExpanded(true)
    window.setTimeout(() => {
      mobileSearchInputRef.current?.focus()
    }, 240)
  }

  function handleSheetTouchStart(event: React.TouchEvent) {
    sheetTouchStartYRef.current = event.touches[0]?.clientY ?? null
  }

  function handleSheetTouchEnd(event: React.TouchEvent) {
    const startY = sheetTouchStartYRef.current
    sheetTouchStartYRef.current = null
    if (startY === null) return
    const endY = event.changedTouches[0]?.clientY ?? startY
    const deltaY = endY - startY
    if (deltaY < -36) setMobileSheetExpanded(true)
    else if (deltaY > 36) setMobileSheetExpanded(false)
  }

  function cycleMobileTimeFilter() {
    const order: LiveTimeFilter[] = ['today', 'tomorrow', 'weekend', 'all']
    setIsPlayingScrubber(false)
    setScrubberDate(null)
    const idx = order.indexOf(timeFilter)
    setTimeFilter(order[(idx + 1) % order.length])
  }

  // Anonymous visitor identity & 1-tap "I'm going" + Live Beacon state
  const [visitorToken, setVisitorToken] = useState<string>('')
  const [visitorName, setVisitorName] = useState<string>('')
  const [myPulses, setMyPulses] = useState<Record<string, { goingSolo: boolean }>>({})
  const [pulsePromptEventId, setPulsePromptEventId] = useState<string | null>(null)
  const [draftName, setDraftName] = useState('')
  const [draftSolo, setDraftSolo] = useState(false)
  const [pulseBusyId, setPulseBusyId] = useState<string | null>(null)

  const [beaconOpenEventId, setBeaconOpenEventId] = useState<string | null>(null)
  const [beaconNote, setBeaconNote] = useState('')
  const [beaconBusyId, setBeaconBusyId] = useState<string | null>(null)

  // Hydrate visitor identity from localStorage once on mount
  useEffect(() => {
    const token = getOrCreateVisitorToken()
    setVisitorToken(token)
    try {
      const savedName = window.localStorage.getItem(VISITOR_NAME_KEY) || ''
      if (savedName) {
        setVisitorName(savedName)
        setDraftName(savedName)
      }
      const savedPulses = window.localStorage.getItem(MY_PULSES_KEY)
      if (savedPulses) {
        setMyPulses(JSON.parse(savedPulses) as Record<string, { goingSolo: boolean }>)
      }
    } catch {
      // ignore storage errors
    }

    // Throttled anonymous presence heartbeat (at most once every 10 mins per browser)
    let shouldPing = true
    try {
      const lastPing = Number(window.sessionStorage.getItem(PRESENCE_PING_KEY) || '0')
      if (lastPing && Date.now() - lastPing < PRESENCE_COOLDOWN_MS) {
        shouldPing = false
      }
    } catch {
      // ignore storage errors
    }

    if (shouldPing) {
      fetch('/api/live/presence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visitorToken: token }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { ok?: boolean; pulse?: AreaActivityPulse } | null) => {
          if (data?.ok && data.pulse) {
            setActivityPulse(data.pulse)
            try {
              window.sessionStorage.setItem(PRESENCE_PING_KEY, String(Date.now()))
            } catch {
              // ignore storage errors
            }
          }
        })
        .catch(() => {
          // non-blocking heartbeat
        })
    }
  }, [])

  // Tick live countdowns every 60 seconds
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now())
    }, 60_000)
    return () => window.clearInterval(interval)
  }, [])

  // Interactive 7-day scrubber playback loop
  useEffect(() => {
    if (!isPlayingScrubber || scrubberDays.length === 0) return
    const timer = window.setInterval(() => {
      setScrubberDate((current) => {
        const idx = current ? scrubberDays.findIndex((d) => d.date === current) : -1
        const nextIdx = (idx + 1) % scrubberDays.length
        return scrubberDays[nextIdx].date
      })
    }, 1600)
    return () => window.clearInterval(timer)
  }, [isPlayingScrubber, scrubberDays])

  // Counts per day for scrubber activity bars
  const dayCounts = useMemo(() => {
    const map: Record<string, number> = {}
    let max = 1
    for (const ev of eventsState) {
      if (category && ev.category !== category) continue
      map[ev.date] = (map[ev.date] ?? 0) + 1
      if (map[ev.date] > max) max = map[ev.date]
    }
    return { map, max }
  }, [eventsState, category])

  // Counts for Today / Tomorrow / Weekend pills
  const timeCounts = useMemo(() => {
    let today = 0
    let tomorrow = 0
    let weekend = 0
    for (const ev of eventsState) {
      if (category && ev.category !== category) continue
      const info = getEventTimeInfo(ev.startsAtIso, nowMs)
      if (info.isToday) today++
      if (info.isTomorrow) tomorrow++
      if (info.isWeekend) weekend++
    }
    return { today, tomorrow, weekend }
  }, [eventsState, category, nowMs])

  // Filtered & optionally distance-sorted live events
  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = eventsState.filter((ev) => {
      if (category && ev.category !== category) return false
      if (scrubberDate) {
        if (ev.date !== scrubberDate) return false
      } else if (!matchesTimeFilter(ev.startsAtIso, timeFilter, nowMs)) {
        return false
      }
      if (activeBounds && !isWithinBounds(ev.latitude, ev.longitude, activeBounds)) {
        return false
      }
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
  }, [eventsState, category, scrubberDate, timeFilter, activeBounds, query, nowMs, userLocation])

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
    }).filter((c) => !activeBounds || isWithinBounds(c.latitude, c.longitude, activeBounds))

    if (userLocation) {
      return [...list].sort((a, b) => {
        const distA = haversineKm(userLocation.lat, userLocation.lng, a.latitude, a.longitude)
        const distB = haversineKm(userLocation.lat, userLocation.lng, b.latitude, b.longitude)
        return distA - distB
      })
    }

    return list
  }, [
    communities,
    query,
    category,
    region,
    initialWhen,
    beginner,
    solo,
    free,
    activeBounds,
    userLocation,
  ])

  const selectedEvent = useMemo(
    () => (mode === 'live' ? filteredEvents.find((e) => e.id === selectedId) ?? null : null),
    [mode, filteredEvents, selectedId],
  )

  const selectedClub = useMemo(
    () => (mode === 'clubs' ? filteredClubs.find((c) => c.slug === selectedId) ?? null : null),
    [mode, filteredClubs, selectedId],
  )

  useEffect(() => {
    if (!selectedId) return
    if (mode === 'live' && !filteredEvents.some((e) => e.id === selectedId)) {
      setSelectedId(null)
    } else if (mode === 'clubs' && !filteredClubs.some((c) => c.slug === selectedId)) {
      setSelectedId(null)
    }
  }, [mode, filteredEvents, filteredClubs, selectedId])

  function persistMyPulses(next: Record<string, { goingSolo: boolean }>) {
    setMyPulses(next)
    try {
      window.localStorage.setItem(MY_PULSES_KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
  }

  function triggerRipple(eventId: string) {
    setRippledId(eventId)
    window.setTimeout(() => {
      setRippledId((curr) => (curr === eventId ? null : curr))
    }, 900)
  }

  async function submitPulse(
    eventId: string,
    opts: { action: 'join' | 'leave'; firstName?: string; goingSolo?: boolean },
  ) {
    const token = visitorToken || getOrCreateVisitorToken()
    if (!visitorToken) setVisitorToken(token)

    const cleanName = (opts.firstName ?? visitorName).trim()
    if (opts.action === 'join' && !cleanName) {
      setPulsePromptEventId(eventId)
      return
    }

    if (opts.action === 'join' && cleanName !== visitorName) {
      setVisitorName(cleanName)
      setDraftName(cleanName)
      try {
        window.localStorage.setItem(VISITOR_NAME_KEY, cleanName)
      } catch {
        // ignore
      }
    }

    setPulseBusyId(eventId)
    try {
      const response = await fetch('/api/live/pulse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          occurrenceKey: eventId,
          visitorToken: token,
          firstName: cleanName || undefined,
          goingSolo: Boolean(opts.goingSolo),
          action: opts.action,
        }),
      })
      const data = (await response.json()) as {
        ok?: boolean
        error?: string
        pulseCount?: number
        soloCount?: number
        recentNames?: string[]
        isGoing?: boolean
        goingSolo?: boolean
      }

      if (!response.ok || !data.ok) {
        toast.error(data.error || 'Could not update your status right now.')
        return
      }

      setEventsState((prev) =>
        prev.map((ev) =>
          ev.id === eventId
            ? {
                ...ev,
                pulseCount: data.pulseCount ?? ev.pulseCount,
                soloCount: data.soloCount ?? ev.soloCount,
                recentNames: data.recentNames ?? ev.recentNames,
              }
            : ev,
        ),
      )

      const nextPulses = { ...myPulses }
      if (data.isGoing) {
        nextPulses[eventId] = { goingSolo: Boolean(data.goingSolo) }
        triggerRipple(eventId)
        toast.success(
          data.goingSolo
            ? "You're on the map (going solo — others can spot you!)"
            : "You're on the live map!",
        )
      } else {
        delete nextPulses[eventId]
        toast('Removed from live headcount')
      }
      persistMyPulses(nextPulses)
      setPulsePromptEventId(null)
    } catch {
      toast.error('Network error while updating status.')
    } finally {
      setPulseBusyId(null)
    }
  }

  function handlePulseButtonClick(eventId: string) {
    if (myPulses[eventId]) {
      void submitPulse(eventId, { action: 'leave' })
      return
    }
    // If first-time visitor, prompt cleanly for First Name + Going Solo toggle
    if (!visitorName) {
      setPulsePromptEventId(eventId)
      return
    }
    // Returning visitor: show quick inline solo toggle OR instant 1-tap join
    void submitPulse(eventId, { action: 'join', firstName: visitorName, goingSolo: draftSolo })
  }

  async function submitBeacon(eventId: string, status: LiveBeaconStatus) {
    const token = visitorToken || getOrCreateVisitorToken()
    if (!visitorToken) setVisitorToken(token)
    const reporter = (visitorName || draftName || 'Regular').trim()

    setBeaconBusyId(eventId)
    try {
      const response = await fetch('/api/live/beacon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          occurrenceKey: eventId,
          visitorToken: token,
          reportedBy: reporter,
          status,
          note: beaconNote.trim() || undefined,
        }),
      })
      const data = (await response.json()) as {
        ok?: boolean
        error?: string
        beacon?: LiveStatusBeacon
      }

      if (!response.ok || !data.ok || !data.beacon) {
        toast.error(data.error || 'Could not post live update.')
        return
      }

      setEventsState((prev) =>
        prev.map((ev) => (ev.id === eventId ? { ...ev, latestBeacon: data.beacon ?? null } : ev)),
      )
      triggerRipple(eventId)
      setBeaconOpenEventId(null)
      setBeaconNote('')
      toast.success('Live session status updated on the map')
    } catch {
      toast.error('Network error while posting status.')
    } finally {
      setBeaconBusyId(null)
    }
  }

  function handleCorridorJump(corridorSlug: string) {
    const corridor = SG_CORRIDORS.find((c) => c.slug === corridorSlug)
    if (!corridor) return
    setIsPlayingScrubber(false)
    setActiveBounds(null)
    setPendingViewportBounds(null)
    setActiveCorridor(corridor.slug)
    setFlyToTarget({
      lat: corridor.lat,
      lng: corridor.lng,
      zoom: corridor.zoom,
      key: Date.now(),
    })
  }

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
        const inSg =
          latitude > 1.1 && latitude < 1.52 && longitude > 103.55 && longitude < 104.15
        if (!inSg) {
          toast('Showing active sessions on the live map.')
          setLocating(false)
          return
        }
        setActiveCorridor(null)
        setActiveBounds(null)
        setPendingViewportBounds(null)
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
    setIsPlayingScrubber(false)
    setMode(nextMode)
    setSelectedId(null)
    setHoveredId(null)
  }

  const distanceFor = (lat: number, lng: number) =>
    userLocation ? formatDistanceKm(haversineKm(userLocation.lat, userLocation.lng, lat, lng)) : null

  const activeScrubberDay = scrubberDays.find((d) => d.date === scrubberDate) ?? null

  function scrollToMapStage() {
    if (typeof document === 'undefined') return
    const el = document.getElementById('live-map')
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  function handleFocusEventFromCards(eventId: string) {
    setMode('live')
    setSelectedId(eventId)
    scrollToMapStage()
  }

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[#FAF9F5] text-[#0A0A0A]">
      {/* SECTION 1 (Desktop & Tablet >=768px): Inverted Nomadtable-Style Typography Hero Banner */}
      <section className="relative hidden overflow-hidden bg-[#000000] text-[#F4EB7A] md:block">
        {/* Pure Achromatic Studio Gradient (zero brown/olive tint) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_85%_65%_at_50%_-15%,rgba(255,255,255,0.13)_0%,rgba(24,24,27,0.65)_42%,rgba(0,0,0,1)_80%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/[0.04] via-transparent to-black"
        />

        {/* Floating Transparent Navigation */}
        <SiteHeader variant="overlay" />

        <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-col items-center px-4 pb-8 pt-4 text-center sm:px-6 sm:pb-16 sm:pt-12 lg:px-8 lg:pb-20 lg:pt-14">
          {/* Live Status Pill (with real 7-day active SweatBuddies counter + tap-to-peek breakdown) */}
          <div className="relative flex flex-col items-center">
            <button
              type="button"
              onClick={() => setPulseCardOpen((prev) => !prev)}
              aria-expanded={pulseCardOpen}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] lowercase text-[#F4EB7A]/95 backdrop-blur-md transition-colors hover:border-[#F4EB7A]/50 sm:px-3.5 sm:py-1.5 sm:text-xs"
            >
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              <span>
                <strong className="font-semibold text-[#F4EB7A]">{eventsState.length}</strong>{' '}
                sessions this week
                {activityPulse.activeNearby > 0 && (
                  <>
                    {' · '}
                    <strong className="font-mono font-semibold text-[#F4EB7A]">
                      {activityPulse.activeNearby}
                    </strong>{' '}
                    sweatbuddies active nearby
                  </>
                )}
              </span>
            </button>

            {pulseCardOpen && (
              <div className="mt-2.5 w-full max-w-md rounded-2xl border border-white/15 bg-[#0A0A0A]/95 p-4 text-left text-white shadow-2xl backdrop-blur-xl">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#F4EB7A]">
                    [ Area pulse · last 7 days ]
                  </p>
                  <button
                    type="button"
                    onClick={() => setPulseCardOpen(false)}
                    aria-label="Close area pulse"
                    className="rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                    <p className="font-mono text-base font-bold text-[#F4EB7A]">
                      {activityPulse.browsingToday}
                    </p>
                    <p className="text-[11px] lowercase text-white/70">browsing today</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                    <p className="font-mono text-base font-bold text-white">
                      {activityPulse.goingThisWeek}
                    </p>
                    <p className="text-[11px] lowercase text-white/70">going this week</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                    <p className="font-mono text-base font-bold text-white">
                      {communities.length}
                    </p>
                    <p className="text-[11px] lowercase text-white/70">local crews</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Full-Width Lowercase Sweatbuddies Banner Wordmark in Butter Yellow */}
          <h1 className="mt-4 w-full text-center text-[clamp(2.85rem,12vw,9.25rem)] font-semibold lowercase leading-[0.9] tracking-[-0.055em] text-[#F4EB7A] sm:mt-6">
            sweat<span className="font-normal italic text-[#F4EB7A]">buddies</span>
          </h1>

          {/* Friendly Lowercase Subtitle */}
          <p className="mt-3.5 max-w-[330px] text-balance text-[13px] lowercase leading-relaxed text-[#F4EB7A]/90 sm:mt-6 sm:max-w-lg sm:text-base">
            the best connections happen in motion. go outside, join an activity, and find your
            people.
          </p>

          {/* Compact single-line trust strip on mobile (saves vertical height so the map peeks above the fold) */}
          <p className="mt-3.5 text-[11px] lowercase tracking-[0.01em] text-white/60 sm:hidden">
            <strong className="font-semibold text-[#F4EB7A]">{communities.length}+</strong> local
            crews · <strong className="font-semibold text-[#F4EB7A]">100%</strong> solo-friendly ·
            zero app
          </p>

          {/* Desktop Social-Proof Pills */}
          <div className="mt-6 hidden flex-wrap items-center justify-center gap-2 sm:flex">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1.5 text-xs lowercase text-[#F4EB7A]/90 backdrop-blur-xs">
              <strong className="font-semibold text-[#F4EB7A]">{communities.length}+</strong>
              local crews
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1.5 text-xs lowercase text-[#F4EB7A]/90 backdrop-blur-xs">
              <strong className="font-semibold text-[#F4EB7A]">100%</strong>
              solo-friendly
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1.5 text-xs lowercase text-[#F4EB7A]/90 backdrop-blur-xs">
              <strong className="font-semibold text-[#F4EB7A]">zero</strong>
              app download
            </span>
          </div>

          {/* Primary & Secondary Action Pills (side-by-side compact row on mobile, roomy pills on desktop) */}
          <div className="mt-5 grid w-full max-w-sm grid-cols-2 gap-2 sm:mt-8 sm:flex sm:max-w-none sm:flex-row sm:items-center sm:justify-center sm:gap-2.5">
            <button
              type="button"
              onClick={scrollToMapStage}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-[#F4EB7A] px-4 text-xs font-semibold lowercase text-[#000000] shadow-[0_6px_24px_rgba(0,0,0,0.4)] transition-colors hover:bg-[#EBE063] sm:h-12 sm:gap-2 sm:px-7 sm:text-sm"
            >
              <span>explore map</span>
              <ArrowDown className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            <Link
              href="/host/new"
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-white/25 bg-white/[0.06] px-4 text-xs font-semibold lowercase text-[#F4EB7A] backdrop-blur-xs transition-colors hover:border-[#F4EB7A] hover:bg-white/[0.12] sm:h-12 sm:gap-2 sm:px-7 sm:text-sm"
            >
              <span>host a session</span>
              <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* SECTION 2: Interactive Live Map Stage (Full-Bleed Nomadtable Map on Mobile, Framed Stage on Tablet/Desktop) */}
      <section
        id="live-map"
        className={
          fullScreenMap
            ? 'fixed inset-0 z-50 flex flex-col bg-white'
            : 'fixed inset-0 z-10 flex flex-col overflow-hidden bg-[#0A0A0A] md:static md:z-auto md:mx-auto md:w-full md:max-w-[1440px] md:scroll-mt-6 md:overflow-visible md:bg-transparent md:px-6 md:pb-12 md:pt-14 lg:px-8'
        }
      >
        <h1 className="sr-only md:hidden">sweatbuddies live fitness sessions map</h1>
        {!fullScreenMap && (
          <div className="mb-5 hidden flex-col gap-4 md:flex xl:flex-row xl:items-end xl:justify-between">
            <div>
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#525252]">
                [ Live map ]
              </p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-3xl">
                Find your crew to sweat with.
              </h2>
            </div>

            <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
              {/* Clean editorial search bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                }}
                className="flex w-full items-center gap-2 rounded-full border border-[#0A0A0A]/15 bg-white p-1 pl-3.5 transition-colors focus-within:border-[#0A0A0A] lg:w-[300px]"
              >
                <Search className="h-3.5 w-3.5 shrink-0 text-[#6B684E]" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search 5K run, padel, Pilates..."
                  aria-label="Search fitness sessions"
                  className="h-8 min-w-0 flex-1 bg-transparent text-xs text-[#0A0A0A] placeholder:text-[#8A847A] focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#6B684E] hover:bg-[#EFECE5] hover:text-[#0A0A0A]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </form>

              {/* 1-tap activity filter chips */}
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setCategory(null)}
                  className={`h-8 shrink-0 rounded-full px-3 text-xs font-medium transition-colors ${
                    category === null
                      ? 'bg-[#0A0A0A] text-[#F4EB7A]'
                      : 'border border-[#0A0A0A]/15 bg-white text-[#57534E] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
                  }`}
                >
                  All ({eventsState.length})
                </button>
                {DIRECTORY_CATEGORIES.map((cat) => {
                  const active = category === cat.slug
                  return (
                    <button
                      key={cat.slug}
                      type="button"
                      onClick={() => setCategory(active ? null : cat.slug)}
                      className={`h-8 shrink-0 rounded-full px-3 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[#0A0A0A] text-[#F4EB7A]'
                          : 'border border-[#0A0A0A]/15 bg-white text-[#57534E] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
                      }`}
                    >
                      {cat.shortLabel}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}
        <div
          className={`relative flex flex-col overflow-hidden ${
            fullScreenMap
              ? 'h-dvh w-full flex-1 rounded-none border-0 bg-white'
              : 'h-dvh w-full flex-1 bg-[#0A0A0A] md:h-auto md:flex-none md:rounded-2xl md:border md:border-[#0A0A0A]/15 md:bg-white md:shadow-[0_18px_50px_rgba(10,10,10,0.07)] lg:h-[660px] xl:h-[700px]'
          }`}
        >
          {/* Map Stage (Edge-to-Edge 100dvh on Mobile, Framed on Tablet/Desktop) */}
          <div
            className={`overflow-hidden transition-all duration-300 ${
              fullScreenMap
                ? 'relative h-[56dvh] min-h-[300px] w-full lg:absolute lg:inset-0 lg:h-full'
                : 'absolute inset-0 h-full w-full md:relative md:h-[52dvh] md:min-h-[360px] lg:absolute lg:inset-0 lg:h-full'
            }`}
          >
            <LiveMapCanvas
              mode={mode}
              liveEvents={filteredEvents}
              communities={filteredClubs}
              selectedId={selectedId}
              hoveredId={hoveredId}
              rippledId={rippledId}
              onSelect={setSelectedId}
              onHover={setHoveredId}
              onUserViewportChange={(bounds) => setPendingViewportBounds(bounds)}
              userLocation={userLocation}
              flyToUserKey={flyToUserKey}
              flyToTarget={flyToTarget}
              disableAutoFit={Boolean(activeBounds || activeCorridor || isPlayingScrubber)}
              isSingleDayView={Boolean(
                scrubberDate || timeFilter === 'today' || timeFilter === 'tomorrow',
              )}
              nowMs={nowMs}
            />

            {/* MOBILE NOMADTABLE-STYLE FLOATING TOP OVERLAY (<768px) */}
            <div
              className="pointer-events-none absolute inset-x-3 top-0 z-20 flex flex-col gap-2.5 pt-3 md:hidden"
              style={{ paddingTop: 'calc(env(safe-area-inset-top) + 0.65rem)' }}
            >
              {/* Floating Row 1: Search Circle · Centered Sweatbuddies Pill · Account */}
              <div className="pointer-events-auto flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={openMobileSearch}
                  aria-label="Search sessions and areas"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#0A0A0A]/90 text-[#F4EB7A] shadow-lg backdrop-blur-md transition-transform active:scale-95"
                >
                  <Search className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setMobileSheetExpanded(false)}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-white/15 bg-[#0A0A0A]/95 px-4 shadow-lg backdrop-blur-md"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                  <span className="text-sm font-semibold lowercase tracking-[-0.04em] text-white">
                    sweat<span className="font-normal italic text-[#F4EB7A]">buddies</span>
                  </span>
                </button>

                <HeaderAccountMenu variant="floating" />
              </div>

              {/* Floating Row 2: Compact Horizontal Filter Pills (hidden while expanded sheet covers map) */}
              {!mobileSheetExpanded && (
                <div className="no-scrollbar pointer-events-auto flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {mode === 'live' && (
                    <button
                      type="button"
                      onClick={cycleMobileTimeFilter}
                      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold shadow-md backdrop-blur-md transition-colors ${
                        scrubberDate !== null || timeFilter !== 'all'
                          ? 'bg-[#F4EB7A] text-[#000000]'
                          : 'border border-white/15 bg-[#0A0A0A]/90 text-white'
                      }`}
                    >
                      <CalendarDays className="h-3.5 w-3.5" />
                      {activeScrubberDay
                        ? activeScrubberDay.label
                        : timeFilter === 'today'
                          ? timeCounts.today > 0
                            ? `Today (${timeCounts.today})`
                            : 'Today'
                          : timeFilter === 'tomorrow'
                            ? `Tmr (${timeCounts.tomorrow})`
                            : timeFilter === 'weekend'
                              ? `Weekend (${timeCounts.weekend})`
                              : `This week (${eventsState.length})`}
                      <ChevronDown className="h-3 w-3 opacity-70" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setCategory(null)}
                    className={`inline-flex h-8 shrink-0 items-center rounded-full px-3 text-xs font-semibold shadow-md backdrop-blur-md transition-colors ${
                      category === null
                        ? 'border border-[#F4EB7A]/60 bg-[#0A0A0A]/95 text-[#F4EB7A]'
                        : 'border border-white/15 bg-[#0A0A0A]/90 text-white'
                    }`}
                  >
                    All sports
                  </button>

                  {DIRECTORY_CATEGORIES.map((cat) => {
                    const active = category === cat.slug
                    return (
                      <button
                        key={cat.slug}
                        type="button"
                        onClick={() => setCategory(active ? null : cat.slug)}
                        className={`inline-flex h-8 shrink-0 items-center rounded-full px-3 text-xs font-semibold shadow-md backdrop-blur-md transition-colors ${
                          active
                            ? 'bg-[#F4EB7A] text-[#000000]'
                            : 'border border-white/15 bg-[#0A0A0A]/90 text-white'
                        }`}
                      >
                        {cat.shortLabel}
                      </button>
                    )
                  })}

                  {pendingViewportBounds && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveBounds(pendingViewportBounds)
                        setPendingViewportBounds(null)
                        toast('Filtered to visible map area')
                      }}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#F4EB7A] px-3 text-xs font-semibold text-[#000000] shadow-md"
                    >
                      <Search className="h-3 w-3" />
                      Search area
                    </button>
                  )}

                  {activeBounds && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveBounds(null)
                        setPendingViewportBounds(null)
                        setActiveCorridor(null)
                      }}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-white/20 bg-[#0A0A0A]/90 px-2.5 text-xs font-semibold text-white shadow-md"
                    >
                      <X className="h-3 w-3" />
                      Reset
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* DESKTOP & TABLET Floating Top Controls (>=768px) */}
            <div className="pointer-events-none absolute inset-x-3 top-3 z-20 hidden flex-col gap-2 md:flex lg:left-[392px] lg:right-4 lg:top-4 xl:left-[428px]">
            {/* Row 1: Mode (mobile) + Time + Category */}
            <div className="no-scrollbar pointer-events-auto flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {/* Mobile mode switch */}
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

              {/* Time pills */}
              {mode === 'live' && (
                <div className="inline-flex shrink-0 items-center gap-1 rounded-full border border-black/10 bg-white/95 p-1 shadow-md backdrop-blur-md">
                  {(
                    [
                      {
                        key: 'today',
                        label: timeCounts.today > 0 ? `Today (${timeCounts.today})` : 'Today',
                        dot: true,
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
                      {
                        key: 'all',
                        label:
                          eventsState.length > 0
                            ? `This week (${eventsState.length})`
                            : 'This week',
                      },
                    ] as Array<{ key: LiveTimeFilter; label: string; dot?: boolean }>
                  ).map((pill) => (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => {
                        setIsPlayingScrubber(false)
                        setScrubberDate(null)
                        setTimeFilter(pill.key)
                      }}
                      className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors ${
                        !scrubberDate && timeFilter === pill.key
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

              {/* Category pills (shown inside map bar only in full-screen mode to avoid duplicate row) */}
              {fullScreenMap && (
                <div className="inline-flex shrink-0 items-center gap-1 rounded-full border border-black/10 bg-white/95 p-1 shadow-md backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => setCategory(null)}
                    className={`h-7 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors ${
                      category === null
                        ? 'bg-[#0A0A0A] text-[#F4EB7A]'
                        : 'text-[#404040] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]'
                    }`}
                  >
                    All
                  </button>
                  {DIRECTORY_CATEGORIES.map((cat) => {
                    const active = category === cat.slug
                    return (
                      <button
                        key={cat.slug}
                        type="button"
                        onClick={() => setCategory(active ? null : cat.slug)}
                        className={`h-7 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#0A0A0A] text-[#F4EB7A]'
                            : 'text-[#404040] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]'
                        }`}
                      >
                        {cat.shortLabel}
                      </button>
                    )
                  })}
                </div>
              )}
              {/* Fullscreen Map Toggle (Desktop) */}
              <button
                type="button"
                onClick={() => setFullScreenMap((prev) => !prev)}
                aria-label={fullScreenMap ? 'Exit full screen map' : 'Expand full screen map'}
                className="ml-auto hidden h-9 shrink-0 items-center gap-1.5 rounded-full border border-black/10 bg-white/95 px-3 text-xs font-semibold text-[#0A0A0A] shadow-md backdrop-blur-md transition-colors hover:border-[#0A0A0A] lg:inline-flex"
              >
                {fullScreenMap ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" />
                    Exit full screen
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" />
                    Full screen
                  </>
                )}
              </button>
            </div>

            {/* Row 2: 1-Tap Singapore MRT / Corridor Quick-Jump Chips + Search This Area */}
            <div className="no-scrollbar pointer-events-auto flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {pendingViewportBounds && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveBounds(pendingViewportBounds)
                    setPendingViewportBounds(null)
                    toast('Filtered to visible map area')
                  }}
                  className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-[#0A0A0A] bg-[#0A0A0A] px-3 text-[11px] font-semibold text-white shadow-md transition-transform active:scale-95"
                >
                  <Search className="h-3 w-3" />
                  Search this area
                </button>
              )}

              {activeBounds && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveBounds(null)
                    setPendingViewportBounds(null)
                    setActiveCorridor(null)
                  }}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-black/20 bg-white px-2.5 text-[11px] font-semibold text-[#0A0A0A] shadow-sm hover:border-[#0A0A0A]"
                >
                  <X className="h-3 w-3" />
                  Reset area
                </button>
              )}

              {SG_CORRIDORS.map((corridor) => (
                <button
                  key={corridor.slug}
                  type="button"
                  onClick={() => handleCorridorJump(corridor.slug)}
                  className={`inline-flex h-7 shrink-0 items-center rounded-full border px-2.5 text-[11px] font-medium shadow-sm backdrop-blur-md transition-colors ${
                    activeCorridor === corridor.slug
                      ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                      : 'border-black/10 bg-white/90 text-[#404040] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
                  }`}
                >
                  {corridor.label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive 7-Day Live Scrubber (Desktop bottom-center of map, hidden while preview card open) */}
          {mode === 'live' && !selectedEvent && scrubberDays.length > 0 && (
            <div className="pointer-events-none absolute bottom-5 left-[392px] right-[166px] z-20 hidden justify-center lg:flex xl:left-[428px]">
              <div className="no-scrollbar pointer-events-auto inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-black/10 bg-white/95 px-1.5 py-1.5 shadow-[0_10px_34px_rgba(10,10,10,0.14)] backdrop-blur-xl xl:gap-1.5 xl:px-2">
                <button
                  type="button"
                  onClick={() => {
                    if (isPlayingScrubber) {
                      setIsPlayingScrubber(false)
                    } else {
                      if (!scrubberDate) setScrubberDate(scrubberDays[0].date)
                      setIsPlayingScrubber(true)
                    }
                  }}
                  aria-label={isPlayingScrubber ? 'Pause week playback' : 'Play week timeline'}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0A0A0A] text-white transition-transform hover:scale-105"
                >
                  {isPlayingScrubber ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="ml-0.5 h-3.5 w-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsPlayingScrubber(false)
                    setScrubberDate(null)
                    setTimeFilter('all')
                  }}
                  className={`h-8 shrink-0 rounded-full px-2.5 text-[11px] font-semibold transition-colors xl:px-3 ${
                    scrubberDate === null && timeFilter === 'all'
                      ? 'bg-[#0A0A0A] text-white'
                      : 'text-[#525252] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]'
                  }`}
                >
                  All 7d
                </button>

                {scrubberDays.map((day, idx) => {
                  const count = dayCounts.map[day.date] ?? 0
                  const heightPct = Math.max(20, Math.round((count / dayCounts.max) * 100))
                  const isActive =
                    scrubberDate === day.date ||
                    (!scrubberDate &&
                      ((idx === 0 && timeFilter === 'today') ||
                        (idx === 1 && timeFilter === 'tomorrow')))

                  return (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => {
                        setIsPlayingScrubber(false)
                        if (idx === 0) {
                          setScrubberDate(null)
                          setTimeFilter('today')
                        } else if (idx === 1) {
                          setScrubberDate(null)
                          setTimeFilter('tomorrow')
                        } else {
                          setScrubberDate(scrubberDate === day.date ? null : day.date)
                        }
                      }}
                      title={`${day.label} (${day.subLabel}): ${count} sessions`}
                      className={`group flex h-8 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-semibold transition-all xl:gap-1.5 xl:px-2.5 ${
                        isActive
                          ? 'bg-[#0A0A0A] text-white shadow-sm'
                          : 'text-[#404040] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]'
                      }`}
                    >
                      <span>{day.label}</span>
                      <span className="flex h-3.5 w-1.5 items-end overflow-hidden rounded-full bg-black/10">
                        <span
                          style={{ height: `${count === 0 ? 0 : heightPct}%` }}
                          className={`w-full rounded-full transition-all ${
                            isActive ? 'bg-emerald-400' : 'bg-[#0A0A0A]'
                          }`}
                        />
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Floating 1-Tap Prompt when Today has no remaining sessions */}
          {mode === 'live' &&
            filteredEvents.length === 0 &&
            timeFilter === 'today' &&
            !scrubberDate &&
            eventsState.length > 0 &&
            !mobileSheetExpanded &&
            !pulseCardOpen && (
              <div className="pointer-events-none absolute inset-x-4 bottom-[232px] z-20 flex justify-center md:bottom-auto md:top-1/2 md:-translate-y-1/2 lg:left-[392px] lg:right-4 xl:left-[428px]">
                <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/15 bg-[#0A0A0A]/95 px-4 py-2.5 text-center shadow-[0_12px_36px_rgba(0,0,0,0.42)] backdrop-blur-xl">
                  <span className="text-xs font-medium text-white/90">
                    No sessions left today
                  </span>
                  <div className="flex items-center gap-1.5">
                    {timeCounts.tomorrow > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setScrubberDate(null)
                          setTimeFilter('tomorrow')
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-full bg-[#F4EB7A] px-3 text-[11px] font-semibold text-[#000000] transition-transform active:scale-95"
                      >
                        Tomorrow ({timeCounts.tomorrow})
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setScrubberDate(null)
                        setTimeFilter('all')
                      }}
                      className="inline-flex h-7 items-center rounded-full border border-white/20 bg-white/10 px-3 text-[11px] font-semibold text-white hover:border-[#F4EB7A] hover:text-[#F4EB7A]"
                    >
                      This week ({eventsState.length})
                    </button>
                  </div>
                </div>
              </div>
            )}

          {/* MOBILE SweatBuddies Editorial Area Pulse Ticker (bottom-left opposite Near me — non-intrusive, original SweatBuddies style) */}
          {activityPulse.activeNearby > 0 && (
            <div
              className={`absolute bottom-[174px] left-3.5 z-20 transition-opacity md:hidden ${
                mobileSheetExpanded || selectedEvent || selectedClub
                  ? 'pointer-events-none opacity-0'
                  : 'opacity-100'
              }`}
            >
              {pulseCardOpen && (
                <div className="mb-2.5 w-[272px] rounded-2xl border border-white/15 bg-[#0A0A0A]/95 p-3.5 text-white shadow-[0_14px_38px_rgba(0,0,0,0.48)] backdrop-blur-xl">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#F4EB7A]">
                      [ Area pulse · 7d ]
                    </span>
                    <button
                      type="button"
                      onClick={() => setPulseCardOpen(false)}
                      aria-label="Close area pulse"
                      className="rounded-full p-0.5 text-white/60 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-2">
                      <p className="font-mono text-sm font-bold text-[#F4EB7A]">
                        {activityPulse.browsingToday}
                      </p>
                      <p className="text-[10px] lowercase text-white/70">checked in today</p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-2">
                      <p className="font-mono text-sm font-bold text-white">
                        {activityPulse.activeNearby}
                      </p>
                      <p className="text-[10px] lowercase text-white/70">active this week</p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-2">
                      <p className="font-mono text-sm font-bold text-white">
                        {activityPulse.goingThisWeek}
                      </p>
                      <p className="text-[10px] lowercase text-white/70">going to sessions</p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-2">
                      <p className="font-mono text-sm font-bold text-white">
                        {communities.length}
                      </p>
                      <p className="text-[10px] lowercase text-white/70">local crews</p>
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2 text-[11px]">
                    <span className="lowercase text-white/60">real people, zero bots</span>
                    <Link
                      href="/me"
                      className="inline-flex items-center gap-1 font-semibold lowercase text-[#F4EB7A]"
                    >
                      join free
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setPulseCardOpen((prev) => !prev)}
                aria-expanded={pulseCardOpen}
                aria-label="View area activity pulse"
                className="inline-flex h-11 items-center gap-2 rounded-full border border-white/15 bg-[#0A0A0A]/95 px-3.5 text-xs text-white shadow-xl backdrop-blur-md transition-transform active:scale-95"
              >
                <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                <span className="font-mono font-bold text-[#F4EB7A]">
                  {activityPulse.activeNearby}
                </span>
                <span className="lowercase text-white/90">
                  {activityPulse.activeNearby === 1 ? 'sweatbuddy nearby' : 'sweatbuddies nearby'}
                </span>
              </button>
            </div>
          )}

          {/* Floating Near Me GPS Button (positioned above collapsed mobile sheet on <768px) */}
          <div
            className={`absolute z-20 transition-opacity ${
              mobileSheetExpanded || selectedEvent || selectedClub
                ? 'pointer-events-none opacity-0 md:pointer-events-auto md:opacity-100'
                : 'opacity-100'
            } bottom-[174px] right-3.5 md:bottom-7 md:right-14 lg:bottom-6 lg:right-14`}
          >
            <button
              type="button"
              onClick={handleNearMe}
              disabled={locating}
              aria-label="Center map near me"
              className={`inline-flex h-11 w-11 items-center justify-center gap-1.5 rounded-full border text-xs font-semibold shadow-xl backdrop-blur-md transition-all md:h-10 md:w-auto md:px-4 ${
                userLocation
                  ? 'border-[#F4EB7A] bg-[#F4EB7A] text-[#000000] md:border-[#0A0A0A] md:bg-[#0A0A0A] md:text-white'
                  : 'border-white/15 bg-[#0A0A0A]/90 text-[#F4EB7A] md:border-black/15 md:bg-white/95 md:text-[#0A0A0A] md:hover:border-[#0A0A0A]'
              }`}
            >
              <LocateFixed className={`h-4 w-4 md:h-3.5 md:w-3.5 ${locating ? 'animate-pulse' : ''}`} />
              <span className="hidden md:inline">{locating ? 'Locating…' : 'Near me'}</span>
            </button>
          </div>

          {/* Floating Selected Event / Club Map Preview Card */}
          {selectedEvent && (
            <div className="fixed inset-x-3 bottom-24 z-40 max-h-[68dvh] overflow-y-auto rounded-2xl md:bottom-3 lg:absolute lg:bottom-6 lg:left-[392px] lg:right-auto lg:z-30 lg:max-h-none lg:w-[390px] lg:overflow-visible xl:left-[428px] xl:w-[400px]">
              <SelectedLiveEventCard
                event={selectedEvent}
                nowMs={nowMs}
                distanceLabel={distanceFor(selectedEvent.latitude, selectedEvent.longitude)}
                isGoing={Boolean(myPulses[selectedEvent.id])}
                pulseBusy={pulseBusyId === selectedEvent.id}
                onTogglePulse={() => handlePulseButtonClick(selectedEvent.id)}
                beaconOpen={beaconOpenEventId === selectedEvent.id}
                beaconBusy={beaconBusyId === selectedEvent.id}
                beaconNote={beaconNote}
                onBeaconNoteChange={setBeaconNote}
                onToggleBeaconForm={() =>
                  setBeaconOpenEventId((curr) =>
                    curr === selectedEvent.id ? null : selectedEvent.id,
                  )
                }
                onSubmitBeacon={(status) => void submitBeacon(selectedEvent.id, status)}
                onClose={() => setSelectedId(null)}
              />
            </div>
          )}

          {selectedClub && (
            <div className="fixed inset-x-3 bottom-24 z-40 max-h-[68dvh] overflow-y-auto rounded-2xl md:bottom-3 lg:absolute lg:bottom-6 lg:left-[392px] lg:right-auto lg:z-30 lg:max-h-none lg:w-[370px] lg:overflow-visible xl:left-[428px] xl:w-[380px]">
              <SelectedClubCard
                club={selectedClub}
                distanceLabel={distanceFor(selectedClub.latitude, selectedClub.longitude)}
                onClose={() => setSelectedId(null)}
              />
            </div>
          )}
        </div>

        {/* DESKTOP FLOATING LEFT RAIL + MOBILE NOMADTABLE 2-STATE SWIPE SHEET */}
        <aside
          className={`flex w-full min-w-0 max-w-full flex-col transition-all duration-300 md:relative md:inset-auto md:z-20 md:-mt-5 md:h-auto md:flex-1 md:rounded-t-3xl md:border-t md:border-black/10 md:bg-white md:text-[#0A0A0A] md:shadow-[0_-10px_35px_rgba(10,10,10,0.1)] lg:pointer-events-auto lg:absolute lg:bottom-4 lg:left-4 lg:top-4 lg:mt-0 lg:w-[360px] lg:rounded-3xl lg:border lg:bg-white/95 lg:shadow-[0_18px_50px_rgba(10,10,10,0.14)] lg:backdrop-blur-xl xl:w-[396px] ${
            mobileSheetExpanded
              ? 'fixed inset-x-0 bottom-0 top-[calc(env(safe-area-inset-top)+4.5rem)] z-30 overflow-hidden rounded-t-[28px] border-t border-white/15 bg-[#111113] shadow-[0_-16px_50px_rgba(0,0,0,0.5)]'
              : 'fixed inset-x-0 bottom-0 z-30 h-[156px] overflow-hidden rounded-t-[28px] border-t border-white/15 bg-[#111113]/95 text-white shadow-[0_-12px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl'
          }`}
          aria-label="Live sessions feed"
        >
          {/* MOBILE (<768px) NOMADTABLE COLLAPSED & EXPANDED SHEET HEADER */}
          <div
            onTouchStart={handleSheetTouchStart}
            onTouchEnd={handleSheetTouchEnd}
            className={`shrink-0 md:hidden ${
              mobileSheetExpanded
                ? 'border-b border-white/10 bg-[#111113] px-4 pb-3.5 pt-2.5 text-white'
                : 'flex flex-col items-center px-4 pt-2.5 text-center text-white'
            }`}
          >
            {!mobileSheetExpanded ? (
              <button
                type="button"
                onClick={() => setMobileSheetExpanded(true)}
                aria-label="Expand session list"
                className="flex w-full flex-col items-center pb-2 focus-visible:outline-none"
              >
                <span className="h-1 w-10 rounded-full bg-white/30" aria-hidden="true" />
                <p className="mt-3 text-base font-semibold tracking-[-0.02em] text-white">
                  {mode === 'live'
                    ? filteredEvents.length === 0 && timeFilter === 'today' && !scrubberDate
                      ? 'No more sessions today'
                      : `${filteredEvents.length} ${filteredEvents.length === 1 ? 'session' : 'sessions'} ${
                          activeScrubberDay
                            ? `on ${activeScrubberDay.label}`
                            : timeFilter === 'today'
                              ? 'happening today'
                              : timeFilter === 'tomorrow'
                                ? 'tomorrow'
                                : timeFilter === 'weekend'
                                  ? 'this weekend'
                                  : 'this week'
                        }`
                    : `${filteredClubs.length} ${filteredClubs.length === 1 ? 'club' : 'clubs'} in this area`}
                </p>
                <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#F4EB7A]">
                  <ChevronUp className="h-3.5 w-3.5" />
                  {mode === 'live' &&
                  filteredEvents.length === 0 &&
                  timeFilter === 'today' &&
                  !scrubberDate
                    ? `Swipe up for ${eventsState.length} sessions this week`
                    : 'Swipe up or tap to browse & filter'}
                </span>
              </button>
            ) : (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="w-16" />
                  <button
                    type="button"
                    onClick={() => setMobileSheetExpanded(false)}
                    aria-label="Collapse to map view"
                    className="h-1 w-10 rounded-full bg-white/30"
                  />
                  <button
                    type="button"
                    onClick={() => setMobileSheetExpanded(false)}
                    className="inline-flex h-7 items-center gap-1 rounded-full border border-white/15 bg-white/[0.08] px-2.5 text-[11px] font-semibold text-[#F4EB7A]"
                  >
                    Map
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                </div>

                <h2 className="mt-2.5 text-center text-lg font-semibold tracking-[-0.02em] text-white">
                  {mode === 'live'
                    ? `${filteredEvents.length} ${filteredEvents.length === 1 ? 'session' : 'sessions'} ${
                        activeScrubberDay
                          ? `on ${activeScrubberDay.label}`
                          : timeFilter === 'today'
                            ? 'happening today'
                            : timeFilter === 'tomorrow'
                              ? 'tomorrow'
                              : timeFilter === 'weekend'
                                ? 'this weekend'
                                : 'this week'
                      }`
                    : `${filteredClubs.length} independent ${filteredClubs.length === 1 ? 'club' : 'clubs'}`}
                </h2>

                {/* Search inside expanded sheet */}
                <div className="relative mt-3">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
                  <input
                    ref={mobileSearchInputRef}
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      mode === 'live'
                        ? 'Search runs, padel, Pilates, areas…'
                        : 'Search clubs, areas, pace…'
                    }
                    aria-label="Search live sessions and clubs"
                    className="h-10 w-full rounded-full border border-white/15 bg-white/10 pl-10 pr-9 text-xs text-white placeholder:text-white/50 focus:border-[#F4EB7A] focus:outline-none"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Nomadtable-style vertical date tiles */}
                {mode === 'live' && scrubberDays.length > 0 && (
                  <div className="no-scrollbar mt-3 flex items-center gap-2 overflow-x-auto pb-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayingScrubber(false)
                        setScrubberDate(null)
                        setTimeFilter('all')
                      }}
                      className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl border text-center transition-colors ${
                        scrubberDate === null && timeFilter === 'all'
                          ? 'border-[#F4EB7A] bg-[#F4EB7A] text-[#000000]'
                          : 'border-white/15 bg-white/[0.07] text-white/80'
                      }`}
                    >
                      <span className="text-[10px] font-medium opacity-75">All</span>
                      <span className="text-sm font-bold leading-tight">7d</span>
                    </button>
                    {scrubberDays.map((day, idx) => {
                      const isActive =
                        scrubberDate === day.date ||
                        (!scrubberDate &&
                          ((idx === 0 && timeFilter === 'today') ||
                            (idx === 1 && timeFilter === 'tomorrow')))
                      const dayNum = day.subLabel.split(' ')[0] || day.subLabel
                      return (
                        <button
                          key={day.date}
                          type="button"
                          onClick={() => {
                            setIsPlayingScrubber(false)
                            if (idx === 0) {
                              setScrubberDate(null)
                              setTimeFilter('today')
                            } else if (idx === 1) {
                              setScrubberDate(null)
                              setTimeFilter('tomorrow')
                            } else {
                              setScrubberDate(scrubberDate === day.date ? null : day.date)
                            }
                          }}
                          className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl border text-center transition-colors ${
                            isActive
                              ? 'border-[#F4EB7A] bg-[#F4EB7A] text-[#000000]'
                              : 'border-white/15 bg-white/[0.07] text-white/85'
                          }`}
                        >
                          <span className="text-[10px] font-medium opacity-75">{day.label}</span>
                          <span className="text-sm font-bold leading-tight">{dayNum}</span>
                        </button>
                      )
                    })}
                  </div>
                )}

                {/* Mode + Category strip inside expanded sheet */}
                <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => switchMode(mode === 'live' ? 'clubs' : 'live')}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-3 text-xs font-semibold text-white"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {mode === 'live' ? `Live (${eventsState.length})` : `Clubs (${communities.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategory(null)}
                    className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold ${
                      category === null
                        ? 'bg-[#F4EB7A] text-[#000000]'
                        : 'border border-white/15 bg-white/[0.07] text-white/85'
                    }`}
                  >
                    All
                  </button>
                  {DIRECTORY_CATEGORIES.map((cat) => {
                    const active = category === cat.slug
                    return (
                      <button
                        key={cat.slug}
                        type="button"
                        onClick={() => setCategory(active ? null : cat.slug)}
                        className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold ${
                          active
                            ? 'bg-[#F4EB7A] text-[#000000]'
                            : 'border border-white/15 bg-white/[0.07] text-white/85'
                        }`}
                      >
                        {cat.shortLabel}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* TABLET & DESKTOP Rail Header (>=768px) */}
          <div className="hidden border-b border-black/10 px-4 pb-3.5 pt-3 md:block lg:px-5 lg:pt-4">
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
                Live sessions ({eventsState.length})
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
                <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-[#0A0A0A]">
                  {mode === 'live' ? (
                    <>
                      <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                      <span className="truncate">
                        {filteredEvents.length}{' '}
                        {filteredEvents.length === 1 ? 'session' : 'sessions'}{' '}
                        {activeScrubberDay
                          ? `on ${activeScrubberDay.label} (${activeScrubberDay.subLabel})`
                          : timeFilter === 'today'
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
                      {filteredClubs.length} independent{' '}
                      {filteredClubs.length === 1 ? 'club' : 'clubs'}
                    </span>
                  )}
                </h2>
                <p className="mt-0.5 text-xs text-[#737373]">
                  {activeBounds
                    ? 'Filtered to visible map area'
                    : userLocation
                      ? 'Sorted nearest to you'
                      : mode === 'live'
                        ? timeCounts.today > 0
                          ? `${timeCounts.today} happening today · Tap "I'm going" to pulse live`
                          : 'Tap "I\'m going" on any session to join the live map'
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

            {/* Mobile 7-Day Scrubber Strip */}
            {mode === 'live' && scrubberDays.length > 0 && (
              <div className="no-scrollbar mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:hidden">
                <button
                  type="button"
                  onClick={() => {
                    if (isPlayingScrubber) {
                      setIsPlayingScrubber(false)
                    } else {
                      if (!scrubberDate) setScrubberDate(scrubberDays[0].date)
                      setIsPlayingScrubber(true)
                    }
                  }}
                  aria-label={isPlayingScrubber ? 'Pause timeline' : 'Play week timeline'}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0A0A0A] text-white"
                >
                  {isPlayingScrubber ? (
                    <Pause className="h-3 w-3" />
                  ) : (
                    <Play className="ml-0.5 h-3 w-3" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlayingScrubber(false)
                    setScrubberDate(null)
                    setTimeFilter('all')
                  }}
                  className={`h-7 shrink-0 rounded-full border px-2.5 text-[11px] font-semibold ${
                    scrubberDate === null && timeFilter === 'all'
                      ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                      : 'border-black/15 bg-white text-[#404040]'
                  }`}
                >
                  All 7d
                </button>
                {scrubberDays.map((day, idx) => {
                  const count = dayCounts.map[day.date] ?? 0
                  const isActive =
                    scrubberDate === day.date ||
                    (!scrubberDate &&
                      ((idx === 0 && timeFilter === 'today') ||
                        (idx === 1 && timeFilter === 'tomorrow')))
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => {
                        setIsPlayingScrubber(false)
                        if (idx === 0) {
                          setScrubberDate(null)
                          setTimeFilter('today')
                        } else if (idx === 1) {
                          setScrubberDate(null)
                          setTimeFilter('tomorrow')
                        } else {
                          setScrubberDate(scrubberDate === day.date ? null : day.date)
                        }
                      }}
                      className={`h-7 shrink-0 rounded-full border px-2.5 text-[11px] font-semibold ${
                        isActive
                          ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                          : 'border-black/15 bg-white text-[#404040]'
                      }`}
                    >
                      {day.label}
                      {count > 0 && (
                        <span className="ml-1 font-mono text-[10px] opacity-70">{count}</span>
                      )}
                    </button>
                  )
                })}
              </div>
            )}

            {/* Search input (hidden on mobile normal view where top search bar is already shown) */}
            <div className={fullScreenMap ? 'relative mt-3' : 'relative mt-3 hidden lg:block'}>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#737373]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  mode === 'live'
                    ? 'Search runs, padel, Pilates, areas…'
                    : 'Search clubs, areas, pace…'
                }
                aria-label="Search live sessions and clubs"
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
                  aria-label="Filter by area"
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

          {/* Scrollable Feed Body (hidden on mobile when sheet is collapsed so ~80% of screen stays pure live map) */}
          <div
            className={`flex-1 overflow-y-auto bg-[#FAF9F5] px-3 pb-28 pt-3 md:block md:max-h-[420px] md:bg-transparent md:pb-3 lg:max-h-none lg:px-4 ${
              mobileSheetExpanded ? 'block' : 'hidden md:block'
            }`}
          >
            {mode === 'live' ? (
              filteredEvents.length > 0 ? (
                <div className="space-y-2.5">
                  {filteredEvents.map((ev) => {
                    const info = getEventTimeInfo(ev.startsAtIso, nowMs)
                    const active = selectedId === ev.id
                    const dist = distanceFor(ev.latitude, ev.longitude)
                    const totalGoing = ev.confirmedRsvpCount + ev.pulseCount
                    const isMyPulse = Boolean(myPulses[ev.id])
                    const showNamePrompt = pulsePromptEventId === ev.id
                    const showBeaconPicker = beaconOpenEventId === ev.id
                    const beaconMeta = ev.latestBeacon
                      ? formatBeaconMeta(ev.latestBeacon, nowMs)
                      : null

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

                        {/* Live Social Proof + Weather Beacon Strip */}
                        {(totalGoing > 0 || beaconMeta) && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                            {totalGoing > 0 && (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F6F5] px-2.5 py-0.5 font-medium text-[#0A0A0A]">
                                {ev.recentNames.length > 0 && (
                                  <span className="flex -space-x-1">
                                    {ev.recentNames.slice(0, 3).map((name, idx) => (
                                      <span
                                        key={`${name}-${idx}`}
                                        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-white bg-[#0A0A0A] font-mono text-[9px] font-bold uppercase text-white"
                                      >
                                        {name.charAt(0)}
                                      </span>
                                    ))}
                                  </span>
                                )}
                                <span>
                                  <strong>{totalGoing}</strong> going
                                  {ev.soloCount > 0 ? ` · ${ev.soloCount} solo` : ''}
                                </span>
                              </span>
                            )}

                            {beaconMeta && ev.latestBeacon && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ${
                                  beaconMeta.tone === 'emerald'
                                    ? 'bg-emerald-50 text-emerald-800'
                                    : 'bg-amber-50 text-amber-800'
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    beaconMeta.tone === 'emerald'
                                      ? 'bg-emerald-500'
                                      : 'bg-amber-500'
                                  }`}
                                />
                                {beaconMeta.label}
                                {ev.latestBeacon.note ? ` · ${ev.latestBeacon.note}` : ''}
                                <span className="opacity-70">({beaconMeta.agoLabel})</span>
                              </span>
                            )}
                          </div>
                        )}

                        {/* Inline 1-Line First-Name + Going Solo Prompt */}
                        {showNamePrompt && (
                          <form
                            onClick={(e) => e.stopPropagation()}
                            onSubmit={(e) => {
                              e.preventDefault()
                              void submitPulse(ev.id, {
                                action: 'join',
                                firstName: draftName,
                                goingSolo: draftSolo,
                              })
                            }}
                            className="mt-2.5 rounded-xl border border-black/15 bg-[#F6F6F5] p-2.5"
                          >
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                required
                                autoFocus
                                value={draftName}
                                onChange={(e) => setDraftName(e.target.value)}
                                placeholder="Your first name"
                                className="h-8 min-w-0 flex-1 rounded-full border border-black/15 bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                              />
                              <button
                                type="submit"
                                disabled={pulseBusyId === ev.id}
                                className="h-8 shrink-0 rounded-full bg-[#0A0A0A] px-3 text-xs font-semibold text-white disabled:opacity-50"
                              >
                                {pulseBusyId === ev.id ? '…' : 'Count me in'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setPulsePromptEventId(null)}
                                aria-label="Cancel"
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#737373] hover:text-[#0A0A0A]"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <label className="mt-2 flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#404040]">
                              <input
                                type="checkbox"
                                checked={draftSolo}
                                onChange={(e) => setDraftSolo(e.target.checked)}
                                className="h-3.5 w-3.5 accent-[#0A0A0A]"
                              />
                              Going solo (lets other solo folks know they won&apos;t be alone)
                            </label>
                          </form>
                        )}

                        {/* Inline Live Weather / Status Beacon Picker */}
                        {showBeaconPicker && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="mt-2.5 rounded-xl border border-black/15 bg-[#F6F6F5] p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#525252]">
                                Post live ground update
                              </p>
                              <button
                                type="button"
                                onClick={() => setBeaconOpenEventId(null)}
                                className="text-[#737373] hover:text-[#0A0A0A]"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <input
                              type="text"
                              value={beaconNote}
                              onChange={(e) => setBeaconNote(e.target.value)}
                              placeholder="Optional note (e.g. Dry at Barrage shelter)"
                              className="mt-1.5 h-8 w-full rounded-full border border-black/15 bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                            />
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                disabled={beaconBusyId === ev.id}
                                onClick={() => void submitBeacon(ev.id, 'ON_DRY')}
                                className="inline-flex h-7 items-center gap-1 rounded-full bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <Sun className="h-3 w-3" />
                                Dry &amp; On
                              </button>
                              <button
                                type="button"
                                disabled={beaconBusyId === ev.id}
                                onClick={() => void submitBeacon(ev.id, 'SHELTERED')}
                                className="inline-flex h-7 items-center gap-1 rounded-full bg-amber-500 px-2.5 text-[11px] font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                              >
                                <CloudRain className="h-3 w-3" />
                                Sheltered
                              </button>
                              <button
                                type="button"
                                disabled={beaconBusyId === ev.id}
                                onClick={() => void submitBeacon(ev.id, 'DELAYED')}
                                className="inline-flex h-7 items-center gap-1 rounded-full border border-black/15 bg-white px-2.5 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#0A0A0A] disabled:opacity-50"
                              >
                                <Clock className="h-3 w-3" />
                                Delayed 15m
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Card Footer Action Row */}
                        <div
                          className="mt-3 flex items-center justify-between gap-2 border-t border-black/5 pt-2.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={pulseBusyId === ev.id}
                              onClick={() => handlePulseButtonClick(ev.id)}
                              className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-all disabled:opacity-50 ${
                                isMyPulse
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-black/15 bg-white text-[#0A0A0A] hover:border-[#0A0A0A] hover:bg-[#F6F6F5]'
                              }`}
                            >
                              {isMyPulse ? (
                                <>
                                  <Check className="h-3 w-3 stroke-[2.5]" />
                                  Going
                                </>
                              ) : (
                                <>
                                  <Hand className="h-3 w-3" />
                                  I&apos;m going
                                </>
                              )}
                            </button>

                            {info.isToday && (
                              <button
                                type="button"
                                onClick={() =>
                                  setBeaconOpenEventId((curr) => (curr === ev.id ? null : ev.id))
                                }
                                title="Post live weather or meeting spot update"
                                className="inline-flex h-8 items-center gap-1 rounded-full border border-black/10 px-2.5 text-[11px] font-medium text-[#525252] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
                              >
                                <Radio className="h-3 w-3" />
                                Status
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {ev.hostedEventSlug ? (
                              <Link
                                href={`/e/${ev.hostedEventSlug}`}
                                className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0A0A0A] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-85"
                              >
                                {ev.isFull
                                  ? 'Waitlist'
                                  : ev.spotsLeft !== null && ev.spotsLeft <= 5
                                    ? `RSVP · ${ev.spotsLeft} left`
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
                                className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0A0A0A] px-3 text-xs font-semibold text-white transition-opacity hover:opacity-85"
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
                    {timeFilter === 'today' && !scrubberDate && !query && !activeBounds
                      ? 'No sessions left today'
                      : 'No sessions in this area or window'}
                  </p>
                  <p className="mt-1 text-xs text-[#525252]">
                    {timeFilter === 'today' && !scrubberDate && !query && !activeBounds
                      ? "Today's sessions have wrapped up — jump to tomorrow or browse the full week."
                      : 'Reset the map bounds or expand to the full 7-day schedule.'}
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {timeFilter === 'today' && !scrubberDate && timeCounts.tomorrow > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlayingScrubber(false)
                          setScrubberDate(null)
                          setTimeFilter('tomorrow')
                        }}
                        className="rounded-full bg-[#F4EB7A] px-4 py-2 text-xs font-semibold text-[#000000]"
                      >
                        See tomorrow ({timeCounts.tomorrow})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayingScrubber(false)
                        setScrubberDate(null)
                        setTimeFilter('all')
                        setActiveBounds(null)
                        setActiveCorridor(null)
                        setCategory(null)
                        setQuery('')
                      }}
                      className="rounded-full bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-white"
                    >
                      Show this week ({eventsState.length})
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
                    setActiveBounds(null)
                    setActiveCorridor(null)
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

          {/* Rail Footer Utility Strip (desktop & tablet rail) */}
          <div className="hidden items-center justify-between gap-2 border-t border-black/10 px-4 py-3 text-xs md:flex">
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
      </section>

      {/* SECTIONS 3, 4 & 5 + FOOTER: Editorial landing sections shown on desktop/tablet (>=768px); mobile stays pure app utility */}
      {!fullScreenMap && (
        <div className="hidden md:block">
          <HomeStorySections
            featuredEvents={filteredEvents.length > 0 ? filteredEvents : eventsState}
            totalEventsCount={eventsState.length}
            totalClubsCount={communities.length}
            nowMs={nowMs}
            myPulses={myPulses}
            pulseBusyId={pulseBusyId}
            onTogglePulse={handlePulseButtonClick}
            onFocusOnMap={handleFocusEventFromCards}
          />
          <SiteFooter />
        </div>
      )}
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
  isGoing,
  pulseBusy,
  onTogglePulse,
  beaconOpen,
  beaconBusy,
  beaconNote,
  onBeaconNoteChange,
  onToggleBeaconForm,
  onSubmitBeacon,
  onClose,
}: {
  event: LiveMapEvent
  nowMs: number
  distanceLabel: string | null
  isGoing: boolean
  pulseBusy: boolean
  onTogglePulse: () => void
  beaconOpen: boolean
  beaconBusy: boolean
  beaconNote: string
  onBeaconNoteChange: (val: string) => void
  onToggleBeaconForm: () => void
  onSubmitBeacon: (status: LiveBeaconStatus) => void
  onClose: () => void
}) {
  const info = getEventTimeInfo(event.startsAtIso, nowMs)
  const totalGoing = event.confirmedRsvpCount + event.pulseCount
  const beaconMeta = event.latestBeacon ? formatBeaconMeta(event.latestBeacon, nowMs) : null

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

          {(totalGoing > 0 || beaconMeta) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
              {totalGoing > 0 && (
                <span className="font-medium text-[#0A0A0A]">
                  {totalGoing} going{event.soloCount > 0 ? ` · ${event.soloCount} solo` : ''}
                </span>
              )}
              {beaconMeta && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    beaconMeta.tone === 'emerald'
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {beaconMeta.label} · {beaconMeta.agoLabel}
                </span>
              )}
            </div>
          )}

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pulseBusy}
              onClick={onTogglePulse}
              className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors ${
                isGoing
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-black/15 bg-white text-[#0A0A0A] hover:border-[#0A0A0A]'
              }`}
            >
              {isGoing ? <Check className="h-3 w-3" /> : <Hand className="h-3 w-3" />}
              {isGoing ? 'Going' : "I'm going"}
            </button>

            {event.hostedEventSlug ? (
              <Link
                href={`/e/${event.hostedEventSlug}`}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0A0A0A] px-3.5 text-xs font-semibold text-white hover:opacity-85"
              >
                {event.isFull
                  ? 'Join waitlist'
                  : event.priceCents && event.priceCents > 0
                    ? `Ticket · ${formatSgd(event.priceCents)}`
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
                {formatJoinPlatform(event.joinPlatform)}
                <ArrowUpRight className="h-3 w-3" />
              </a>
            ) : null}

            <button
              type="button"
              onClick={onToggleBeaconForm}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-black/10 px-2.5 text-[11px] font-medium text-[#525252] hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
            >
              <Radio className="h-3 w-3" />
              Update
            </button>
          </div>
        </div>
      </div>

      {beaconOpen && (
        <div className="mt-3 border-t border-black/10 pt-3">
          <input
            type="text"
            value={beaconNote}
            onChange={(e) => onBeaconNoteChange(e.target.value)}
            placeholder="Quick ground note (e.g. Dry at Barrage)"
            className="h-8 w-full rounded-full border border-black/15 bg-[#F6F6F5] px-3 text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={beaconBusy}
              onClick={() => onSubmitBeacon('ON_DRY')}
              className="inline-flex h-7 items-center gap-1 rounded-full bg-emerald-600 px-2.5 text-[11px] font-semibold text-white"
            >
              <Sun className="h-3 w-3" />
              Dry &amp; On
            </button>
            <button
              type="button"
              disabled={beaconBusy}
              onClick={() => onSubmitBeacon('SHELTERED')}
              className="inline-flex h-7 items-center gap-1 rounded-full bg-amber-500 px-2.5 text-[11px] font-semibold text-white"
            >
              <CloudRain className="h-3 w-3" />
              Sheltered
            </button>
            <button
              type="button"
              disabled={beaconBusy}
              onClick={() => onSubmitBeacon('DELAYED')}
              className="inline-flex h-7 items-center gap-1 rounded-full border border-black/15 bg-white px-2.5 text-[11px] font-semibold text-[#0A0A0A]"
            >
              <Clock className="h-3 w-3" />
              Delayed 15m
            </button>
          </div>
        </div>
      )}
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
