import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HostNewEventPage from '../host/new/page'

const mock = vi.hoisted(() => ({
  account: vi.fn(),
  session: vi.fn(),
  schedule: vi.fn(),
  clubs: vi.fn(),
  lookup: vi.fn(),
  publish: vi.fn(),
  push: vi.fn(),
}))
vi.mock('next/navigation', () => ({
  redirect: (href: string) => {
    throw new Error(href)
  },
  notFound: () => {
    throw new Error('not-found')
  },
  useRouter: () => ({ push: mock.push }),
}))
vi.mock('@/lib/host-auth', () => ({ getCurrentHost: mock.account }))
vi.mock('@/lib/directory', () => ({ getCommunityBySlug: mock.lookup }))
vi.mock('@/lib/community-ownership', () => ({ getOwnedCommunityOptions: mock.clubs }))
vi.mock('@/lib/host-onboarding', () => ({ getClubClaimStatus: vi.fn() }))
vi.mock('@/lib/prisma', () => ({
  prisma: { hostedEvent: { findFirst: mock.session, findMany: mock.schedule } },
}))
vi.mock('@/components/events/EventCoverVisual', () => ({ EventCoverVisual: () => null }))
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }))

const host = {
  id: 'owner',
  name: 'Jamie',
  email: 'owner@example.org',
  clubName: 'Sunday Striders',
  stripeAccountId: 'private-payments',
}
const club = { slug: 'sunday-striders', name: 'Sunday Striders' }
const previous = {
  id: 'morning',
  hostId: host.id,
  status: 'PUBLISHED',
  title: 'Sunday shakeout',
  description: 'Easy loop',
  startsAt: new Date('2026-12-12T23:30:00Z'),
  endsAt: new Date('2026-12-13T01:00:00Z'),
  category: 'running',
  communitySlug: club.slug,
  locationName: 'Marina Barrage',
  locationUrl: 'https://example.org/venue',
  routeUrl: 'https://example.org/route',
  latitude: 1.2806,
  longitude: 103.8712,
  coverImage: '/images/hero/run-club.jpg',
  listedOnMap: false,
  sweatTags: ['social'],
  paceOrLevel: 'All paces',
  wetWeatherPlan: 'Meet under cover',
  soloFriendly: true,
  requireEmergencyContact: true,
  cancelCutoffHours: 12,
  capacity: null,
  priceCents: 1250,
  groupBuckets: [
    { label: '5K', capacity: 10 },
    { label: '10K', capacity: 6 },
  ],
  waiverText: 'Check with your doctor first.',
  doorToken: 'private-door',
  recapPhoto: 'private-photo',
  rsvps: [{ name: 'private-guest' }],
  seriesId: 'private-series',
}
const generalKey = 'sb_host_draft_v1'
const unrelated = JSON.stringify({ title: 'Keep my existing draft', publishId: 'old' })
let container: HTMLDivElement
let root: Root
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-16T05:00:00Z'))
  vi.resetAllMocks()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', mock.publish)
  mock.publish.mockResolvedValue({
    ok: true,
    json: async () => ({ rosterUrl: '/host/events/created' }),
  })
  mock.account.mockResolvedValue(host)
  mock.session.mockResolvedValue(previous)
  mock.schedule.mockResolvedValue([])
  mock.clubs.mockResolvedValue([club])
  localStorage.setItem(generalKey, unrelated)
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function open(query: Record<string, string | string[]> = {}) {
  const page = await HostNewEventPage({
    searchParams: Promise.resolve({ repeat: previous.id, ...query }),
  })
  expect(
    JSON.stringify(page, (key, value) => (key === 'type' || key === '_owner' ? undefined : value)),
  ).not.toMatch(/private-(door|photo|guest|series|payments)/)
  await act(async () => root.render(page))
}
function field(id: string) {
  return container.querySelector<HTMLInputElement>('#event-' + id)!
}
async function editTitle(title: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
      field('title'),
      title,
    )
    field('title').dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function press(text: string) {
  const button = [...container.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === text,
  )
  expect(button, text).toBeDefined()
  await act(async () => button!.click())
}

describe('planning another session from a recap', () => {
  it('preserves the destination through sign-in and never queries the source while signed out', async () => {
    mock.account.mockResolvedValue(null)
    await expect(open({ autopublish: '1' })).rejects.toThrow(
      '/host?next=%2Fhost%2Fnew%3Frepeat%3Dmorning',
    )
    expect(mock.session).not.toHaveBeenCalled()
    expect(mock.clubs).not.toHaveBeenCalled()
  })
  it('rejects malformed and ambiguous choices without falling back to the latest session', async () => {
    for (const repeat of ['', ['morning', 'other'], '../other'])
      await expect(open({ repeat })).rejects.toThrow('not-found')
    expect(mock.session).not.toHaveBeenCalled()
  })
  it('rejects missing, mismatched, cancelled, live and future sessions', async () => {
    for (const source of [
      null,
      { ...previous, id: 'other' },
      { ...previous, hostId: 'another' },
      { ...previous, status: 'CANCELLED' },
      { ...previous, startsAt: new Date(Date.now() - 1000), endsAt: null },
      { ...previous, startsAt: new Date(Date.now() + 86400000), endsAt: null },
    ]) {
      mock.session.mockResolvedValue(source)
      await expect(open()).rejects.toThrow('not-found')
    }
    expect(mock.publish).not.toHaveBeenCalled()
    expect(localStorage.length).toBe(1)
  })
  it('prefills the chosen session for the next Singapore weekday and creates only after review', async () => {
    await open({
      fresh: '1',
      setup: '1',
      autopublish: '1',
      draft: 'old',
      vibe: 'pilates',
      club: 'different',
    })
    expect(mock.session).toHaveBeenCalledOnce()
    const { where, select } = mock.session.mock.calls[0][0]
    expect(where).toEqual({
      id: previous.id,
      hostId: host.id,
      status: { in: ['PUBLISHED', 'ARCHIVED'] },
    })
    expect(Object.keys(select).join(' ')).not.toMatch(
      /rsvps|doorToken|feedback|recap|payment|stripe/i,
    )
    expect(mock.lookup).not.toHaveBeenCalled()
    expect(
      container.querySelector('a[aria-label="Back to session recap"]')?.getAttribute('href'),
    ).toBe('/host/events/morning/recap')
    expect(container.textContent).toContain('New draft from Sunday shakeout')
    expect(container.textContent).not.toContain('Start fresh')
    expect(field('title').value).toBe(previous.title)
    expect(field('date').value).toBe('2026-12-20')
    expect(field('start').value).toBe('07:30')
    expect(field('end').value).toBe('09:00')
    expect(field('price').value).toBe('12.5')
    await editTitle('Sunday recovery run')
    await press('Review session')
    expect(mock.publish).not.toHaveBeenCalled()
    await press('Publish session')
    expect(mock.publish).toHaveBeenCalledOnce()
    const [url, request] = mock.publish.mock.calls[0]
    expect(url).toBe('/api/host/events')
    expect(request.method).toBe('POST')
    expect(JSON.parse(request.body)).toMatchObject({
      title: 'Sunday recovery run',
      category: previous.category,
      description: previous.description,
      coverImage: previous.coverImage,
      locationName: previous.locationName,
      locationUrl: previous.locationUrl,
      latitude: previous.latitude,
      longitude: previous.longitude,
      routeUrl: previous.routeUrl,
      priceDollars: 12.5,
      listedOnMap: false,
      groupBuckets: previous.groupBuckets,
      communitySlug: club.slug,
      requireEmergencyContact: true,
      cancelCutoffHours: 12,
      repeatWeeks: 1,
      waiverText: previous.waiverText,
    })
    expect(request.body).not.toMatch(/private-|publishId|hostId|ticketCode|seriesId/)
    expect(mock.push).toHaveBeenCalledWith('/host/events/created?created=1')
    expect(localStorage.getItem(generalKey)).toBe(unrelated)
    expect(localStorage.length).toBe(1)
  })
  it('restores edits independently by organiser and event, ignoring auto-publish and fresh-start flags', async () => {
    await open()
    await editTitle('My saved changes')
    mock.session.mockResolvedValue({ ...previous, id: 'second', title: 'Thursday runners' })
    await open({ repeat: 'second' })
    expect(field('title').value).toBe('Thursday runners')
    mock.account.mockResolvedValue({ ...host, id: 'new-owner' })
    mock.session.mockResolvedValue({ ...previous, hostId: 'new-owner' })
    await open()
    expect(field('title').value).toBe(previous.title)
    mock.account.mockResolvedValue(host)
    mock.session.mockResolvedValue(previous)
    await open({ fresh: '1', autopublish: '1' })
    expect(field('title').value).toBe('My saved changes')
    expect(mock.publish).not.toHaveBeenCalled()
    expect(localStorage.getItem(generalKey)).toBe(unrelated)
  })
  it('skips the same Sunday slot using only the signed-in organiser’s published session times', async () => {
    mock.schedule.mockResolvedValue([
      { startsAt: new Date('2026-12-19T23:30:00Z'), endsAt: new Date('2026-12-20T01:00:00Z') },
    ])
    await open()
    expect(mock.schedule).toHaveBeenCalledWith({
      where: {
        hostId: host.id,
        status: 'PUBLISHED',
        OR: [
          { endsAt: { gt: new Date('2026-12-19T23:30:00Z') } },
          { endsAt: null, startsAt: { gt: new Date('2026-12-19T22:30:00Z') } },
        ],
      },
      orderBy: { startsAt: 'asc' },
      select: { startsAt: true, endsAt: true },
    })
    expect(field('date').value).toBe('2026-12-27')
    expect(field('start').value).toBe('07:30')
    expect(field('end').value).toBe('09:00')
  })

  it('uses the one-hour default on either side, considers partial overlaps and permits touching endpoints', async () => {
    mock.session.mockResolvedValue({ ...previous, endsAt: null })
    mock.schedule.mockResolvedValue([
      { startsAt: new Date('2026-12-19T23:00:00Z'), endsAt: null },
      { startsAt: new Date('2026-12-27T00:20:00Z'), endsAt: new Date('2026-12-27T01:00:00Z') },
      { startsAt: new Date('2027-01-02T22:00:00Z'), endsAt: new Date('2027-01-02T23:30:00Z') },
      { startsAt: new Date('2027-01-03T00:30:00Z'), endsAt: null },
    ])
    await open()
    expect(field('date').value).toBe('2027-01-03')
    expect(field('end').value).toBe('')
  })

  it('keeps the date of a previously saved draft when a new conflict appears', async () => {
    await open()
    await editTitle('Previously edited on this device')
    mock.session.mockResolvedValueOnce({ ...previous, id: 'different' })
    await open({ repeat: 'different' })
    mock.schedule.mockResolvedValue([{ startsAt: new Date('2026-12-19T23:30:00Z'), endsAt: null }])
    await open()
    expect(field('title').value).toBe('Previously edited on this device')
    expect(field('date').value).toBe('2026-12-20')
    expect(mock.publish).not.toHaveBeenCalled()
  })

  it('does not consult the schedule for the ordinary new-session flow', async () => {
    await act(async () =>
      root.render(await HostNewEventPage({ searchParams: Promise.resolve({}) })),
    )
    expect(mock.schedule).not.toHaveBeenCalled()
  })

  it('uses a future date even for an old archive and drops a revoked club association', async () => {
    mock.session.mockResolvedValue({
      ...previous,
      status: 'ARCHIVED',
      startsAt: new Date('2014-12-13T23:30:00Z'),
      endsAt: null,
    })
    mock.clubs.mockResolvedValue([])
    await open()
    expect(field('date').value).toBe('2026-12-20')
    expect(field('end').value).toBe('')
    await press('Review session')
    await press('Publish session')
    expect(JSON.parse(mock.publish.mock.calls[0][1].body)).not.toHaveProperty('communitySlug')
  })
})
