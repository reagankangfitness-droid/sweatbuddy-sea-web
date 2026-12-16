import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { club, session } from '@/lib/__tests__/fixtures/directory'
import type { SavedEvent } from '@/lib/saved-directory'
import { ClubSchedule } from '../ClubSchedule'

const router = vi.hoisted(() => ({ refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))
const now = Date.parse('2026-12-17T06:55:00+08:00')
const run = session('run', { clubSlug: club.slug, title: 'Easy run', spotsLeft: 4 })
const full = session('coffee', {
  clubSlug: club.slug,
  title: 'Coffee run',
  isFull: true,
  date: '2026-12-18',
})

describe('Club schedule', () => {
  let root: ReturnType<typeof createRoot>
  let mount: HTMLDivElement
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.useFakeTimers()
    vi.setSystemTime(now)
    window.history.replaceState(null, '', '/communities/brisk?back=%2Fsaved')
    mount = document.createElement('div')
    document.body.appendChild(mount)
    root = createRoot(mount)
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    mount.remove()
    history.replaceState(null, '', '/')
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
  async function show(events: SavedEvent[]) {
    await act(async () =>
      root.render(
        <ClubSchedule
          events={events}
          club={club}
          official={{ label: 'Website', href: club.primaryJoinUrl }}
          usualSchedule={club.usualSchedule}
          serverNowMs={now}
          gallery={null}
          singlePhoto={false}
          intro={<h1>Brisk</h1>}
          firstVisit={<p>Come solo</p>}
        />,
      ),
    )
  }
  it('offers the next dated booking, retains the saved return path and distinguishes a full run', async () => {
    await show([run, full])
    expect(mount.querySelector('a[aria-label="View next session"]')?.getAttribute('href')).toBe(
      '/e/run?from=club&back=%2Fcommunities%2Fbrisk%3Fback%3D%252Fsaved',
    )
    expect(mount.textContent).toContain('4 spots left')
    expect(mount.querySelector('a[aria-label^="Coffee run"]')?.textContent).toContain('Waitlist')
    await act(async () => mount.querySelectorAll<HTMLButtonElement>('nav button')[1].click())
    expect(mount.querySelector('nav [aria-pressed=true]')?.textContent).toBe('First visit')
    expect(
      mount.querySelector('section[aria-label="First visit"]')?.classList.contains('hidden'),
    ).toBe(false)
  })
  it('changes the main action at start and end time, without requiring a page refresh', async () => {
    await show([
      {
        ...run,
        startsAtIso: new Date(now + 5000).toISOString(),
        endsAtIso: new Date(now + 9500).toISOString(),
      },
      full,
    ])
    await act(async () => {
      vi.advanceTimersByTime(5000)
    })
    expect(mount.textContent).toContain('View current session')
    await act(async () => {
      vi.advanceTimersByTime(4500)
    })
    expect(mount.textContent).not.toContain('Easy run')
    expect(
      mount.querySelector('a[aria-label="View next session"]')?.getAttribute('href'),
    ).toContain('/e/coffee?')
  })
  it('uses a club signup sheet for directory sessions, with the official channel when the last date ends', async () => {
    await show([
      {
        ...run,
        hostedEventSlug: null,
        priceCents: null,
        externalUrl: 'https://example.com/signup',
        startsAtIso: new Date(now - 10000).toISOString(),
        endsAtIso: new Date(now + 1000).toISOString(),
      },
    ])
    expect(mount.querySelector('button[aria-label="View current session"]')).toBeTruthy()
    expect(mount.textContent).toContain('Club signup')
    expect(mount.textContent).not.toContain('4 spots left')
    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(mount.textContent).toContain('No upcoming dates listed')
    expect(mount.querySelector('a')?.getAttribute('href')).toBe(club.primaryJoinUrl)
  })
})
