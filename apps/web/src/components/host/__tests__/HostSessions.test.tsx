import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HostSessionSummary } from '@/lib/host-session-summary'
import { HostSessions } from '../HostSessions'

vi.mock('@/components/events/EventCoverVisual', () => ({ EventCoverVisual: () => null }))
vi.mock('../WorkspaceMenu', () => ({ SessionMenu: () => null }))

const past: HostSessionSummary = {
  id: 'past',
  slug: 'sunrise',
  title: 'Sunrise run',
  locationName: 'Marina Barrage',
  category: 'running',
  coverImage: null,
  listedOnMap: true,
  startsAt: '2026-12-13T00:00:00Z',
  dateLabel: 'Sun, 13 Dec',
  timeLabel: '8 am',
  priceLabel: 'Free',
  view: 'past',
  ongoing: false,
  capacity: 24,
  confirmed: 20,
  checkedIn: 18,
  waiting: 0,
  pending: 0,
  offered: 0,
  held: 0,
  spotsLeft: 4,
}
const sessions: HostSessionSummary[] = [
  past,
  { ...past, id: 'next', view: 'upcoming', title: 'Next run', checkedIn: 0 },
  { ...past, id: 'cancelled', view: 'cancelled', title: 'Cancelled run' },
]
let root: Root
let container: HTMLDivElement
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  window.history.replaceState(null, '', '/host?view=past')
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})
async function tab(label: string) {
  const button = [...container.querySelectorAll('button')].find((b) =>
    b.textContent?.startsWith(label),
  )
  await act(async () => button!.click())
}
describe('Session dashboard', () => {
  it('opens completed sessions on the recap and counts attendance against confirmed bookings', async () => {
    await act(async () => root.render(<HostSessions sessions={sessions} initialView="past" />))
    const row = container.querySelector('li')!
    expect(row.textContent).toContain('18 of 20 checked in')
    expect(row.textContent).toContain('View recap')
    expect([...row.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      '/host/events/past/recap',
      '/host/events/past/recap',
    ])
    expect(container.textContent).not.toContain('Next run')
  })
  it('retains the selected tab on return and keeps other sessions on their guest lists', async () => {
    await act(async () => root.render(<HostSessions sessions={sessions} initialView="past" />))
    await tab('Cancelled')
    expect(window.location.search).toBe('?view=cancelled')
    expect(container.querySelector('li a')?.getAttribute('href')).toBe('/host/events/cancelled')
    await tab('Upcoming')
    expect(window.location.search).toBe('')
    expect(container.querySelector('article a')?.getAttribute('href')).toBe('/host/events/next')
    expect(container.textContent).not.toContain('View recap')
    await tab('Past')
    expect(window.location.search).toBe('?view=past')
    expect(container.textContent).toContain('View recap')
  })
})
