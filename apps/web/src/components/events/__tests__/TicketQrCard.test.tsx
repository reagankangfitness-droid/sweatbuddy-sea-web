import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TicketQrCard } from '../TicketQrCard'

const router = vi.hoisted(() => ({ refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))

const now = Date.parse('2026-12-16T03:59:30Z')
const ticket = {
  slug: 'test-run',
  ticketCode: 'SB-TEST',
  status: 'CONFIRMED',
  attendeeName: 'Guest',
  qrValue: 'example',
  priceCents: 0,
  checkedInAt: null,
  expiresAt: null,
  waitlistPosition: null,
  promotedFromWaitlist: false,
  timing: { startsAt: '2026-12-15T23:30:00Z', endsAt: '2026-12-16T04:00:00Z' },
}

describe('a pass left open at the end of a session', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.useFakeTimers()
    vi.setSystemTime(now)
    router.refresh.mockClear()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('retires an active QR and an open release prompt before the server refresh finishes', async () => {
    await act(async () => root.render(<TicketQrCard {...ticket} />))
    expect(container.querySelector('[aria-label="Check-in QR code for Guest"]')).not.toBeNull()
    await act(async () => container.querySelector('button')!.click())
    expect(container.textContent).toContain('Release your spot?')
    await act(async () => vi.advanceTimersByTimeAsync(30_000))
    expect(container.querySelector('[aria-label="Check-in QR code for Guest"]')).toBeNull()
    expect(container.querySelector('button')).toBeNull()
    expect(container.textContent).toContain('Past booking')
    expect(router.refresh).toHaveBeenCalledOnce()
    await act(async () => vi.advanceTimersByTimeAsync(60_000))
    expect(router.refresh).toHaveBeenCalledOnce()
  })

  it('catches up on returning from a suspended tab', async () => {
    await act(async () => root.render(<TicketQrCard {...ticket} status="WAITLISTED" />))
    expect(container.textContent).toContain('Leave waitlist')
    vi.setSystemTime(now + 30_000)
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(container.textContent).toContain('Waitlist closed')
    expect(container.querySelector('button')).toBeNull()
    expect(router.refresh).toHaveBeenCalledOnce()
  })
})
