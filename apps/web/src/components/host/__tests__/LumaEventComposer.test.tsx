import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LumaEventComposer, type ComposerInitialValues } from '../LumaEventComposer'

const replace = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn() }),
}))
vi.mock('@/lib/prisma', () => ({ prisma: {} }))
vi.mock('@/components/events/EventCoverVisual', () => ({ EventCoverVisual: () => null }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const initialValues: ComposerInitialValues = {
  id: 'event-1',
  title: 'Social run',
  description: '',
  category: 'running',
  communitySlug: '',
  date: '2099-01-01',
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
  vi.restoreAllMocks()
  localStorage.clear()
  replace.mockClear()
  vi.unstubAllGlobals()
})

function button(text: string) {
  const match = Array.from(container.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === text,
  )
  expect(match, `Missing button: ${text}`).toBeDefined()
  return match!
}

async function choose(text: string) {
  await act(async () => button(text).click())
}

async function fill(id: string, value: string) {
  const input = document.getElementById(id)
  expect(input, `Missing input: ${id}`).toBeInstanceOf(HTMLInputElement)
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input!.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('reviewing a new session before publishing', () => {
  const preview = () => container.querySelector('section[aria-label="Guest preview"]')
  const dialog = () => document.querySelector('[role="dialog"]')

  async function design(signedIn: boolean, overrides: Partial<ComposerInitialValues> = {}) {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ rosterUrl: '/host/events/created' }),
    })
    vi.stubGlobal('fetch', fetchMock)
    const host = signedIn
      ? { id: 'host-1', email: 'host@example.invalid', name: 'Kai', clubName: 'Crew' }
      : null
    await act(async () =>
      root.render(
        <LumaEventComposer
          mode="create"
          host={host}
          communities={[]}
          initialValues={{ ...initialValues, id: undefined, ...overrides }}
        />,
      ),
    )
    return fetchMock
  }

  it('focuses the first invalid field without showing a preview or requesting sign-in', async () => {
    const fetchMock = await design(false, { title: ' A ', locationName: '' })
    await choose('Review session')
    expect(preview()).toBeNull()
    expect(dialog()).toBeNull()
    expect(container.querySelector('[role="alert"]')?.textContent).toBeTruthy()
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('event-title'))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('keeps unsaved edits through review and back, and publishes only on the final click', async () => {
    const fetchMock = await design(true)
    const name = 'Evening waterfront run'
    await fill('event-title', name)
    expect(button('Review session').type).toBe('submit')
    await choose('Review session')
    expect(container.textContent).toContain('Review your session')
    expect(preview()?.textContent).toContain(name)
    expect(preview()?.textContent).toContain(initialValues.locationName)
    expect(dialog()).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
    await choose('Edit details')
    expect(preview()).toBeNull()
    expect(container.querySelector<HTMLInputElement>('#event-title')?.value).toBe(name)
    await choose('Review session')
    expect(button('Publish session').type).toBe('button')
    expect(fetchMock).not.toHaveBeenCalled()
    await choose('Publish session')
    expect(fetchMock).toHaveBeenCalledOnce()
    const [path, request] = fetchMock.mock.calls[0]
    expect(path).toBe('/api/host/events')
    expect(request.method).toBe('POST')
    expect(JSON.parse(request.body)).toMatchObject({
      title: name,
      locationName: initialValues.locationName,
    })
    expect(localStorage.getItem('sb_host_draft_v1')).toBeNull()
  })

  it('lets a signed-out host review before opening the email dialog without making a request', async () => {
    const fetchMock = await design(false)
    expect(dialog()).toBeNull()
    await choose('Review session')
    expect(preview()).not.toBeNull()
    expect(dialog()).toBeNull()
    expect(button('Continue with email').type).toBe('button')
    expect(fetchMock).not.toHaveBeenCalled()
    await choose('Continue with email')
    expect(dialog()?.querySelector('input[type="email"]')).toBeInstanceOf(HTMLInputElement)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('binds the emailed publish link to the locally reviewed draft', async () => {
    const request = await design(false)
    await choose('Review session')
    await choose('Continue with email')
    await fill('publish-email', 'host@example.invalid')
    await act(async () =>
      dialog()!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click(),
    )
    expect(request).toHaveBeenCalledOnce()
    const [path, options] = request.mock.calls[0]
    expect(path).toBe('/api/host/auth/request')
    expect(options.method).toBe('POST')
    const stored = JSON.parse(localStorage.getItem('sb_host_draft_v1')!)
    expect(stored.publishId).toMatch(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i)
    const body = JSON.parse(options.body)
    expect(body.next).toBe('/host/new?autopublish=1&draft=' + stored.publishId)
    expect(body).not.toHaveProperty('publishId')
    expect(body).not.toHaveProperty('title')
  })

  it('keeps the review open if the email link would have no stored draft to publish', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage unavailable', 'QuotaExceededError')
    })
    const fetchMock = await design(false)
    await choose('Review session')
    await choose('Continue with email')
    expect(dialog()).toBeNull()
    expect(preview()?.textContent).toContain(initialValues.title)
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('save your draft')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rechecks Singapore time if the session starts while the host is reviewing', async () => {
    const clock = vi.spyOn(Date, 'now')
    const start = Date.parse(initialValues.date + 'T07:30:00+08:00')
    clock.mockReturnValue(start - 60_000)
    const fetchMock = await design(true)
    await choose('Review session')
    clock.mockReturnValue(start)
    await choose('Publish session')
    expect(preview()).toBeNull()
    expect(container.querySelector('[aria-invalid="true"]')?.id).toBe('event-start')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('creating a session from a template', () => {
  const key = 'sb_host_draft_v1'
  const stored = { ...initialValues, title: 'Evening run', capacity: '11', templateId: 'run' }
  const template = {
    ...initialValues,
    title: 'Morning Pilates',
    category: 'pilates',
    locationName: '',
    locationUrl: '',
    latitude: null,
    longitude: null,
    capacity: '20',
  }
  async function open(
    templateId?: string,
    flags: { freshStart?: boolean; autoPublish?: boolean; publishId?: string } = {},
  ) {
    await act(async () =>
      root.render(
        <LumaEventComposer
          key={templateId || 'default'}
          mode="create"
          templateId={templateId}
          host={{ id: 'host-1', email: 'host@example.invalid', name: 'Kai', clubName: 'Crew' }}
          communities={[]}
          initialValues={templateId === 'pilates' ? template : initialValues}
          {...flags}
        />,
      ),
    )
  }

  it('leaves the saved draft untouched until the host chooses and resumes it on the default route', async () => {
    localStorage.setItem(key, JSON.stringify(stored))
    const save = vi.spyOn(Storage.prototype, 'setItem')
    await open('pilates')
    expect(container.textContent).toContain(stored.title)
    expect(container.textContent).toContain(template.title)
    expect(container.querySelector('form')).toBeNull()
    await choose('Resume draft')
    expect(replace).toHaveBeenCalledWith('/host/new')
    expect(save).not.toHaveBeenCalled()
    await open()
    expect(container.querySelector<HTMLInputElement>('#event-title')?.value).toBe(stored.title)
    expect(save).toHaveBeenCalledOnce()
    expect(JSON.parse(save.mock.calls[0][1])).toMatchObject({
      templateId: 'run',
      title: stored.title,
      capacity: '11',
    })
  })

  it('requires an explicit replacement for older drafts without a template ID', async () => {
    localStorage.setItem(key, JSON.stringify({ ...stored, templateId: undefined }))
    await open('pilates')
    expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({ title: stored.title })
    await choose('Replace draft')
    expect(container.querySelector<HTMLInputElement>('#event-title')?.value).toBe(template.title)
    expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({
      templateId: 'pilates',
      title: template.title,
      capacity: '20',
      locationName: '',
      latitude: null,
    })
  })

  it('resumes the same template without writing the initial defaults first', async () => {
    localStorage.setItem(key, JSON.stringify(stored))
    const save = vi.spyOn(Storage.prototype, 'setItem')
    await open('run')
    expect(container.querySelector<HTMLInputElement>('#event-title')?.value).toBe(stored.title)
    expect(save).toHaveBeenCalledOnce()
    expect(JSON.parse(save.mock.calls[0][1])).toMatchObject({
      title: stored.title,
      templateId: 'run',
    })
  })

  it('keeps an empty meeting spot when resuming over a previous event', async () => {
    localStorage.setItem(key, JSON.stringify({ ...template, templateId: 'pilates' }))
    await open('run')
    await choose('Resume draft')
    await open()
    expect(container.querySelector<HTMLInputElement>('#event-location')?.value).toBe('')
    expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({
      templateId: 'pilates',
      locationName: '',
      locationUrl: '',
      latitude: null,
      longitude: null,
    })
  })

  it('honours an explicit fresh start', async () => {
    localStorage.setItem(key, JSON.stringify(stored))
    await open('pilates', { freshStart: true })
    expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({
      title: template.title,
      templateId: 'pilates',
    })
  })

  it.each(['review-b', undefined])(
    'does not auto-publish a different or unbound draft (%s)',
    async (publishId) => {
      const publish = vi.fn()
      vi.stubGlobal('fetch', publish)
      localStorage.setItem(key, JSON.stringify({ ...stored, publishId }))
      await open(undefined, { autoPublish: true, publishId: 'review-a' })
      expect(publish).not.toHaveBeenCalled()
      expect(container.querySelector('[role="alert"]')?.textContent).toMatch(/draft|link|review/i)
      expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({ title: stored.title })
    },
  )

  it.each(['review-a', undefined])(
    'publishes matching and legacy drafts after sign-in without sending local metadata (%s)',
    async (publishId) => {
      localStorage.setItem(key, JSON.stringify({ ...stored, publishId }))
      const publish = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ rosterUrl: '/host/events/created' }),
      })
      vi.stubGlobal('fetch', publish)
      await open(undefined, { autoPublish: true, publishId })
      expect(publish).toHaveBeenCalledOnce()
      expect(publish.mock.calls[0][0]).toBe('/api/host/events')
      expect(publish.mock.calls[0][1].method).toBe('POST')
      const sent = JSON.parse(publish.mock.calls[0][1].body)
      expect(sent.title).toBe(stored.title)
      expect(sent).not.toHaveProperty('templateId')
      expect(sent).not.toHaveProperty('publishId')
      expect(localStorage.getItem(key)).toBeNull()
    },
  )
})

describe('editing a published session', () => {
  async function edit(overrides: Partial<ComposerInitialValues> = {}) {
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
          initialValues={{ ...initialValues, ...overrides }}
        />,
      ),
    )
    return fetchMock
  }

  it.each([0, 1.5])(
    'rejects an invalid group capacity of %s instead of removing the limit',
    async (capacity) => {
      const patch = await edit({ groupBuckets: [{ label: 'Social pace', capacity }] })
      await choose('Save changes')
      expect(patch).not.toHaveBeenCalled()
      expect(container.querySelector('[role="alert"]')?.textContent).toBeTruthy()
    },
  )

  it('allows editing a past session and explicitly clears optional details in the PATCH', async () => {
    const patch = await edit({
      date: '2020-01-01',
      routeUrl: 'https://route.example/10k',
      paceOrLevel: 'All paces',
      wetWeatherPlan: 'Meet under shelter',
    })
    await choose('Map & route')
    await fill('event-route-url', '')
    await act(async () => container.querySelector<HTMLButtonElement>('#session-groups')!.click())
    await fill('pace-level', '')
    await fill('event-weather', '')
    await choose('Save changes')
    expect(patch).toHaveBeenCalledOnce()
    const [path, request] = patch.mock.calls[0]
    expect(path).toBe('/api/host/events/event-1')
    expect(request.method).toBe('PATCH')
    expect(JSON.parse(request.body)).toMatchObject({
      date: '2020-01-01',
      routeUrl: '',
      paceOrLevel: '',
      wetWeatherPlan: '',
    })
  })

  it('publishes the replacement venue without retaining the previous Maps link', async () => {
    const fetchMock = await edit()
    await fill('event-location', 'Bedok Reservoir')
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
