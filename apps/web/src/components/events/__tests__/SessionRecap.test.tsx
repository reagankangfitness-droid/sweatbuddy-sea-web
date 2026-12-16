import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SessionRecap } from '../SessionRecap'

vi.mock('@/lib/prisma', () => ({ prisma: {} }))

type Props = ComponentProps<typeof SessionRecap>
const feedback: Props['feedback'] = {
  slug: 'river-run',
  hostedEventId: 'event-1',
  hostId: 'host-1',
  eventTitle: 'River run',
  hostName: 'Sunday Striders',
  ticketCode: 'SB-ATTENDED',
  attendeeEmail: 'guest@example.org',
  initialFeedback: null,
}
const session = {
  attendanceLabel: 'You attended',
  category: 'running',
  coverImage: '/images/hero/run-club.jpg',
  dateLabel: 'Sun, 13 Dec 2026',
  timeLabel: '8:00 am SGT',
  locationName: 'Marina Barrage',
}
const next: NonNullable<Props['next']> = {
  slug: 'coffee-run',
  title: 'Coffee run',
  category: 'running',
  locationName: 'East Coast Park',
  coverImage: null,
  startsAt: '2026-12-20T00:00:00.000Z',
  endsAt: null,
  priceCents: 0,
  isFull: false,
  passHref: null,
  passStatus: null,
}
const photo = '/api/events/river-run/recap-photo'
const fetchMock = vi.fn()
let node: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', fetchMock.mockReset())
  node = document.createElement('div')
  document.body.append(node)
  root = createRoot(node)
})

afterEach(async () => {
  await act(async () => root.unmount())
  node.remove()
  vi.unstubAllGlobals()
})

async function render(props: Partial<Props> = {}) {
  await act(async () =>
    root.render(
      <SessionRecap session={session} feedback={feedback} next={next} hasPhoto {...props}>
        Receipt information
      </SessionRecap>,
    ),
  )
}

function dialog() {
  const el = document.querySelector<HTMLElement>('[role="dialog"]')
  expect(el).not.toBeNull()
  return el!
}

function button(label: string, area: HTMLElement = node) {
  const el = [...area.querySelectorAll('button')].find(
    (b) => (b.getAttribute('aria-label') || b.textContent?.trim()) === label,
  )
  expect(el, label).toBeDefined()
  return el!
}

async function click(label: string, area: HTMLElement = node) {
  await act(async () => button(label, area).click())
}

function link(label: string, area: HTMLElement = node) {
  return [...area.querySelectorAll('a')]
    .find((a) => a.textContent?.trim() === label)
    ?.getAttribute('href')
}

function note() {
  const label = [...dialog().querySelectorAll('label')].find((l) =>
    l.textContent?.includes('Private note'),
  )
  expect(label?.control).toBeInstanceOf(HTMLTextAreaElement)
  return label!.control as HTMLTextAreaElement
}

async function enterNote(text: string) {
  const el = note()
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, text)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('Session recap', () => {
  it('opens the group photo and keeps its download independent of the ticket link', async () => {
    await render()
    expect(node.textContent).toContain(session.attendanceLabel)
    const image = button('View group photo').querySelector('img')!
    expect(image.alt).toBe('Group photo from River run')
    expect(image.getAttribute('src')).toBe(photo)
    expect(link('Save photo')).toBe(photo + '?download=1')
    await click('View group photo')
    expect(dialog().querySelector('img')?.getAttribute('src')).toBe(photo)
    expect(link('Save photo', dialog())).toBe(photo + '?download=1')
    await click('Close photo', dialog())
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('shows a clearly labelled session cover when the group photo is missing or no longer available', async () => {
    await render({ hasPhoto: false })
    expect(node.textContent).toContain('No group photo yet')
    expect(node.querySelector('img')?.getAttribute('src')).toBe(session.coverImage)
    expect(link('Save photo')).toBeUndefined()
    await render()
    const image = button('View group photo').querySelector('img')!
    await act(async () => {
      image.dispatchEvent(new Event('error'))
    })
    expect(node.textContent).toContain('Showing the session cover')
    expect(node.querySelector('img')?.getAttribute('src')).toBe(session.coverImage)
    expect(link('Save photo')).toBeUndefined()
  })

  it('offers the correct session, waitlist or exploration link without booking anything', async () => {
    await render()
    expect(link('View next session')).toBe('/e/coffee-run')
    await render({ next: { ...next, isFull: true } })
    expect(link('View waitlist')).toBe('/e/coffee-run')
    await render({ next: null })
    expect(link('Explore sessions')).toBe('/')
    expect(node.textContent).not.toContain('Coffee run')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['CONFIRMED', 'View my pass'],
    ['WAITLISTED', 'View waitlist spot'],
    ['OFFERED', 'Review offer'],
    ['PENDING_PAYMENT', 'Check payment'],
  ] as const)(
    'preserves access to a %s booking even after negative feedback',
    async (passStatus, label) => {
      const passHref = '/e/coffee-run/ticket/SB-NEXT'
      await render({
        next: { ...next, passStatus, passHref, isFull: true },
        feedback: {
          ...feedback,
          initialFeedback: { wouldJoinAgain: false, vibeTags: [], privateNote: null },
        },
      })
      expect(link(label)).toBe(passHref)
      expect(link('View next session')).toBeUndefined()
      expect(link('View waitlist')).toBeUndefined()
    },
  )

  it('saves positive feedback, keeps the private note off the recap, and updates recommendations after an edit', async () => {
    await render()
    await click('Yes, I would')
    expect(button('Yes, I would', dialog()).getAttribute('aria-pressed')).toBe('true')
    await click('Great pacing', dialog())
    await enterNote('  Meet at the blue gate.  ')
    expect(fetchMock).not.toHaveBeenCalled()
    const response = {
      wouldJoinAgain: true,
      vibeTags: ['great-pacing'],
      privateNote: 'Meet at the blue gate.',
    }
    fetchMock.mockResolvedValueOnce(Response.json({ ok: true, feedback: response }))
    await click('Save feedback', dialog())
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/events/river-run/feedback')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ ticketCode: feedback.ticketCode, ...response })
    expect(node.textContent).toContain('Feedback saved')
    expect(node.textContent).toContain('Great pacing')
    expect(node.textContent).not.toContain(response.privateNote)
    expect(link('View next session')).toBe('/e/coffee-run')

    await click('Edit')
    expect(note().value).toBe(response.privateNote)
    expect(button('Great pacing', dialog()).getAttribute('aria-pressed')).toBe('true')
    await click('Not for me', dialog())
    await click('Great pacing', dialog())
    await enterNote('')
    fetchMock.mockResolvedValueOnce(Response.json({ ok: true }))
    await click('Save changes', dialog())
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      ticketCode: feedback.ticketCode,
      wouldJoinAgain: false,
      vibeTags: [],
      privateNote: '',
    })
    expect(node.textContent).toContain('Try something different')
    expect(link('Explore sessions')).toBe('/')
    expect(link('View next session')).toBeUndefined()
  })

  it('keeps an unsaved rating, tags and note available for retry and changes the suggestion only after success', async () => {
    await render()
    await click('Not for me')
    await click('Solo-friendly', dialog())
    await enterNote('I prefer shorter routes')
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    await click('Save feedback', dialog())
    expect(dialog().querySelector('[role="alert"]')?.textContent).toContain('try again')
    expect(button('Not for me', dialog()).getAttribute('aria-pressed')).toBe('true')
    expect(button('Solo-friendly', dialog()).getAttribute('aria-pressed')).toBe('true')
    expect(note().value).toBe('I prefer shorter routes')
    expect(link('View next session')).toBe('/e/coffee-run')
    fetchMock.mockResolvedValueOnce(Response.json({ ok: true }))
    await click('Save feedback', dialog())
    expect(fetchMock.mock.calls[1]).toEqual(fetchMock.mock.calls[0])
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(link('Explore sessions')).toBe('/')
  })

  it('keeps private notes out of local preview requests', async () => {
    await render({ feedback: { ...feedback, preview: true } })
    await click('Yes, I would')
    await enterNote('Do not send this note')
    fetchMock.mockResolvedValueOnce(Response.json({ ok: true }))
    await click('Save feedback', dialog())
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).privateNote).toBe('')
    await click('Edit')
    expect(note().value).toBe('')
  })

  it('asks for sign-in again after an expired session and never claims a successful save', async () => {
    await render()
    await click('Yes, I would')
    fetchMock.mockResolvedValueOnce(Response.json({ requiresSignIn: true }, { status: 401 }))
    await click('Save feedback', dialog())
    expect(dialog().querySelector('[role="alert"]')?.textContent).toContain(
      'Sign in with your ticket email',
    )
    expect(dialog().querySelector('input[type="email"]')).not.toBeNull()
    expect(node.textContent).not.toContain('Feedback saved')
  })
})
