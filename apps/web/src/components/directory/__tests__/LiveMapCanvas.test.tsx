import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LiveMapEvent } from '@/lib/live-map'
import { LiveMapCanvas } from '../LiveMapCanvas'

const mock = vi.hoisted(() => ({
  start: vi.fn(),
  fit: vi.fn(),
  focus: vi.fn(),
  listeners: new Map<string, () => void>(),
}))

vi.mock('maplibre-gl', () => ({
  default: {
    Map: class {
      constructor() {
        mock.start()
      }
      addControl() {}
      getContainer() {
        return { clientWidth: 390, clientHeight: 535 }
      }
      getZoom() {
        return 11
      }
      project([lng]: number[]) {
        return { x: lng > 103.9 ? 300 : 140, y: 180 }
      }
      on(name: string, fn: () => void) {
        mock.listeners.set(name, fn)
      }
      off(name: string) {
        mock.listeners.delete(name)
      }
      remove() {
        mock.listeners.clear()
      }
      fitBounds = mock.fit
      easeTo = mock.focus
    },
    AttributionControl: class {},
  },
  NavigationControl: class {},
  LngLatBounds: class {
    extend() {}
  },
}))

const session: LiveMapEvent = {
  id: 'bay',
  source: 'hosted',
  title: 'Bay loop',
  clubName: 'Night Owls',
  clubSlug: null,
  category: 'running',
  date: '2026-12-16',
  startTime: '21:30',
  timeLabel: '9:30 PM',
  startsAtIso: '2026-12-16T13:30:00Z',
  endsAtIso: '2026-12-16T17:00:00Z',
  place: 'Marina Bay',
  latitude: 1.28,
  longitude: 103.86,
  coverImage: null,
  hostedEventSlug: 'bay',
  priceCents: 0,
  capacity: null,
  spotsLeft: null,
  waitlistCount: 0,
  isFull: false,
  externalUrl: null,
  joinPlatform: 'sweatbuddies',
  isOneOff: true,
  confirmedRsvpCount: 0,
  pulseCount: 0,
  soloCount: 0,
  recentNames: [],
  latestBeacon: null,
}

const venues = [
  session,
  { ...session, id: 'walk', title: 'Night walk' },
  { ...session, id: 'east', title: 'East loop', longitude: 103.92, place: 'East Coast' },
]

describe('discovery map', () => {
  let mount: HTMLDivElement
  let root: ReturnType<typeof createRoot>
  const select = vi.fn()
  const render = (selectedId: string | null = null) =>
    act(async () =>
      root.render(
        <LiveMapCanvas
          discovery
          mode="live"
          liveEvents={venues}
          communities={[]}
          selectedId={selectedId}
          hoveredId={null}
          rippledId={null}
          onSelect={select}
          userLocation={null}
          flyToTarget={null}
          flyToUserKey={0}
          nowMs={Date.parse('2026-12-16T16:15:00Z')}
        />,
      ),
    )
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )
    mount = document.createElement('div')
    document.body.appendChild(mount)
    root = createRoot(mount)
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    mount.remove()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('groups nearby pins, keeps ongoing sessions live and centers selection above the card', async () => {
    await render()
    await act(async () => mock.listeners.get('load')!())
    expect(mount.querySelectorAll('[aria-label="Session locations"] button')).toHaveLength(2)
    expect(mock.fit.mock.calls[0][1].padding.left).toBeLessThan(60)
    await act(async () =>
      mount
        .querySelector<HTMLButtonElement>('button[aria-label="2 sessions near Marina Bay"]')!
        .click(),
    )
    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain('Happening now')
    await act(async () => dialog.querySelectorAll<HTMLButtonElement>('li button')[1].click())
    expect(select).toHaveBeenCalledWith('walk')
    await render('walk')
    expect(mock.focus).toHaveBeenCalledWith(
      expect.objectContaining({ center: [103.86, 1.28], offset: [-12, -62] }),
    )
  })

  it('lets guests choose a venue without WebGL and retry without a page reload', async () => {
    mock.start.mockImplementationOnce(() => {
      throw new Error('WebGL unavailable')
    })
    await render()
    expect(mount.textContent).toContain('Browse by venue')
    expect(mount.querySelectorAll('li')).toHaveLength(2)
    await act(async () => mount.querySelectorAll<HTMLButtonElement>('li button')[1].click())
    expect(select).toHaveBeenCalledWith('east')
    await act(async () => mount.querySelector('button')!.click())
    await act(async () => mock.listeners.get('load')!())
    expect(mount.querySelector('[aria-label="Session locations"]')).not.toBeNull()
  })

  it('offers venues if the map style request never finishes', async () => {
    vi.useFakeTimers()
    await render()
    await act(async () => {
      vi.advanceTimersByTime(10_000)
    })
    expect(mount.textContent).toContain('Retry map')
    expect(mount.textContent).toContain('Marina Bay')
    expect(mount.textContent).not.toContain('Loading live map')
  })
})
