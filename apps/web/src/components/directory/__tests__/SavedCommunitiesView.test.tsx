import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { club, session } from '@/lib/__tests__/fixtures/directory'
import { clubSuggestions, savedDirectory, savedListings } from '@/lib/saved-directory'
import { SavedCommunitiesView } from '../SavedCommunitiesView'

const router = vi.hoisted(() => ({ refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))

const now = Date.parse('2026-12-17T06:30:00+08:00')
const other = { ...club, slug: 'other', name: 'Spin', category: 'social-fitness' }
const clubs = [club, other]
const run = session('run', { clubSlug: club.slug, title: 'Coffee run', spotsLeft: 6 })
const evening = session('evening', {
  clubSlug: other.slug,
  title: 'Evening ride',
  startsAtIso: '2026-12-17T19:00:00+08:00',
})
const full = session('full', {
  clubSlug: club.slug,
  title: 'Sunrise run',
  date: '2026-12-18',
  isFull: true,
})
const key = 'sweatbuddies:saved-communities:v2'

describe('Saved schedule', () => {
  it('leaves attendance, profiles and unrelated sessions out of the browser payload', () => {
    const data = savedListings(clubs, [{ ...run, recentNames: ['Private'] }, session('unlinked')])
    expect(data.events).toHaveLength(1)
    expect(data.events[0]).not.toHaveProperty('recentNames')
    expect(data.events[0]).not.toHaveProperty('latestBeacon')
    expect(data.communities[0]).not.toHaveProperty('description')
    expect(savedDirectory(data.communities, data.events, [club.slug], now).sessionCount).toBe(1)
  })

  it('keeps bookmark order, matches only listed clubs by slug and groups once per session in start order', () => {
    const similar = session('similar', { clubName: club.name, clubSlug: null })
    const privateClub = session('unknown', { clubSlug: 'unknown' })
    const data = savedDirectory(
      clubs,
      [full, evening, similar, privateClub, run, run],
      ['other', 'unknown', club.slug, club.slug],
      now,
    )
    expect(data.unavailable).toBe(1)
    expect(data.clubs).toEqual([other, club])
    expect(data.sessionCount).toBe(3)
    expect(data.next.get(club.slug)).toBe(run)
    expect([...data.days.keys()]).toEqual(['2026-12-17', '2026-12-18'])
    expect(data.days.get('2026-12-17')?.map((s) => s.event)).toEqual([run, evening])
    expect(savedDirectory(clubs, [full, evening, run], [other.slug], now).sessionCount).toBe(1)
  })
  it('drops finished and malformed sessions while retaining ongoing and waitlisted sessions', () => {
    const ended = { ...run, id: 'past', startsAtIso: '2026-12-17T05:30:00+08:00' }
    const open = { ...ended, id: 'open', endsAtIso: '2026-12-17T06:31:00+08:00' }
    const events = [ended, open, { ...run, id: 'bad', startsAtIso: 'invalid' }, full]
    const data = savedDirectory(clubs, events, [club.slug], now)
    expect(data.sessionCount).toBe(2)
    expect(data.next.get(club.slug)).toBe(open)
    expect(savedDirectory(clubs, events, [club.slug], now + 60000).next.get(club.slug)).toBe(full)
  })
  it('suggests a mix of activities with photos and prioritises clubs with dated sessions', () => {
    const a = { ...club, coverImage: '/a.jpg' }
    const b = { ...a, slug: 'brisk-2', name: 'A second run club' }
    const c = { ...other, coverImage: '/c.jpg' }
    expect(clubSuggestions([b, a, c], new Map([[a.slug, run]]))).toEqual([a, c, b])
  })
})

describe('Saved clubs and upcoming sessions', () => {
  let root: ReturnType<typeof createRoot>
  let mount: HTMLDivElement
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.useFakeTimers()
    vi.setSystemTime(now)
    window.localStorage.clear()
    mount = document.createElement('div')
    document.body.appendChild(mount)
    root = createRoot(mount)
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    mount.remove()
    window.localStorage.clear()
    history.replaceState(null, '', '/')
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  async function render(slugs: string[], url = '/saved', events = [full, run]) {
    window.localStorage.setItem(key, JSON.stringify(slugs))
    history.replaceState(null, '', url)
    await act(async () =>
      root.render(<SavedCommunitiesView communities={clubs} events={events} serverNowMs={now} />),
    )
  }
  it('saves from a first visit without a sign-in and opens a session with the correct return path', async () => {
    await render([])
    expect(mount.textContent).toContain('No saved clubs yet')
    await act(async () =>
      mount.querySelector<HTMLButtonElement>('[aria-label="Save Brisk"]')!.click(),
    )
    expect(JSON.parse(window.localStorage.getItem(key)!)).toEqual([club.slug])
    expect(mount.querySelector('[aria-label^="Next session"]')?.getAttribute('href')).toBe(
      '/e/run?from=saved&back=%2Fsaved',
    )
    expect(mount.querySelector('article')?.textContent).toContain('Coffee run')
    await act(async () => mount.querySelectorAll<HTMLButtonElement>('nav button')[1]!.click())
    expect(location.search).toBe('?view=upcoming')
    expect(mount.querySelector('section a')?.getAttribute('href')).toBe(
      '/e/run?from=saved&back=%2Fsaved%3Fview%3Dupcoming',
    )
    expect(mount.textContent).toContain('Waitlist')
    expect(mount.textContent).toContain('6 spots left')
    expect(mount.textContent).toContain('7:00 AM')
  })
  it('uses the club schedule when no dates are listed and keeps unavailable bookmarks', async () => {
    await render([other.slug, 'temporarily-unlisted'])
    expect(mount.textContent).toContain('No upcoming dates listed')
    expect(mount.textContent).toContain('One saved club is currently unavailable')
    expect(mount.querySelector('article a:last-child')?.getAttribute('href')).toBe(
      '/communities/other?back=%2Fsaved',
    )
    expect(mount.querySelector('a[href^="/e/"]')).toBeNull()
    expect(JSON.parse(window.localStorage.getItem(key)!)).toEqual([
      other.slug,
      'temporarily-unlisted',
    ])
  })
  it('opens Upcoming directly and retires a session while the view is open', async () => {
    await render([club.slug], '/saved?view=upcoming', [
      {
        ...run,
        startsAtIso: new Date(now - 2000).toISOString(),
        endsAtIso: new Date(now + 13000).toISOString(),
      },
    ])
    expect(mount.textContent).toContain('Happening now')
    await act(async () => {
      vi.advanceTimersByTime(30000)
    })
    expect(mount.textContent).toContain('No upcoming sessions')
    expect(mount.querySelector('a[href^="/e/"]')).toBeNull()
  })
})
