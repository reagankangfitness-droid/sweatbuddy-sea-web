import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MyTicketItem } from '@/lib/my-passes'
import { directionsFor, groupPasses, passState, passTime, type PassView } from '@/lib/pass-state'
import { MyPasses } from '../MyPasses'

const router = vi.hoisted(() => ({ refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))

const now = Date.parse('2026-12-16T16:05:00Z')
const at = (minutes: number) => new Date(now + minutes * 60000).toISOString()
function ticket(id: string, status = 'CONFIRMED', starts = 60, ends = 120): MyTicketItem {
  return {
    id,
    status,
    ticketCode: 'SB-' + id,
    attendeeName: 'Alex Tan',
    amountCents: 0,
    goingSolo: false,
    groupLabel: null,
    waitlistPosition: null,
    checkedInAt: null,
    hasFeedback: false,
    expiresAt: null,
    event: {
      id,
      slug: id,
      title: 'Session ' + id,
      hostName: 'Sunrise Club',
      hostHandle: 'sunrise',
      priceCents: 0,
      category: 'running',
      startsAt: at(starts),
      endsAt: at(ends),
      status: 'PUBLISHED',
      locationName: 'Marina Bay',
      latitude: 1.28,
      longitude: 103.85,
      coverImage: null,
    },
  }
}

describe('pass order, time and eligibility', () => {
  it('uses the real end for a run that began yesterday and a one-hour fallback for missing ends', () => {
    const long = ticket('long', 'CONFIRMED', -260, 10)
    expect(passState(long, now)).toBe('confirmed')
    expect(passTime(long, now).relative).toBe('In progress')
    expect(passTime(long, now).time).toContain('17 Dec')
    expect(passState({ ...long, event: { ...long.event, endsAt: null } }, now)).toBe('ended')
    expect(passState(long, now + 600000)).toBe('ended')
    expect(passTime(ticket('next', 'CONFIRMED', 1440, 1500), now).relative).toBe('Tomorrow')
  })
  it('keeps live passes in time order, prioritises expiring offers and orders history most recent first', () => {
    const t = [
      ticket('later'),
      ticket('now', 'CONFIRMED', -10, 90),
      ticket('last', 'CONFIRMED', -500, -400),
      ticket('recent', 'CONFIRMED', -60, -30),
      { ...ticket('late', 'OFFERED'), expiresAt: at(7) },
      ticket('queue', 'WAITLISTED'),
      { ...ticket('urgent', 'OFFERED'), expiresAt: at(2) },
    ]
    const { upcoming, waitlist, history } = groupPasses(t, now)
    expect(upcoming.map((p) => p.ticket.id)).toEqual(['now', 'later'])
    expect(waitlist.map((p) => p.ticket.id)).toEqual(['urgent', 'late', 'queue'])
    expect(history.map((p) => p.ticket.id)).toEqual(['recent', 'last'])
  })
  it('hides private booking data from map links and uses the exact venue coordinates when available', () => {
    const t = ticket('PRIVATE')
    expect(directionsFor(t)).toMatch(/1.28%2C103.85$/)
    const fallback = directionsFor({ ...t, event: { ...t.event, latitude: null } })
    expect(fallback).toContain('Marina%20Bay%20Singapore')
    expect(fallback).not.toContain('PRIVATE')
  })
  it.each(['PENDING_PAYMENT', 'OFFERED'])('closes %s when there is no active hold', (status) => {
    expect(passState(ticket('none', status), now)).toBe('expired')
    expect(passState({ ...ticket('ended', status), expiresAt: at(0) }, now)).toBe('expired')
    expect(passState({ ...ticket('active', status), expiresAt: at(1) }, now)).toBe(
      status === 'OFFERED' ? 'offered' : 'pending',
    )
  })
})

describe('My passes', () => {
  let root: Root
  let mount: HTMLDivElement
  const render = (tickets: MyTicketItem[], view: PassView = 'upcoming') =>
    act(async () => {
      root.render(
        <MyPasses
          tickets={tickets}
          serverNowMs={now}
          qrOrigin="https://example.invalid"
          initialView={view}
        />,
      )
    })
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.useFakeTimers()
    vi.setSystemTime(now)
    router.refresh.mockClear()
    mount = document.createElement('div')
    document.body.append(mount)
    root = createRoot(mount)
    window.history.replaceState(null, '', '/me')
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    mount.remove()
    window.history.replaceState(null, '', '/')
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  it('presents an individual pass on demand and retires an open QR code when the session ends', async () => {
    await render([{ ...ticket('run', 'CONFIRMED', -100, 0.25), groupLabel: 'Social' }])
    const qr = '[aria-label="Check-in QR code for Alex Tan"]'
    expect(document.querySelector(qr)).toBeNull()
    await act(async () =>
      mount.querySelector<HTMLButtonElement>('button[aria-label^="Show QR"]')!.click(),
    )
    expect(document.querySelector(qr)).not.toBeNull()
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Social')
    await act(async () => vi.advanceTimersByTimeAsync(15000))
    expect(document.querySelector(qr)).toBeNull()
    expect(mount.textContent).toContain('No upcoming passes')
  })
  it('links offers to the claim page and drops the offer at expiry', async () => {
    await render([{ ...ticket('offer', 'OFFERED'), expiresAt: at(0.3) }])
    expect(mount.textContent).toContain('A spot opened up')
    expect(mount.querySelector('a[href="/e/offer/ticket/SB-offer"]')).not.toBeNull()
    await act(async () => vi.advanceTimersByTimeAsync(18000))
    expect(mount.textContent).not.toContain('A spot opened up')
  })
  it('provides a queue position, no entry, and a way to manage the waitlist', async () => {
    await render([{ ...ticket('wait', 'WAITLISTED'), waitlistPosition: 4 }], 'waitlist')
    expect(mount.textContent).toContain('#4')
    expect(mount.textContent).toContain('Manage waitlist')
    expect(mount.querySelector('[aria-label^="Show QR"]')).toBeNull()
    await act(async () => vi.advanceTimersByTimeAsync(60000))
    expect(router.refresh).toHaveBeenCalledOnce()
  })
  it('limits feedback to attendees, including when the host cancels a confirmed booking', async () => {
    const attended = { ...ticket('past', 'CONFIRMED', -180, -90), checkedInAt: at(-180) }
    const cancelled = ticket('cancelled')
    cancelled.event.status = 'CANCELLED'
    await render(
      [
        attended,
        ticket('absent', 'CONFIRMED', -120, -60),
        cancelled,
        ticket('closed', 'WAITLISTED', -90, -30),
      ],
      'history',
    )
    const recaps = [...mount.querySelectorAll('a')].filter(
      (link) => link.textContent === 'View recap',
    )
    expect(recaps.map((link) => link.getAttribute('href'))).toEqual(['/e/past/ticket/SB-past'])
    const links = mount.querySelectorAll('a[href$="#feedback"]')
    expect(links).toHaveLength(1)
    expect(links[0].getAttribute('href')).toBe('/e/past/ticket/SB-past#feedback')
    expect(mount.textContent).toContain('Session cancelled')
    expect(mount.querySelector('[aria-label^="Show QR"]')).toBeNull()
  })
  it('shows payment status instead of entry and keeps waitlist selection in the return URL', async () => {
    await render([{ ...ticket('pending', 'PENDING_PAYMENT'), expiresAt: at(7) }])
    expect(mount.textContent).toContain('Payment pending')
    expect(mount.querySelector('[aria-label^="Show QR"]')).toBeNull()
    await act(async () => mount.querySelectorAll<HTMLButtonElement>('nav button')[1].click())
    expect(location.search).toBe('?view=waitlist')
    expect(mount.querySelector('a[href="/map"]')).not.toBeNull()
  })
})
