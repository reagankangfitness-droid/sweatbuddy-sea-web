import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LumaEventComposer, type ComposerInitialValues } from '../LumaEventComposer'

vi.mock('@/lib/prisma', () => ({ prisma: {} }))
vi.mock('@/components/events/EventCoverVisual', () => ({ EventCoverVisual: () => null }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const initialValues: ComposerInitialValues = {
  id: 'event-1',
  title: 'Social run',
  description: '',
  category: 'running',
  communitySlug: '',
  date: '2027-01-01',
  startTime: '07:30',
  endTime: '09:00',
  locationName: 'Marina Barrage',
  locationUrl: 'https://maps.google.com/?q=Marina+Barrage',
  latitude: 1.2806,
  longitude: 103.8712,
  coverImage: '/images/hero/run.jpg',
  listedOnMap: true,
  sweatTags: [],
  paceOrLevel: '',
  wetWeatherPlan: '',
  soloFriendly: true,
  capacity: '25',
  priceDollars: '0',
  waiverText: 'Waiver',
}
let container: HTMLDivElement
let root: Root
beforeEach(() => {
  ;(
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe('editing a meeting spot', () => {
  it('publishes the replacement venue without retaining the previous Maps link', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ rosterUrl: '/host/events/event-1' }) })
    vi.stubGlobal('fetch', fetchMock)
    await act(async () =>
      root.render(
        <LumaEventComposer
          mode="edit"
          host={{ id: 'host-1', email: 'host@example.invalid', name: 'Kai', clubName: 'Crew' }}
          communities={[]}
          initialValues={initialValues}
        />,
      ),
    )
    const location = container.querySelector<HTMLInputElement>('#event-location')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
        location,
        'Bedok Reservoir',
      )
      location.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      container
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(fetchMock).toHaveBeenCalledOnce()
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(sent.locationName).toBe('Bedok Reservoir')
    expect(sent).not.toHaveProperty('locationUrl')
    expect(sent.latitude).not.toBe(initialValues.latitude)
    expect(sent.longitude).not.toBe(initialValues.longitude)
  })
})
