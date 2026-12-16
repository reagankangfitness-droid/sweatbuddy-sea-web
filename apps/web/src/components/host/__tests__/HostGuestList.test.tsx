import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RosterRsvpItem } from '../EventRosterClient'
import { HostGuestList } from '../HostGuestList'

vi.mock('@/lib/prisma', () => ({ prisma: {} }))

const guest: RosterRsvpItem = {
  id: 'guest-1',
  name: 'Maya Chen',
  email: 'Maya@example.invalid',
  phone: '+65 0000 0000',
  ticketCode: 'DEMO-001',
  groupLabel: 'Social 5K',
  goingSolo: true,
  emergencyContactName: 'Alex Chen',
  emergencyContactPhone: '+65 0000 0001',
  waiverSignedName: 'Maya Chen',
  status: 'CONFIRMED',
  amountCents: 1200,
  paidAt: '2026-12-01T09:00:00Z',
  checkedInAt: null,
  promotedAt: null,
  cancelledAt: null,
  expiresAt: null,
  createdAt: '2026-12-01T08:30:00Z',
  waiverAcceptedAt: '2026-12-01T08:30:00Z',
  reliability: {
    attendedCount: 4,
    noShowCount: 0,
    tier: 'regular',
    badgeLabel: '4/4 attended · Regular',
  },
}

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

async function render(
  item: Partial<RosterRsvpItem> = {},
  options: Partial<ComponentProps<typeof HostGuestList>> = {},
) {
  const props = {
    guests: [{ ...guest, ...item }],
    waitlistPositions: new Map([[guest.id, 2]]),
    blockedEmails: new Set<string>(),
    busyId: null,
    blockBusyEmail: null,
    priceCents: 1200,
    isCancelled: false,
    onToggleCheckIn: vi.fn(),
    onPromote: vi.fn(),
    onRelease: vi.fn(),
    onToggleBlock: vi.fn(),
    ...options,
  }
  await act(async () => root.render(<HostGuestList {...props} />))
  return props
}

function button(label: string) {
  return Array.from(container.querySelectorAll('button')).find(
    (b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === label,
  )
}

async function click(label: string) {
  const target = button(label)
  expect(target, label).toBeDefined()
  await act(async () => target!.click())
}

describe('host guest rows', () => {
  it('keeps contact and management details collapsed while allowing a direct check-in', async () => {
    const props = await render()
    expect(container.textContent).toContain(guest.ticketCode)
    expect(container.textContent).toContain('Paid S$12')
    expect(container.textContent).not.toContain(guest.email)
    expect(button('Release spot')).toBeUndefined()
    await click('Check in Maya Chen')
    expect(props.onToggleCheckIn).toHaveBeenCalledWith(guest)
    expect(props.onRelease).not.toHaveBeenCalled()
    expect(button('Show details for Maya Chen')?.getAttribute('aria-expanded')).toBe('false')
  })

  it('reveals contact, waiver, history and release controls only for the expanded guest', async () => {
    const props = await render({}, { blockedEmails: new Set(['maya@example.invalid']) })
    await click('Show details for Maya Chen')
    for (const text of [
      guest.email,
      guest.phone,
      guest.emergencyContactName,
      guest.emergencyContactPhone,
      guest.reliability.badgeLabel,
      'Signed by Maya Chen',
    ]) {
      expect(container.textContent).toContain(text)
    }
    await click('Unblock Maya Chen')
    await click('Release spot')
    expect(props.onToggleBlock).toHaveBeenCalledWith(guest)
    expect(props.onRelease).toHaveBeenCalledWith(guest)
    await click('Hide details for Maya Chen')
    expect(container.textContent).not.toContain(guest.email)
  })

  it('keeps undo separate from the quick check-in and never releases a checked-in guest', async () => {
    const props = await render({ checkedInAt: '2026-12-01T09:30:00Z' })
    expect(container.textContent).toContain('Checked in')
    expect(button('Check in Maya Chen')).toBeUndefined()
    expect(button('Undo check-in')).toBeUndefined()
    await click('Show details for Maya Chen')
    expect(button('Release spot')).toBeUndefined()
    await click('Undo check-in')
    expect(props.onToggleCheckIn).toHaveBeenCalledWith(props.guests[0])
  })

  it.each([
    [1200, 'Send offer'],
    [0, 'Promote'],
  ] as const)(
    'uses the session price for a waitlisted guest at %d cents',
    async (priceCents, label) => {
      const props = await render({ status: 'WAITLISTED', paidAt: null }, { priceCents })
      expect(container.textContent).toContain('Waitlist #2')
      expect(button(label)).toBeUndefined()
      await click('Show details for Maya Chen')
      await click(label)
      await click('Remove from waitlist')
      expect(props.onPromote).toHaveBeenCalledWith(props.guests[0])
      expect(props.onRelease).toHaveBeenCalledWith(props.guests[0])
      expect(button('Check in Maya Chen')).toBeUndefined()
    },
  )

  it('disables pending actions and hides check-in and release on a cancelled session', async () => {
    await render({}, { busyId: guest.id, blockBusyEmail: guest.email.toLowerCase() })
    expect(button('Check in Maya Chen')?.disabled).toBe(true)
    await click('Show details for Maya Chen')
    expect(button('Block Maya Chen')?.disabled).toBe(true)
    expect(button('Release spot')?.disabled).toBe(true)
    await render({}, { isCancelled: true })
    expect(button('Check in Maya Chen')).toBeUndefined()
    expect(button('Release spot')).toBeUndefined()
  })
})
