import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PassportPage from '@/app/me/passport/page'
import type { PassportMonth } from '@/lib/irl-passport'

const mocks = vi.hoisted(() => ({ account: vi.fn(), passport: vi.fn() }))
vi.mock('@/lib/host-auth', () => ({ getCurrentHost: mocks.account }))
vi.mock('@/lib/irl-passport', () => ({ getIrlPassport: mocks.passport }))
vi.mock('next/navigation', () => ({ useRouter: () => ({}) }))

const account = {
  id: 'owner',
  email: 'owner@example.org',
  name: 'Alex',
  clubName: 'Eastside Miles',
  phone: 'private-phone',
}
function sample(hosted = false): PassportMonth {
  return {
    month: '2026-11',
    minutes: hosted ? 90 : 75,
    clubs: 1,
    people: hosted ? 8 : 0,
    returning: 0,
    checkIns: hosted ? 8 : 1,
    stamps: [
      {
        id: hosted ? 'host-run' : 'guest-run',
        title: hosted ? 'Morning social' : 'After work run',
        category: 'running',
        club: 'Eastside Miles',
        location: 'East Coast Park',
        coverImage: null,
        recapPhotoUrl: null,
        startsAt: '2026-11-17T23:30:00Z',
        endsAt: '2026-11-18T01:00:00Z',
        checkedInAt: hosted ? null : '2026-11-17T23:45:00Z',
        estimatedEnd: false,
        minutes: hosted ? 90 : 75,
        guests: hosted ? 8 : 0,
      },
    ],
  }
}

const render = (values: Record<string, string> = {}) =>
  PassportPage({ searchParams: Promise.resolve(values) })
let root: Root | undefined
beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  mocks.account.mockResolvedValue(account)
  mocks.passport.mockResolvedValue({
    currentMonth: '2026-12',
    attended: [sample()],
    hosted: [sample(true)],
  })
})
afterEach(() => {
  if (root) act(() => root?.unmount())
  root = undefined
  document.body.replaceChildren()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})
async function mount(values: Record<string, string> = {}) {
  const page = await render(values)
  const el = document.createElement('div')
  document.body.appendChild(el)
  root = createRoot(el)
  await act(async () => root!.render(page))
  return el
}
function press(text: string) {
  const button = Array.from(document.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === text,
  )
  expect(button).toBeDefined()
  act(() => button!.click())
}

describe('private passport page', () => {
  it.each([
    ['hosted', 'Organiser email'],
    ['attended', 'Booking email'],
  ])('shows sign in before loading %s data', async (view, label) => {
    mocks.account.mockResolvedValue(null)
    const html = renderToStaticMarkup(await render({ view, stamp: 'host-run' }))
    expect(html).toContain(label)
    expect(html).not.toContain('Morning social')
    expect(mocks.passport).not.toHaveBeenCalled()
  })
  it('reads the verified identity only and ignores an inaccessible stamp and invalid filters', async () => {
    const markup = renderToStaticMarkup(
      await render({
        email: 'other@example.org',
        hostId: 'other',
        view: 'other',
        stamp: 'not-mine',
        month: '2026-22',
      }),
    )
    expect(mocks.passport).toHaveBeenCalledExactlyOnceWith({ id: account.id, email: account.email })
    expect(markup).toContain('That stamp isn’t available')
    expect(markup).toContain('After work run')
    expect(markup).not.toMatch(/private-phone|other@example|Morning social/)
  })
  it('opens a recap stamp in its own Singapore month, closes it and switches role with the correct return link', async () => {
    const el = await mount({ stamp: 'guest-run', month: '2026-12' })
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog?.textContent).toContain('After work run')
    expect(dialog?.textContent).toContain('18 Nov 2026')
    expect(dialog?.textContent).toContain('7:45 am')
    expect(dialog?.textContent).toContain('1h 15m')
    press('Done')
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(location.search).toBe('?month=2026-11')
    press('Hosted')
    expect(el.querySelector('header a')?.getAttribute('href')).toBe('/host?view=past')
    expect(el.textContent).toContain('8 people')
    expect(location.search).toBe('?view=hosted&month=2026-11')
    press('List')
    expect(el.textContent).toContain('Morning social')
    expect(el.textContent).toContain('8 checked in')
    press('Attended')
    expect(el.querySelector('header a')?.getAttribute('href')).toBe('/me?view=history')
    expect(el.textContent).toContain('After work run')
    expect(el.textContent).not.toContain('Morning social')
  })
  it('keeps an explicitly selected empty month and offers the appropriate next step without a share action', async () => {
    const el = await mount({ month: '2026-12', view: 'hosted' })
    expect(el.textContent).toContain('No host stamps for December 2026')
    expect(el.querySelector('main a')?.getAttribute('href')).toBe('/host/new')
    expect(el.textContent).not.toContain('Share')
    const select = el.querySelector('select')!
    act(() => {
      select.value = '2026-11'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(el.textContent).toContain('Host stamps')
    expect(el.textContent).toContain('Share')
  })
})
