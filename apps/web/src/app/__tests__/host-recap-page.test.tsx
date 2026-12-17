import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import RecapPage from '../host/events/[id]/recap/page'

const lookups = vi.hoisted(() => ({
  user: vi.fn(),
  event: vi.fn(),
  attendance: vi.fn(),
  photo: vi.fn(),
  next: vi.fn(),
}))
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(url)
  },
  notFound: () => {
    throw new Error('not found')
  },
  useRouter: () => ({}),
}))
vi.mock('@/lib/host-auth', () => ({ getCurrentHost: lookups.user }))
vi.mock('@/lib/recap-next', () => ({ getHostRecapNext: lookups.next }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    hostedEvent: { findFirst: lookups.event },
    eventRsvp: { findMany: lookups.attendance },
    eventRecapPhoto: { findUnique: lookups.photo },
  },
}))

const host = {
  id: 'owner-1',
  name: 'Jamie',
  clubName: 'Sunday Striders',
  email: 'host@example.org',
}
const event = {
  id: 'run-1',
  _count: { rsvps: 4 },
  hostId: host.id,
  status: 'PUBLISHED',
  startsAt: new Date('2020-01-01T00:00:00Z'),
  endsAt: null,
  title: 'Social 5K',
  locationName: 'Marina Barrage',
  category: 'running',
  coverImage: null,
  communitySlug: null,
  seriesId: null,
}
const next = {
  id: 'run-2',
  slug: 'social-run',
  title: 'Morning run',
  startsAt: '2099-01-02T00:00:00Z',
  endsAt: null,
  locationName: 'East Coast Park',
  category: 'running',
  coverImage: null,
  isFull: false,
  priceCents: 0,
}
const context = { params: Promise.resolve({ id: event.id }) }
const confirmed = {
  status: 'CONFIRMED',
  checkedInAt: event.startsAt,
  email: 'private-guest@example.org',
}
const replies = [true, true, false].map((wouldJoinAgain) => ({
  ...confirmed,
  feedback: { wouldJoinAgain, vibeTags: ['great-pacing'], privateNote: 'My private feedback' },
}))

beforeEach(() => {
  vi.resetAllMocks()
  lookups.user.mockResolvedValue(host)
  lookups.event.mockResolvedValue(event)
  lookups.attendance.mockResolvedValue([
    ...replies,
    { ...confirmed, feedback: null },
    { ...confirmed, checkedInAt: null, feedback: null },
  ])
  lookups.photo.mockResolvedValue({ hostedEventId: event.id })
  lookups.next.mockResolvedValue(next)
})

function expectNoRecapAccess() {
  expect(lookups.attendance).not.toHaveBeenCalled()
  expect(lookups.photo).not.toHaveBeenCalled()
  expect(lookups.next).not.toHaveBeenCalled()
}

async function render() {
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(await RecapPage(context))
  return container
}

function href(container: HTMLElement, label: string) {
  return [...container.querySelectorAll('a')]
    .find((a) => a.textContent?.trim() === label)
    ?.getAttribute('href')
}

describe('organiser session recap', () => {
  it('returns to the requested recap after sign-in without looking up the event', async () => {
    lookups.user.mockResolvedValue(null)
    await expect(RecapPage(context)).rejects.toThrow('/host?next=%2Fhost%2Fevents%2Frun-1%2Frecap')
    expect(lookups.event).not.toHaveBeenCalled()
    expectNoRecapAccess()
  })
  it('requires an event belonging to this organiser before loading any recap data', async () => {
    lookups.event.mockResolvedValue(null)
    await expect(RecapPage(context)).rejects.toThrow('not found')
    expect(lookups.event).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: event.id, hostId: host.id } }),
    )
    expectNoRecapAccess()
  })
  it.each([
    ['upcoming', { startsAt: new Date('2099-01-01') }],
    ['in progress', { endsAt: new Date('2099-01-01') }],
    ['cancelled', { status: 'CANCELLED' }],
  ] as const)(
    'sends a %s session back to its roster without loading recap data',
    async (_, changes) => {
      lookups.event.mockResolvedValue({ ...event, ...changes })
      await expect(RecapPage(context)).rejects.toThrow('/host/events/run-1')
      expectNoRecapAccess()
    },
  )
  it('loads only the recap fields and shows aggregate ratings from three verified replies', async () => {
    const page = await render()
    expect(lookups.event).toHaveBeenCalledExactlyOnceWith({
      where: { id: event.id, hostId: host.id },
      select: {
        id: true,
        hostId: true,
        startsAt: true,
        endsAt: true,
        title: true,
        locationName: true,
        status: true,
        coverImage: true,
        category: true,
        communitySlug: true,
        seriesId: true,
        _count: {
          select: {
            rsvps: {
              where: {
                status: 'CONFIRMED',
                checkedInAt: { not: null, lte: expect.any(Date) },
                NOT: { email: { equals: host.email, mode: 'insensitive' } },
              },
            },
          },
        },
      },
    })
    expect(lookups.attendance).toHaveBeenCalledExactlyOnceWith({
      where: { hostedEventId: event.id, status: 'CONFIRMED' },
      select: {
        status: true,
        checkedInAt: true,
        feedback: { select: { wouldJoinAgain: true, vibeTags: true } },
      },
    })
    expect(lookups.photo).toHaveBeenCalledExactlyOnceWith({
      where: { hostedEventId: event.id },
      select: { hostedEventId: true },
    })
    const main = page.querySelector('main')!
    expect(main.querySelector('img[alt="Group photo"]')?.getAttribute('src')).toBe(
      '/api/host/events/run-1/recap-photo',
    )
    expect(Array.from(main.querySelectorAll('a'), (a) => a.getAttribute('href'))).toContain(
      '/me/passport?view=hosted&stamp=run-1',
    )
    expect(main.textContent).toContain('4 of 5 checked in')
    expect(main.textContent).toContain('67%')
    expect(main.textContent).toContain('2 of 3 said yes')
    expect(main.textContent).toContain('Great pacing')
    expect(main.innerHTML).not.toMatch(/@example\.org|My private feedback/)
    expect(href(page, 'Guest list')).toBe('/host/events/run-1')
    expect(href(page, 'Sessions')).toBe('/host?view=past')
    expect(href(page, 'Invite guests')).toBe('/host/events/run-2?invite=1')
    expect(page.querySelector('h3')?.closest('a')?.getAttribute('href')).toBe('/host/events/run-2')
    expect(href(page, 'Plan another session')).toBe('/host/new?repeat=run-1')
  })

  it('does not offer a stamp if the only check-in belongs to the organiser', async () => {
    lookups.event.mockResolvedValue({ ...event, _count: { rsvps: 0 } })
    lookups.attendance.mockResolvedValue([{ ...confirmed, email: host.email, feedback: null }])
    const page = await render()
    expect(page.querySelector('a[href*="stamp="]')).toBeNull()
  })
  it.each([0, 1, 2])('withholds both tags and ratings for %i replies', async (count) => {
    lookups.attendance.mockResolvedValue([
      ...replies.slice(0, count),
      { ...confirmed, feedback: null },
    ])
    const page = await render()
    const feedback = page.querySelector('section[aria-labelledby="feedback-title"]')!
    expect(feedback.textContent).toContain('Results appear after 3 replies')
    expect(feedback.textContent).not.toMatch(/%|Would join again|said yes|Great pacing/)
    expect(feedback.querySelector('ul')).toBeNull()
  })

  it('links a full upcoming session to the waitlist invitation', async () => {
    lookups.next.mockResolvedValue({ ...next, isFull: true })
    const page = await render()
    expect(page.textContent).toContain('Waitlist open')
    expect(href(page, 'Share waitlist')).toBe('/host/events/run-2?invite=1')
    expect(href(page, 'Invite guests')).toBeUndefined()
  })
  it('keeps the repeat draft action when there is no next session or feedback', async () => {
    lookups.next.mockResolvedValue(null)
    lookups.attendance.mockResolvedValue([])
    lookups.photo.mockResolvedValue(null)
    const page = await render()
    expect(page.textContent).toContain('No confirmed bookings')
    expect(page.textContent).toContain('No check-ins were recorded')
    expect(page.querySelector('img[alt="Group photo"]')).toBeNull()
    expect(href(page, 'Invite guests')).toBeUndefined()
    expect(href(page, 'Plan another session')).toBe('/host/new?repeat=run-1')
  })
})
