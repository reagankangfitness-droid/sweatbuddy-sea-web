// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { club, session } from './fixtures/directory'
import {
  changeMode,
  defaultDiscovery,
  discoveryDayLabel,
  discoveryPath,
  distanceTo,
  findActivities,
  parseDiscovery,
  singaporeDay,
  type DiscoveryFilters,
} from '@/lib/explore-directory'
import type { LiveMapEvent } from '@/lib/live-map'

// Thursday, just past midnight in Singapore.
const now = Date.parse('2026-12-16T16:15:00Z')
const directory = session('directory', {
  source: 'directory',
  hostedEventSlug: null,
  clubSlug: club.slug,
  priceCents: null,
  place: 'Parkland Green',
  latitude: club.latitude,
  longitude: club.longitude,
})

function findIds(events: LiveMapEvent[], filters: Partial<DiscoveryFilters>, clock = now) {
  return findActivities(
    { events, clubs: [club] },
    { ...defaultDiscovery, ...filters },
    clock,
  ).events.map((e) => e.id)
}

describe('Explore links and modes', () => {
  it('round-trips encoded search terms, a session map and shared filters', () => {
    const filters = {
      ...defaultDiscovery,
      map: true,
      q: '5K & Café + 茶',
      category: 'running',
      region: 'east',
      date: 'today',
      beginner: true,
      free: true,
      solo: true,
      available: true,
      bookable: true,
      soonest: true,
    }
    const url = new URL(discoveryPath(filters), 'https://example.com')
    expect(url.pathname).toBe('/map')
    expect(url.searchParams.get('view')).toBe('sessions')
    expect(parseDiscovery(url.search)).toEqual(filters)
    expect(discoveryPath(defaultDiscovery)).toBe('/map')
  })

  it('accepts legacy club filters and map links while ignoring impossible date and filter values', () => {
    expect(parseDiscovery('?fit=solo&price=free&when=morning')).toMatchObject({
      mode: 'clubs',
      solo: true,
      free: true,
      when: 'morning',
    })
    expect(parseDiscovery('?view=map&fit=beginner')).toMatchObject({
      mode: 'sessions',
      map: true,
      beginner: true,
    })
    expect(parseDiscovery('?date=2026-02-29&category=other&region=unknown&when=midnight')).toEqual(
      defaultDiscovery,
    )
    expect(parseDiscovery('?date=2028-02-29').date).toBe('2028-02-29')
  })

  it('clears mode-specific filters while keeping the chosen layout, activity and search', () => {
    const filters = parseDiscovery(
      '?view=sessions&layout=map&category=running&q=park&solo=1&date=today&bookable=1&available=1&sort=soonest',
    )
    const clubs = changeMode(filters, 'clubs')
    expect(clubs).toEqual({
      ...defaultDiscovery,
      mode: 'clubs',
      map: true,
      category: 'running',
      q: 'park',
      solo: true,
    })
    expect(changeMode({ ...clubs, when: 'evening' }, 'sessions')).toEqual({
      ...clubs,
      mode: 'sessions',
    })
  })
})

describe('Explore dates in Singapore', () => {
  it('uses local midnight and matches specific dates as well as today and tomorrow', () => {
    expect(singaporeDay(now - 16 * 60_000)).toBe('2026-12-16')
    expect(singaporeDay(now)).toBe('2026-12-17')
    expect(discoveryDayLabel('2026-12-17', now)).toBe('Today')
    expect(discoveryDayLabel('2026-12-18', now)).toBe('Tomorrow')
    const events = [session('thu'), session('fri', { date: '2026-12-18' })]
    expect(findIds(events, { date: 'today' })).toEqual(['thu'])
    expect(findIds(events, { date: 'tomorrow' })).toEqual(['fri'])
    expect(findIds(events, { date: '2026-12-18' })).toEqual(['fri'])
  })

  it('keeps this weekend distinct from the next weekend, including on Sunday', () => {
    const events = [
      session('sat', { date: '2026-12-19' }),
      session('sun', { date: '2026-12-20' }),
      session('next-sat', { date: '2026-12-26' }),
    ]
    expect(findIds(events, { date: 'weekend' })).toEqual(['sat', 'sun'])
    expect(findIds(events, { date: 'weekend' }, Date.parse('2026-12-19T17:00:00Z'))).toEqual([
      'sun',
    ])
    expect(findIds(events, { date: 'weekend' }, Date.parse('2026-12-20T17:00:00Z'))).toEqual([
      'next-sat',
    ])
  })

  it('keeps ongoing overnight sessions and drops events exactly at the explicit or default end', () => {
    const overnight = { date: '2026-12-16', startsAtIso: '2026-12-16T13:00:00Z' }
    const events = [
      session('live', { ...overnight, endsAtIso: '2026-12-16T17:00:00Z' }),
      session('ended', { ...overnight, endsAtIso: '2026-12-16T16:15:00Z' }),
      session('default-end', { ...overnight, startsAtIso: '2026-12-16T15:15:00Z' }),
    ]
    expect(findIds(events, {})).toEqual(['live'])
    expect(findIds(events, { date: 'today' })).toEqual(['live'])
    expect(findIds(events, { date: '2026-12-17' })).toEqual(['live'])
  })
})

describe('Explore matches and ordering', () => {
  it('distinguishes native waitlists from available groups and external listings', () => {
    const events = [
      session('full', { isFull: true }),
      session('open', { groupCount: 2, spotsLeft: null }),
      directory,
    ]
    expect(findIds(events, { bookable: true })).toEqual(['open', 'full'])
    expect(findIds(events, { available: true })).toEqual(['open'])
  })

  it('separates verified free prices from paid or unknown sessions', () => {
    const events = [
      session('free'),
      session('paid', { priceCents: 100 }),
      session('unknown', { priceCents: null }),
      directory,
      { ...directory, id: 'no-club', clubSlug: null },
    ]
    expect(findIds(events, { free: true })).toEqual(['free', 'directory'])
  })

  it('uses a directory club’s region and a hosted event’s own venue', () => {
    const events = [
      session('guest-run', { clubSlug: club.slug, place: 'Jurong Lake Gardens' }),
      directory,
    ]
    expect(findIds(events, { region: 'east' })).toEqual(['directory'])
    expect(findIds(events, { region: 'west' })).toEqual(['guest-run'])
  })

  it('matches every word across fields regardless of accents, casing and punctuation', () => {
    const events = [session('run', { hostHandle: 'dawn_runners' }), directory]
    expect(findIds(events, { q: '@RUNNERS cafe 5K' })).toEqual(['run'])
    expect(findIds(events, { q: '5K swimming' })).toEqual([])
    const data = { events, clubs: [club] }
    const filters = {
      ...defaultDiscovery,
      mode: 'clubs' as const,
      q: 'cafe newcomers',
      when: 'morning',
    }
    expect(findActivities(data, filters, now).clubs).toEqual([club])
    expect(findActivities(data, { ...filters, when: 'evening' }, now).clubs).toEqual([])
  })

  it('uses explicit hosted solo preferences and directory club guidance', () => {
    const events = [
      session('opt-out', { clubSlug: club.slug, soloFriendly: false }),
      session('solo', { soloFriendly: true }),
      directory,
    ]
    expect(findIds(events, { solo: true })).toEqual(['solo', 'directory'])
    expect(findIds(events, { beginner: true })).toEqual(['directory'])
  })

  it.each([
    'All paces · No-drop',
    'All levels · Mat flow',
    'Beginner friendly',
    'Beginners welcome',
    'First-timers welcome',
  ])('identifies hosted first-timer guidance in “%s”', (paceOrLevel) => {
    expect(
      findIds([session('easy', { paceOrLevel }), session('hard', { paceOrLevel: 'Advanced' })], {
        beginner: true,
      }),
    ).toEqual(['easy'])
  })

  it('highlights photos from different sports before repeating a category', () => {
    const events = [
      session('text'),
      session('first-run', { coverImage: '/run.jpg' }),
      session('second-run', { coverImage: '/track.jpg' }),
      session('pilates', { category: 'pilates', coverImage: '/studio.jpg' }),
    ]
    expect(findIds(events, {})).toEqual(['first-run', 'pilates', 'text', 'second-run'])
    expect(findIds(events, { category: 'pilates' })).toEqual(['pilates'])
  })

  it('sorts sessions by start or proximity, and applies map bounds to both result sets', () => {
    const near = session('near', { date: '2026-12-18' })
    const far = { ...directory, id: 'far' }
    const cityClub = {
      ...club,
      id: 'city',
      slug: 'city',
      name: 'City',
      latitude: near.latitude,
      longitude: near.longitude,
    }
    const data = { events: [far, near], clubs: [club, cityClub] }
    const point = { lat: near.latitude, lng: near.longitude }
    const bounds = { north: 1.29, south: 1.27, west: 103.85, east: 103.87 }
    expect(distanceTo(point, near)).toBe(0)
    expect(findIds(data.events, { soonest: true })).toEqual(['far', 'near'])
    expect(findActivities(data, defaultDiscovery, now, point)).toEqual({
      events: [near, far],
      clubs: [cityClub, club],
    })
    expect(findActivities(data, defaultDiscovery, now, null, bounds)).toEqual({
      events: [near],
      clubs: [cityClub],
    })
  })
})
