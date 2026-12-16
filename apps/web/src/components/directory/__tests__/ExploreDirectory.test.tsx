import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest'
import { ExploreDirectory } from '../ExploreDirectory'
import type { LiveMapEvent } from '@/lib/live-map'

vi.mock('@/components/account/HeaderAccountMenu', () => ({ HeaderAccountMenu: () => null }))
vi.mock('next/dynamic', () => ({
  default: () =>
    function MapStub({ liveEvents }: { liveEvents: LiveMapEvent[] }) {
      return <div data-map={liveEvents.map((e) => e.id).join(',')} />
    },
}))

const now = Date.parse('2026-12-16T06:30:00+08:00')
const event: LiveMapEvent = {
  id: 'run',
  source: 'hosted',
  title: 'Sunday social run',
  clubName: 'Sunrise Club',
  clubSlug: null,
  category: 'running',
  place: 'East Coast',
  date: '2026-12-17',
  timeLabel: '7 am',
  startTime: '07:00',
  startsAtIso: '2026-12-17T07:00:00+08:00',
  latitude: 1.3,
  longitude: 103.91,
  coverImage: null,
  hostedEventSlug: 'sunday-social',
  priceCents: 0,
  capacity: 10,
  spotsLeft: 1,
  isFull: false,
  waitlistCount: 0,
  externalUrl: null,
  joinPlatform: 'sweatbuddies',
  isOneOff: true,
  confirmedRsvpCount: 9,
  pulseCount: 0,
  soloCount: 0,
  recentNames: [],
  latestBeacon: null,
}
const paid = {
  ...event,
  id: 'other',
  title: 'Evening run',
  priceCents: 1500,
  hostedEventSlug: 'evening-run',
}

describe('Explore navigation', () => {
  let root: ReturnType<typeof createRoot>
  let mount: HTMLDivElement
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.spyOn(Date, 'now').mockReturnValue(now)
    mount = document.createElement('div')
    document.body.appendChild(mount)
    root = createRoot(mount)
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    mount.remove()
    history.replaceState(null, '', '/')
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  async function open(path: string) {
    history.replaceState(null, '', path)
    await act(async () =>
      root.render(<ExploreDirectory clubs={[]} events={[event, paid]} serverNowMs={now} />),
    )
  }
  it('keeps hosting, passes and saved clubs reachable without a floating navigation bar', async () => {
    await open('/map')
    for (const href of ['/me', '/saved', '/host/new'])
      expect(mount.querySelector('header a[href="' + href + '"]')).not.toBeNull()
    expect(mount.querySelectorAll('article')).toHaveLength(2)
  })
  it('preserves price, date and search between the list, map and guest page', async () => {
    await open('/map?view=sessions&q=Sunrise&date=tomorrow&free=1')
    expect(mount.querySelectorAll('article')).toHaveLength(1)
    expect(mount.querySelector('article')?.textContent).toContain('1 spot left')
    await act(async () =>
      mount.querySelector<HTMLButtonElement>('[aria-label="Show map"]')!.click(),
    )
    expect(mount.querySelector('[data-map]')?.getAttribute('data-map')).toBe('run')
    const href = new URL(mount.querySelector<HTMLAnchorElement>('article a')!.href)
    expect(href.pathname).toBe('/e/sunday-social')
    expect(href.searchParams.get('back')).toBe(
      '/map?view=sessions&layout=map&q=Sunrise&date=tomorrow&free=1',
    )
    await act(async () =>
      mount.querySelector<HTMLButtonElement>('[aria-label="Show list"]')!.click(),
    )
    expect(location.search).toBe('?view=sessions&q=Sunrise&date=tomorrow&free=1')
  })
  it('recovers from an empty search and clears its URL', async () => {
    await open('/map?q=NoSuchClub')
    expect(mount.textContent).toContain('No matching sessions')
    await act(async () =>
      mount.querySelector<HTMLButtonElement>('[aria-label="Clear search"]')!.click(),
    )
    expect(mount.querySelectorAll('article')).toHaveLength(2)
    expect(location.search).toBe('')
  })
})
