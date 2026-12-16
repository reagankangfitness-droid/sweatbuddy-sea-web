import type { DirectoryCommunity } from '@/lib/directory'
import { hasHostedEventEnded } from '@/lib/hosted-event-time'
import {
  normalizeCategorySlug,
  REGION_BY_SLUG,
  SINGAPORE_CENTER,
} from '@/lib/directory-constants'
import {
  formatSessionTime,
  type SessionOccurrence,
} from '@/lib/weekly-sessions'

export type LiveTimeFilter = 'all' | 'today' | 'tomorrow' | 'weekend'

export type LiveBeaconStatus = 'ON_DRY' | 'SHELTERED' | 'DELAYED'

export interface LiveStatusBeacon {
  status: LiveBeaconStatus
  note: string | null
  reportedBy: string
  createdAt: string
}

export interface LivePulseSummary {
  pulseCount: number
  soloCount: number
  recentNames: string[]
}

export type SportGlyphKind = 'running' | 'racquet' | 'pilates' | 'social'

export interface SportVisualMeta {
  shortTag: string
  color: string
  bgTint: string
  glyph: SportGlyphKind
}

const SPORT_VISUAL_MAP: Record<string, SportVisualMeta> = {
  running: {
    shortTag: 'Run',
    color: '#EA580C',
    bgTint: 'rgba(234, 88, 12, 0.14)',
    glyph: 'running',
  },
  'racquet-sports': {
    shortTag: 'Racquet',
    color: '#0D9488',
    bgTint: 'rgba(13, 148, 136, 0.14)',
    glyph: 'racquet',
  },
  pilates: {
    shortTag: 'Pilates',
    color: '#9333EA',
    bgTint: 'rgba(147, 51, 234, 0.14)',
    glyph: 'pilates',
  },
  'social-fitness': {
    shortTag: 'Sweat',
    color: '#2563EB',
    bgTint: 'rgba(37, 99, 235, 0.14)',
    glyph: 'social',
  },
}

export function getSportVisualMeta(category: string | null | undefined): SportVisualMeta {
  const normalized = normalizeCategorySlug(category)
  return SPORT_VISUAL_MAP[normalized] ?? SPORT_VISUAL_MAP['social-fitness']
}

/**
 * Derive an ultra-scannable 1-word activity label for map pins (e.g. "Padel",
 * "Pickleball", "Pilates", "Run", "Flow") so users immediately know what each
 * pin is without hovering or clicking.
 */
export function getActivityShortLabel(input: {
  category: string
  title?: string | null
  clubName?: string | null
}): string {
  const haystack = `${input.title ?? ''} ${input.clubName ?? ''}`.toLowerCase()
  if (haystack.includes('padel')) return 'Padel'
  if (haystack.includes('pickleball')) return 'Pickleball'
  if (haystack.includes('tennis')) return 'Tennis'
  if (haystack.includes('badminton')) return 'Badminton'
  if (haystack.includes('pilates')) return 'Pilates'
  if (haystack.includes('yoga')) return 'Yoga'
  if (haystack.includes('hyrox')) return 'Hyrox'
  if (haystack.includes('cold plunge') || haystack.includes('ice bath')) return 'Plunge'
  if (haystack.includes('breathwork')) return 'Breath'
  if (haystack.includes('calisthenics') || haystack.includes('caliversity')) return 'Calisthenics'
  if (haystack.includes('trail')) return 'Trail'
  if (haystack.includes('track')) return 'Track'
  if (haystack.includes('chill movement')) return 'Chill'
  return getSportVisualMeta(input.category).shortTag
}

export interface LiveMapBounds {
  north: number
  south: number
  east: number
  west: number
}

export interface SgCorridor {
  slug: string
  label: string
  lat: number
  lng: number
  zoom: number
}

export const SG_CORRIDORS: SgCorridor[] = [
  { slug: 'marina-bay', label: 'Marina Bay', lat: 1.2834, lng: 103.8607, zoom: 13.6 },
  { slug: 'east-coast', label: 'East Coast', lat: 1.3008, lng: 103.912, zoom: 13.3 },
  { slug: 'kallang', label: 'Kallang', lat: 1.3055, lng: 103.8732, zoom: 13.8 },
  { slug: 'cbd', label: 'CBD / River', lat: 1.2845, lng: 103.8475, zoom: 13.8 },
  { slug: 'macritchie', label: 'MacRitchie', lat: 1.3446, lng: 103.8198, zoom: 13.3 },
  { slug: 'sentosa', label: 'Sentosa', lat: 1.2542, lng: 103.8226, zoom: 13.6 },
  { slug: 'west', label: 'West', lat: 1.318, lng: 103.758, zoom: 12.8 },
  { slug: 'punggol', label: 'North-East', lat: 1.384, lng: 103.896, zoom: 12.9 },
]

export function isWithinBounds(lat: number, lng: number, bounds: LiveMapBounds): boolean {
  return lat <= bounds.north && lat >= bounds.south && lng <= bounds.east && lng >= bounds.west
}

export interface LiveMapEvent {
  id: string
  /** 'hosted' = native /e/[slug], 'directory' = club session or ingested event */
  source: 'hosted' | 'directory'
  title: string
  clubName: string
  clubSlug: string | null
  category: string
  date: string // YYYY-MM-DD SGT
  startTime: string // HH:MM SGT
  endTime?: string
  timeLabel: string
  startsAtIso: string
  endsAtIso?: string | null
  approximateLocation?: boolean
  soloFriendly?: boolean
  paceOrLevel?: string | null
  hostHandle?: string | null
  groupCount?: number
  place: string
  note?: string
  latitude: number
  longitude: number
  coverImage: string | null
  /** Native /e/[slug] details when available */
  hostedEventSlug: string | null
  priceCents: number | null
  capacity: number | null
  spotsLeft: number | null
  waitlistCount: number
  isFull: boolean
  /** External fallback join link when not hosted natively */
  externalUrl: string | null
  joinPlatform: string | null
  isOneOff: boolean
  /** Live interactive signals */
  confirmedRsvpCount: number
  pulseCount: number
  soloCount: number
  recentNames: string[]
  latestBeacon: LiveStatusBeacon | null
}

export interface RawUpcomingHostedEvent {
  id: string
  slug: string
  title: string
  category: string
  communitySlug: string | null
  startsAt: Date
  endsAt: Date | null
  locationName: string
  latitude?: number | null
  longitude?: number | null
  coverImage?: string | null
  paceOrLevel?: string | null
  sweatTags?: string[]
  soloFriendly?: boolean
  capacity: number | null
  priceCents: number
  hostName: string
  hostHandle?: string | null
  groupCount?: number
  allGroupsFull?: boolean
  status?: string
  listedOnMap?: boolean
  confirmedCount: number
  pendingCount: number
  offeredCount: number
  waitlistCount: number
}

const SG_OFFSET_MS = 8 * 60 * 60 * 1000

const SG_LANDMARK_COORDS: Array<{ keywords: string[]; lat: number; lng: number }> = [
  { keywords: ['marina barrage'], lat: 1.2806, lng: 103.8712 },
  { keywords: ['marina bay', 'promontory', 'artscience', 'mbs', 'esplanade', 'merlion', 'helix'], lat: 1.2834, lng: 103.8607 },
  { keywords: ['stadium', 'sports hub', 'kallang practice', 'kallang wave', 'ocbc arena', 'national stadium'], lat: 1.3029, lng: 103.8744 },
  { keywords: ['the cage', 'kallang'], lat: 1.3114, lng: 103.8716 },
  { keywords: ['parkland green', 'east coast park', 'ecp', 'marine cove', 'marine parade', 'katong', 'joo chiat'], lat: 1.3008, lng: 103.9082 },
  { keywords: ['bedok reservoir', 'bedok'], lat: 1.3396, lng: 103.9245 },
  { keywords: ['pasir ris'], lat: 1.3721, lng: 103.9494 },
  { keywords: ['changi'], lat: 1.3891, lng: 103.9877 },
  { keywords: ['tampines'], lat: 1.3531, lng: 103.9445 },
  { keywords: ['macritchie', 'treetop'], lat: 1.3446, lng: 103.8224 },
  { keywords: ['bukit timah', 'rifle range', 'dairy farm'], lat: 1.3522, lng: 103.7764 },
  { keywords: ['botanic gardens', 'cluny', 'tanglin', 'dempsey'], lat: 1.3138, lng: 103.8159 },
  { keywords: ['fort canning', 'dhoby ghaut'], lat: 1.2951, lng: 103.8466 },
  { keywords: ['clarke quay', 'robertson quay', 'boat quay', 'singapore river'], lat: 1.2896, lng: 103.8445 },
  { keywords: ['tanjong pagar', 'cbd', 'raffles place', 'telok ayer', 'outram', 'duxton', 'keong saik'], lat: 1.2789, lng: 103.8469 },
  { keywords: ['orchard', 'somerset', 'scoot', 'scape'], lat: 1.3016, lng: 103.8378 },
  { keywords: ['tiong bahru', 'henderson', 'southern ridges', 'mount faber', 'labrador'], lat: 1.2775, lng: 103.8256 },
  { keywords: ['sentosa', 'siloso', 'tanjong beach', 'palawan', 'vivo', 'harbourfront'], lat: 1.2542, lng: 103.8226 },
  { keywords: ['bishan', 'ang mo kio', 'amk'], lat: 1.3621, lng: 103.8453 },
  { keywords: ['punggol', 'coney island'], lat: 1.4043, lng: 103.9025 },
  { keywords: ['sengkang'], lat: 1.3911, lng: 103.8951 },
  { keywords: ['serangoon', 'kovan'], lat: 1.3506, lng: 103.8736 },
  { keywords: ['toa payoh', 'novena'], lat: 1.3341, lng: 103.8485 },
  { keywords: ['jurong', 'chinese garden', 'lakeside'], lat: 1.3389, lng: 103.7292 },
  { keywords: ['west coast', 'clementi', 'nus', 'buona vista', 'one-north', 'holland'], lat: 1.3071, lng: 103.7897 },
  { keywords: ['woodlands', 'admiralty', 'yishun', 'sembawang'], lat: 1.436, lng: 103.7865 },
]

function hashString(input: string): number {
  let hash = 0
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0
  }
  return hash
}

function jitterCoords(lat: number, lng: number, seedKey: string, spread = 0.0045) {
  const hash = hashString(seedKey)
  const latOffset = (((hash & 0xff) / 255) - 0.5) * spread
  const lngOffset = ((((hash >> 8) & 0xff) / 255) - 0.5) * spread
  return {
    latitude: Number((lat + latOffset).toFixed(5)),
    longitude: Number((lng + lngOffset).toFixed(5)),
  }
}

/**
 * Resolve a Singapore venue string to accurate lat/lng coordinates with subtle
 * deterministic spread so sessions at the same park don't stack identically.
 */
export function resolveSgVenueCoordinates(
  place: string,
  fallback?: { latitude: number; longitude: number; region?: string | null },
  seedKey = place,
): { latitude: number; longitude: number } {
  const haystack = place.toLowerCase()
  for (const landmark of SG_LANDMARK_COORDS) {
    if (landmark.keywords.some((kw) => haystack.includes(kw))) {
      return jitterCoords(landmark.lat, landmark.lng, seedKey, 0.0032)
    }
  }

  if (
    fallback &&
    Number.isFinite(fallback.latitude) &&
    Number.isFinite(fallback.longitude) &&
    fallback.latitude > 1.15 &&
    fallback.latitude < 1.49 &&
    fallback.longitude > 103.58 &&
    fallback.longitude < 104.12
  ) {
    return jitterCoords(fallback.latitude, fallback.longitude, seedKey, 0.0024)
  }

  const regionBase =
    (fallback?.region && REGION_BY_SLUG[fallback.region]) || {
      lat: SINGAPORE_CENTER.lat,
      lng: SINGAPORE_CENTER.lng,
    }
  return jitterCoords(regionBase.lat, regionBase.lng, seedKey, 0.008)
}

/** Great-circle distance in kilometers between two lat/lng coordinates. */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

export function formatDistanceKm(km: number): string {
  if (km < 1) return `${Math.max(100, Math.round((km * 1000) / 50) * 50)}m`
  return `${km.toFixed(1)} km`
}

function sgIsoDate(ms: number): string {
  return new Date(ms + SG_OFFSET_MS).toISOString().slice(0, 10)
}

function sgWeekday(ms: number): number {
  return new Date(ms + SG_OFFSET_MS).getUTCDay()
}

export function getEventTimeInfo(
  startsAtIso: string,
  nowMs: number,
  endsAtIso?: string | null,
) {
  const startMs = new Date(startsAtIso).getTime()
  const diffMs = startMs - nowMs
  const diffMin = Math.ceil(diffMs / 60_000)

  const todayDate = sgIsoDate(nowMs)
  const tomorrowDate = sgIsoDate(nowMs + 24 * 60 * 60 * 1000)
  const eventDate = sgIsoDate(startMs)
  const weekday = sgWeekday(startMs)

  const ended = hasHostedEventEnded({ startsAt: startsAtIso, endsAt: endsAtIso }, new Date(nowMs))
  const isHappeningNow = diffMs <= 0 && !ended
  const isStartingSoon = diffMs > 0 && diffMin <= 180
  const isToday = eventDate === todayDate || isHappeningNow
  const isTomorrow = eventDate === tomorrowDate
  const isWeekend = weekday === 0 || weekday === 6

  const startDateObj = new Date(startMs)
  const shortTime = startDateObj.toLocaleTimeString('en-SG', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Singapore',
  })
  const shortWeekday = startDateObj.toLocaleDateString('en-SG', {
    weekday: 'short',
    timeZone: 'Asia/Singapore',
  })

  const shortTimeCompact = shortTime.replace(':00 ', '').replace(' ', '').toLowerCase()

  let relativeLabel: string
  let compactPinLabel: string
  let singleDayTimeLabel: string

  if (isHappeningNow) {
    relativeLabel = 'Happening now'
    compactPinLabel = 'LIVE'
    singleDayTimeLabel = 'LIVE'
  } else if (diffMin > 0 && diffMin < 60) {
    relativeLabel = `In ${diffMin}m · ${shortTime}`
    compactPinLabel = `${diffMin}m`
    singleDayTimeLabel = `${diffMin}m`
  } else if (isToday && diffMin > 0) {
    const hrs = Math.floor(diffMin / 60)
    const rem = diffMin % 60
    relativeLabel = rem >= 15 ? `In ${hrs}h ${rem}m · ${shortTime}` : `In ${hrs}h · ${shortTime}`
    compactPinLabel = shortTimeCompact
    singleDayTimeLabel = shortTimeCompact
  } else if (isTomorrow) {
    relativeLabel = `Tomorrow · ${shortTime}`
    compactPinLabel = `Tmr ${shortTimeCompact}`
    singleDayTimeLabel = shortTimeCompact
  } else {
    relativeLabel = `${shortWeekday} · ${shortTime}`
    compactPinLabel = `${shortWeekday} ${shortTimeCompact}`
    singleDayTimeLabel = shortTimeCompact
  }

  return {
    isLivePulse: !ended && (isHappeningNow || isStartingSoon || isToday),
    isHappeningNow,
    isToday,
    isTomorrow,
    isWeekend,
    relativeLabel,
    compactPinLabel,
    singleDayTimeLabel,
  }
}

export function matchesTimeFilter(
  startsAtIso: string,
  filter: LiveTimeFilter,
  nowMs: number,
  endsAtIso?: string | null,
): boolean {
  if (filter === 'all') return true
  const info = getEventTimeInfo(startsAtIso, nowMs, endsAtIso)
  if (filter === 'today') return info.isToday
  if (filter === 'tomorrow') return info.isTomorrow
  if (filter === 'weekend') return info.isWeekend
  return true
}

function sgPartsFromDate(date: Date): { isoDate: string; hhmm: string } {
  const sg = new Date(date.getTime() + SG_OFFSET_MS)
  const iso = sg.toISOString()
  return {
    isoDate: iso.slice(0, 10),
    hhmm: iso.slice(11, 16),
  }
}

// Directory times are local clock values. A finish after midnight belongs to the next day.
function directoryEnd(occurrence: SessionOccurrence): Date | null {
  if (!occurrence.end || occurrence.end === occurrence.start) return null
  const end = new Date(`${occurrence.date}T${occurrence.end}:00+08:00`)
  if (!Number.isFinite(end.getTime())) return null
  if (end < occurrence.startsAt) end.setUTCDate(end.getUTCDate() + 1)
  return end
}

/**
 * Merge upcoming directory sessions + standalone hosted events into one clean,
 * chronologically ordered LiveMapEvent list for the homepage Live Radar.
 */
export function buildLiveMapEvents(params: {
  occurrences: SessionOccurrence[]
  communities: DirectoryCommunity[]
  hostedEvents: RawUpcomingHostedEvent[]
  now?: Date
  pulsesByKey?: Record<string, LivePulseSummary>
  beaconsByKey?: Record<string, LiveStatusBeacon>
}): LiveMapEvent[] {
  const { occurrences, communities, hostedEvents, pulsesByKey = {}, beaconsByKey = {} } = params
  const communityBySlug = new Map(communities.map((c) => [c.slug, c]))

  const events: LiveMapEvent[] = []

  for (const occ of occurrences) {
    // Linked sessions are rendered from their canonical hosted event below. This
    // keeps host edits, exact pins and host weather updates on one identity.
    if (occ.hostedEventId || occ.hostedEventSlug) continue
    const endsAt = directoryEnd(occ)
    if (params.now && hasHostedEventEnded({ startsAt: occ.startsAt, endsAt }, params.now)) continue
    const club = communityBySlug.get(occ.slug)

    // Skip occurrences belonging to inactive/hidden communities unless it's an external one-off with hostName
    if (!club && !occ.hostName) continue

    const coords = resolveSgVenueCoordinates(
      occ.place || club?.meetingPoint || club?.usualArea || 'Singapore',
      club
        ? { latitude: club.latitude, longitude: club.longitude, region: club.region }
        : undefined,
      `${occ.id}-${occ.date}`,
    )

    const occKey = `${occ.id}-${occ.date}`
    const pulse = pulsesByKey[occKey]
    const beacon = beaconsByKey[occKey] ?? null

    events.push({
      id: occKey,
      source: 'directory',
      title: occ.title || club?.name || occ.hostName || 'Community Session',
      clubName: club?.name || occ.hostName || 'Singapore Community',
      clubSlug: club?.slug ?? null,
      category: normalizeCategorySlug(club?.category || occ.category),
      date: occ.date,
      startTime: occ.start,
      endTime: occ.end,
      timeLabel: formatSessionTime(occ.start, occ.end),
      startsAtIso: occ.startsAt.toISOString(),
      endsAtIso: endsAt?.toISOString() ?? null,
      soloFriendly: club?.soloFriendly,
      paceOrLevel: club?.paceOrLevel ?? null,
      place: occ.place || club?.meetingPoint || club?.usualArea || 'Singapore',
      note: occ.note,
      latitude: coords.latitude,
      longitude: coords.longitude,
      coverImage: club?.coverImage ?? null,
      hostedEventSlug: null,
      priceCents: null,
      capacity: null,
      spotsLeft: null,
      waitlistCount: 0,
      isFull: false,
      externalUrl: occ.eventUrl ?? club?.primaryJoinUrl ?? null,
      joinPlatform: occ.eventUrl ? inferPlatformFromUrl(occ.eventUrl) : club?.joinPlatform ?? null,
      isOneOff: occ.kind === 'ONE_OFF',
      confirmedRsvpCount: 0,
      pulseCount: pulse?.pulseCount ?? 0,
      soloCount: pulse?.soloCount ?? 0,
      recentNames: pulse?.recentNames ?? [],
      latestBeacon: beacon,
    })
  }

  // Published hosted events are the source of truth for every native session.
  for (const hosted of hostedEvents) {
    if (hosted.listedOnMap === false || (hosted.status && hosted.status !== 'PUBLISHED')) continue
    if (params.now && hasHostedEventEnded(hosted, params.now)) continue
    const club = hosted.communitySlug ? communityBySlug.get(hosted.communitySlug) : undefined
    const startParts = sgPartsFromDate(hosted.startsAt)
    const endParts = hosted.endsAt ? sgPartsFromDate(hosted.endsAt) : null
    const hasExactCoords =
      typeof hosted.latitude === 'number' &&
      typeof hosted.longitude === 'number' &&
      Number.isFinite(hosted.latitude) &&
      Number.isFinite(hosted.longitude) &&
      hosted.latitude > 1.15 &&
      hosted.latitude < 1.49 &&
      hosted.longitude > 103.58 &&
      hosted.longitude < 104.12

    const coords = hasExactCoords
      ? { latitude: hosted.latitude as number, longitude: hosted.longitude as number }
      : resolveSgVenueCoordinates(
          hosted.locationName,
          club
            ? { latitude: club.latitude, longitude: club.longitude, region: club.region }
            : undefined,
          hosted.id,
        )

    const activeCount = hosted.confirmedCount + hosted.pendingCount + hosted.offeredCount
    const spotsLeft =
      hosted.capacity !== null && hosted.capacity > 0
        ? Math.max(0, hosted.capacity - activeCount)
        : null

    const hostedKey = `hosted-${hosted.id}`
    const pulse = pulsesByKey[hostedKey]
    const beacon = beaconsByKey[hostedKey] ?? null
    const noteParts = [
      hosted.paceOrLevel?.trim(),
      hosted.soloFriendly ? 'Solo-friendly' : null,
      ...(hosted.sweatTags ?? []).slice(0, 2),
    ].filter(Boolean)

    events.push({
      id: hostedKey,
      source: 'hosted',
      approximateLocation: !hasExactCoords,
      title: hosted.title,
      clubName: club?.name || hosted.hostName,
      clubSlug: club?.slug ?? null,
      category: normalizeCategorySlug(hosted.category),
      date: startParts.isoDate,
      startTime: startParts.hhmm,
      endTime: endParts?.hhmm,
      timeLabel: formatSessionTime(startParts.hhmm, endParts?.hhmm),
      startsAtIso: hosted.startsAt.toISOString(),
      endsAtIso: hosted.endsAt?.toISOString() ?? null,
      soloFriendly: hosted.soloFriendly,
      paceOrLevel: hosted.paceOrLevel ?? null,
      hostHandle: hosted.hostHandle ?? null,
      groupCount: hosted.groupCount ?? 0,
      place: hosted.locationName,
      note: noteParts.length > 0 ? noteParts.join(' · ') : undefined,
      latitude: coords.latitude,
      longitude: coords.longitude,
      coverImage: hosted.coverImage ?? club?.coverImage ?? null,
      hostedEventSlug: hosted.slug,
      priceCents: hosted.priceCents,
      capacity: hosted.capacity,
      // The global count can overstate availability for a particular pace group.
      spotsLeft: hosted.groupCount ? null : spotsLeft,
      waitlistCount: hosted.waitlistCount,
      isFull: spotsLeft === 0 || Boolean(hosted.allGroupsFull),
      externalUrl: null,
      joinPlatform: 'sweatbuddies',
      isOneOff: true,
      confirmedRsvpCount: hosted.confirmedCount,
      pulseCount: pulse?.pulseCount ?? 0,
      soloCount: pulse?.soloCount ?? 0,
      recentNames: pulse?.recentNames ?? [],
      latestBeacon: beacon,
    })
  }

  events.sort((a, b) => a.startsAtIso.localeCompare(b.startsAtIso))
  return events
}

function inferPlatformFromUrl(url: string): string {
  const lower = url.toLowerCase()
  if (lower.includes('t.me/')) return 'telegram'
  if (lower.includes('lu.ma/') || lower.includes('luma.com/')) return 'luma'
  if (lower.includes('meetup.com')) return 'meetup'
  if (lower.includes('eventbrite')) return 'eventbrite'
  if (lower.includes('reclub')) return 'reclub'
  if (lower.includes('strava.com')) return 'strava'
  if (lower.includes('instagram.com')) return 'instagram'
  return 'website'
}
