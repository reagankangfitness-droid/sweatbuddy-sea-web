import type { DirectoryCommunity } from './directory'
import {
  DIRECTORY_CATEGORIES,
  SINGAPORE_REGIONS,
  TIME_OF_DAY_OPTIONS,
  getCategoryLabel,
  getRegionLabel,
} from './directory-constants'
import { haversineKm, isWithinBounds, type LiveMapBounds, type LiveMapEvent } from './live-map'
import { hasHostedEventEnded } from './hosted-event-time'

export type DiscoveryMode = 'sessions' | 'clubs'
export type DiscoveryFilters = {
  mode: DiscoveryMode
  map: boolean
  q: string
  category: string
  date: string
  region: string
  when: string
  beginner: boolean
  solo: boolean
  free: boolean
  bookable: boolean
  available: boolean
  soonest: boolean
}
export type LocationPoint = { lat: number; lng: number }
export const defaultDiscovery: DiscoveryFilters = {
  mode: 'sessions',
  map: false,
  q: '',
  category: '',
  date: '',
  region: '',
  when: '',
  beginner: false,
  solo: false,
  free: false,
  bookable: false,
  available: false,
  soonest: false,
}

export function parseDiscovery(search: string): DiscoveryFilters {
  const params = new URLSearchParams(search)
  const value = (key: string) => params.get(key) ?? ''
  const date = value('date')
  const view = value('view')
  const solo = value('solo') === '1' || value('fit') === 'solo'
  const beginner = value('beginner') === '1' || value('fit') === 'beginner'
  const free = value('free') === '1' || value('price') === 'free'
  const when = TIME_OF_DAY_OPTIONS.some((t) => t.slug === value('when')) ? value('when') : ''
  const region = SINGAPORE_REGIONS.some((r) => r.slug === value('region')) ? value('region') : ''
  const clubs = view === 'clubs' || (!view && !!(when || region || solo || beginner || free))
  return {
    mode: clubs ? 'clubs' : 'sessions',
    map: value('layout') === 'map' || view === 'map',
    q: value('q').slice(0, 120),
    category: DIRECTORY_CATEGORIES.find((c) => c.slug === value('category'))?.slug ?? '',
    date:
      !clubs &&
      (['today', 'tomorrow', 'weekend'].includes(date) ||
        (/^\d{4}-\d{2}-\d{2}$/.test(date) &&
          Number.isFinite(Date.parse(date)) &&
          new Date(date).toISOString().slice(0, 10) === date))
        ? date
        : '',
    region,
    when: clubs ? when : '',
    beginner,
    solo,
    free,
    bookable: !clubs && value('bookable') === '1',
    available: !clubs && value('available') === '1',
    soonest: !clubs && value('sort') === 'soonest',
  }
}

export function discoveryPath(f: DiscoveryFilters) {
  const p = new URLSearchParams()
  if (f.mode === 'clubs' || f.region || f.beginner || f.solo || f.free) p.set('view', f.mode)
  if (f.map) p.set('layout', 'map')
  if (f.q.trim()) p.set('q', f.q.trim())
  if (f.category) p.set('category', f.category)
  if (f.region) p.set('region', f.region)
  if (f.mode === 'sessions' && f.date) p.set('date', f.date)
  if (f.mode === 'clubs' && f.when) p.set('when', f.when)
  for (const key of ['free', 'solo', 'beginner', 'bookable', 'available'] as const)
    if (f[key]) p.set(key, '1')
  if (f.soonest) p.set('sort', 'soonest')
  return p.size ? '/map?' + p.toString() : '/map'
}

export function changeMode(f: DiscoveryFilters, mode: DiscoveryMode): DiscoveryFilters {
  if (f.mode === mode) return f
  return { ...f, mode, when: '', date: '', bookable: false, available: false, soonest: false }
}

const DAY = 86400000
export function singaporeDay(timestamp: number) {
  return new Date(timestamp + 8 * 3600000).toISOString().slice(0, 10)
}
export function discoveryDayLabel(date: string, now: number) {
  if (!date) return 'Any date'
  if (date === 'today' || date === singaporeDay(now)) return 'Today'
  if (date === 'tomorrow' || date === singaporeDay(now + DAY)) return 'Tomorrow'
  if (date === 'weekend') return 'This weekend'
  return new Date(date).toLocaleDateString('en-SG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
}
function matchesDate(e: LiveMapEvent, date: string, now: number) {
  if (!date) return true
  const today = singaporeDay(now)
  if (date === 'today' || date === today)
    return e.date === today || Date.parse(e.startsAtIso) <= now
  if (date === 'tomorrow') return e.date === singaporeDay(now + DAY)
  if (date === 'weekend') {
    const sunday = singaporeDay(now + ((7 - new Date(today).getUTCDay()) % 7) * DAY)
    return (
      e.date === sunday || e.date === new Date(Date.parse(sunday) - DAY).toISOString().slice(0, 10)
    )
  }
  return date === e.date
}
function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}
function matchesWords(words: string[], parts: (string | null | undefined)[]) {
  if (!words.length) return true
  const text = normalize(parts.join(' '))
  return words.every((word) => text.includes(word))
}
function eventRegion(e: LiveMapEvent, club?: DirectoryCommunity) {
  if (club && e.source === 'directory') return club.region
  const venue = e.place.toLowerCase()
  if (/marina|kallang|promontory|sports hub/.test(venue)) return 'marina-bay'
  if (/east coast|katong|bedok|tampines|changi|pasir ris/.test(venue)) return 'east'
  if (/jurong|clementi|west coast|buona vista/.test(venue)) return 'west'
  const distance = (r: LocationPoint) => haversineKm(e.latitude, e.longitude, r.lat, r.lng)
  return SINGAPORE_REGIONS.filter((r) => r.slug !== 'islandwide').reduce((best, r) =>
    distance(r) < distance(best) ? r : best,
  ).slug
}
export function distanceTo(point: LocationPoint, row: { latitude: number; longitude: number }) {
  return haversineKm(point.lat, point.lng, row.latitude, row.longitude)
}

export interface DiscoveryData {
  events: LiveMapEvent[]
  clubs: DirectoryCommunity[]
}
export function findActivities(
  data: DiscoveryData,
  filters: DiscoveryFilters,
  now: number,
  point: LocationPoint | null = null,
  bounds: LiveMapBounds | null = null,
): DiscoveryData {
  const words = normalize(filters.q).split(' ').filter(Boolean)
  const bySlug = new Map(data.clubs.map((c) => [c.slug, c]))
  const shared = (item: LiveMapEvent | DirectoryCommunity) =>
    (!filters.category || item.category === filters.category) &&
    (!bounds || isWithinBounds(item.latitude, item.longitude, bounds))
  const clubs = data.clubs.filter((c) => {
    if (!shared(c) || (filters.region && c.region !== filters.region)) return false
    if (filters.when && !c.scheduleTimeOfDay.includes(filters.when)) return false
    if (
      (filters.beginner && !c.beginnerFriendly) ||
      (filters.solo && !c.soloFriendly) ||
      (filters.free && c.priceType !== 'free')
    )
      return false
    return matchesWords(words, [
      c.name,
      c.description,
      getCategoryLabel(c.category),
      c.usualArea,
      c.meetingPoint,
      c.usualSchedule,
      c.paceOrLevel,
      c.bestFor,
      getRegionLabel(c.region),
      ...c.vibeTags,
    ])
  })
  const clock = new Date(now)
  const events = data.events.filter((e) => {
    if (
      !shared(e) ||
      hasHostedEventEnded({ startsAt: e.startsAtIso, endsAt: e.endsAtIso }, clock) ||
      !matchesDate(e, filters.date, now)
    )
      return false
    const club = e.clubSlug ? bySlug.get(e.clubSlug) : undefined
    if (filters.region && eventRegion(e, club) !== filters.region) return false
    if (filters.bookable && !e.hostedEventSlug) return false
    if (filters.available && (!e.hostedEventSlug || e.isFull)) return false
    if (
      filters.free &&
      !(e.priceCents === 0 || (e.source === 'directory' && club?.priceType === 'free'))
    )
      return false
    if (filters.solo && !(e.soloFriendly ?? club?.soloFriendly)) return false
    const beginner =
      e.source === 'directory'
        ? club?.beginnerFriendly
        : /\b(beginners?|all[ -]levels|all[ -]paces|first[ -]timers?)\b/i.test(e.paceOrLevel || '')
    if (filters.beginner && !beginner) return false
    return matchesWords(words, [
      e.title,
      e.clubName,
      e.place,
      getCategoryLabel(e.category),
      e.note,
      e.paceOrLevel,
      e.hostHandle,
      club?.usualArea,
      club?.meetingPoint,
      club?.bestFor,
      ...(club?.vibeTags ?? []),
    ])
  })
  clubs.sort((a, b) =>
    point ? distanceTo(point, a) - distanceTo(point, b) : a.name.localeCompare(b.name),
  )
  events.sort((a, b) =>
    point
      ? distanceTo(point, a) - distanceTo(point, b)
      : Date.parse(a.startsAtIso) - Date.parse(b.startsAtIso),
  )
  if (!point && !filters.soonest) {
    // Lead with bookable sessions and introduce different activities before repeating a sport.
    const ranked = events
      .slice()
      .sort(
        (a, b) =>
          Number(!a.hostedEventSlug) - Number(!b.hostedEventSlug) ||
          Number(a.isFull) - Number(b.isFull),
      )
    const seen = new Set<string>()
    const highlights = ranked.filter((e) => {
      if (!e.coverImage || seen.has(e.category)) return false
      seen.add(e.category)
      return true
    })
    const first = new Set(highlights)
    return { events: [...highlights, ...ranked.filter((e) => !first.has(e))], clubs }
  }
  return { events, clubs }
}
