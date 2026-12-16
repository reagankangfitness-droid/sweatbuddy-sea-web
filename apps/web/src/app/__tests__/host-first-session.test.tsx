import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HostNewEventPage from '../host/new/page'

const lookup = vi.hoisted(() => ({
  host: vi.fn(),
  options: vi.fn(),
  club: vi.fn(),
  status: vi.fn(),
  lastEvent: vi.fn(),
  publish: vi.fn(),
}))
vi.mock('next/navigation', () => ({
  redirect: (href: string) => {
    throw new Error(href)
  },
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock('@/lib/host-auth', () => ({ getCurrentHost: lookup.host }))
vi.mock('@/lib/directory', () => ({ getCommunityBySlug: lookup.club }))
vi.mock('@/lib/community-ownership', () => ({ getOwnedCommunityOptions: lookup.options }))
vi.mock('@/lib/host-onboarding', () => ({ getClubClaimStatus: lookup.status }))
vi.mock('@/lib/prisma', () => ({ prisma: { hostedEvent: { findFirst: lookup.lastEvent } } }))
vi.mock('@/components/events/EventCoverVisual', () => ({ EventCoverVisual: () => null }))
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }))

const club = {
  slug: 'sunday-striders',
  name: 'Sunday Striders',
  category: 'running',
  meetingPoint: 'Marina Barrage',
  coverImage: '/images/run.jpg',
  paceOrLevel: 'Easy pace',
  latitude: 1.2806,
  longitude: 103.8712,
}
const host = { id: 'host-a', email: 'host@example.invalid', name: 'Kai', clubName: 'My crew' }
const unrelatedDraft = JSON.stringify({
  title: 'Old draft',
  communitySlug: 'other',
  templateId: 'run',
})
const normalKey = 'sb_host_draft_v1'
let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', lookup.publish)
  lookup.publish.mockResolvedValue({
    ok: true,
    json: async () => ({ rosterUrl: '/host/events/sample' }),
  })
  lookup.host.mockResolvedValue(host)
  lookup.club.mockResolvedValue(club)
  lookup.options.mockResolvedValue([])
  lookup.status.mockResolvedValue('pending')
  localStorage.setItem(normalKey, unrelatedDraft)
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

async function open(query: Record<string, string>) {
  const page = await HostNewEventPage({ searchParams: Promise.resolve({ setup: '1', ...query }) })
  await act(async () => root.render(page))
}

function field(id: string) {
  return container.querySelector<HTMLInputElement>('#event-' + id)!
}

function backHref() {
  return container.querySelector('a[aria-label="Back to organiser setup"]')?.getAttribute('href')
}

async function press(label: string) {
  const button = [...container.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === label,
  )
  await act(async () => button!.click())
}

describe('first session after organiser setup', () => {
  it('returns signed-out visits to the same setup step before reading private data', async () => {
    lookup.host.mockResolvedValue(null)
    await expect(open({ club: club.slug, vibe: 'run' })).rejects.toThrow(
      '/host/setup?club=sunday-striders&step=session&vibe=run',
    )
    expect(lookup.options).not.toHaveBeenCalled()
    expect(lookup.status).not.toHaveBeenCalled()
  })

  it('starts independently without pulling the previous event, clearing a draft or auto-publishing', async () => {
    await open({ fresh: '1', autopublish: '1' })
    expect(backHref()).toBe('/host/setup?step=session')
    expect(lookup.lastEvent).not.toHaveBeenCalled()
    expect(lookup.club).not.toHaveBeenCalled()
    expect(lookup.status).not.toHaveBeenCalled()
    expect(lookup.publish).not.toHaveBeenCalled()
    expect(container.textContent).toContain('Standalone session')
    expect(field('title').value).toBe('')
    expect(localStorage.getItem(normalKey)).toBe(unrelatedDraft)
  })

  it('keeps pending drafts standalone and separate from approved drafts and other templates', async () => {
    await open({ club: club.slug, vibe: 'run' })
    expect(lookup.status).toHaveBeenCalledWith(host.email, club.slug)
    expect(lookup.club).not.toHaveBeenCalled()
    expect(container.textContent).toContain('Your club claim is under review')
    expect(field('location').value).toBe('')
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
        field('title'),
        'My own run',
      )
      field('title').dispatchEvent(new Event('input', { bubbles: true }))
    })
    await open({ club: club.slug, vibe: 'pilates' })
    expect(field('title').value).toBe('Sunrise mat Pilates')
    await open({ club: club.slug, vibe: 'run' })
    expect(field('title').value).toBe('My own run')
    lookup.options.mockResolvedValue([club])
    await open({ club: club.slug, vibe: 'run' })
    expect(field('title').value).toBe('Easy social run + coffee')
    expect(field('location').value).toBe(club.meetingPoint)
    expect(container.textContent).toContain('Linked to Sunday Striders')
    expect(localStorage.getItem(normalKey)).toBe(unrelatedDraft)
  })

  it('uses approved details, follows affiliation changes and preserves the ordinary draft on publish', async () => {
    lookup.options.mockResolvedValue([club])
    await open({ club: club.slug, vibe: 'run' })
    expect(backHref()).toBe('/host/setup?club=sunday-striders&step=session&vibe=run')
    expect(field('location').value).toBe(club.meetingPoint)
    expect(lookup.status).not.toHaveBeenCalled()
    await act(async () => container.querySelector<HTMLButtonElement>('#session-settings')!.click())
    const affiliation = container.querySelector<HTMLSelectElement>('#event-community')!
    expect(affiliation.value).toBe(club.slug)
    await act(async () => {
      affiliation.value = ''
      affiliation.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(container.textContent).toContain('Standalone session')
    await press('Review session')
    expect(container.textContent).toContain('Standalone session')
    expect(lookup.publish).not.toHaveBeenCalled()
    await press('Publish session')
    expect(lookup.publish).toHaveBeenCalledOnce()
    const body = JSON.parse(lookup.publish.mock.calls[0][1].body)
    expect(body).not.toHaveProperty('communitySlug')
    expect(body.coverImage).toBe(club.coverImage)
    expect(localStorage.getItem(normalKey)).toBe(unrelatedDraft)
    expect(localStorage.length).toBe(1)
  })

  it('asks for a new choice when a manually linked club is no longer approved', async () => {
    lookup.options.mockResolvedValue([club, { slug: 'other-club', name: 'Other Club' }])
    await open({ club: club.slug, vibe: 'run' })
    await act(async () => container.querySelector<HTMLButtonElement>('#session-settings')!.click())
    const affiliation = container.querySelector<HTMLSelectElement>('#event-community')!
    await act(async () => {
      affiliation.value = 'other-club'
      affiliation.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await open({ vibe: 'pilates' })
    lookup.options.mockResolvedValue([club])
    await open({ club: club.slug, vibe: 'run' })
    expect(container.textContent).toContain('no longer available')
    await press('Review session')
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Choose an approved club',
    )
    expect(container.querySelector('[aria-invalid="true"]')?.id).toBe('event-community')
    expect(lookup.publish).not.toHaveBeenCalled()
  })

  it('honours the selected activity when a club hosts something different', async () => {
    lookup.options.mockResolvedValue([club])
    await open({ club: club.slug, vibe: 'pilates' })
    await press('Review session')
    await press('Publish session')
    const body = JSON.parse(lookup.publish.mock.calls[0][1].body)
    expect(body).toMatchObject({
      communitySlug: club.slug,
      locationName: club.meetingPoint,
      category: 'pilates',
      paceOrLevel: 'All levels',
    })
    expect(body.coverImage).not.toBe(club.coverImage)
  })
})
