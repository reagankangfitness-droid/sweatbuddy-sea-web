import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EventRsvpForm } from '../EventRsvpForm'

const push = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }))
vi.mock('@/lib/prisma', () => ({ prisma: {} }))
vi.mock('@/components/events/EventCoverVisual', () => ({ EventCoverVisual: () => null }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }))

const guest = { name: 'Lin Tan', email: 'lin@example.invalid', phone: '+65 9123 4567' }
const session = {
  slug: 'social-run',
  title: 'Social run',
  category: 'running',
  coverImage: '/images/hero/run-club.jpg',
  dateLabel: 'Thu, 17 Dec 2099',
  timeLabel: '7:30 am – 9:00 am SGT',
  priceCents: 0,
  spotsLeft: 8,
  isFull: false,
  waitlistCount: 0,
  isCancelled: false,
  waiverText: 'Session waiver text',
  defaultAttendee: guest,
}
const openGroup = {
  label: 'Easy 5K',
  capacity: 10,
  confirmedCount: 2,
  activeCount: 2,
  waitlistCount: 0,
  isFull: false,
  spotsLeft: 8,
}
const fullGroup = {
  ...openGroup,
  label: 'Tempo 5K',
  confirmedCount: 10,
  activeCount: 10,
  isFull: true,
  spotsLeft: 0,
}
const ticketUrl = '/e/social-run/ticket/TESTONLY'
const request = vi.fn()
const response = (status: number, data: object) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => data,
})
const booked = response(201, { ok: true, status: 'CONFIRMED', ticketUrl })
const waitlisted = response(201, { ok: true, status: 'WAITLISTED', position: 1, ticketUrl })
const justFilled = response(409, { error: 'The last spot was taken.', waitlistAvailable: true })

let root: Root
let container: HTMLDivElement
beforeEach(() => {
  ;(
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  request.mockReset()
  push.mockClear()
  vi.stubGlobal('fetch', request)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

function dialog() {
  const modal = document.querySelector<HTMLElement>('[role="dialog"]')
  expect(modal).not.toBeNull()
  return modal!
}

async function open(overrides: Partial<ComponentProps<typeof EventRsvpForm>> = {}) {
  await act(async () => root.render(<EventRsvpForm {...session} {...overrides} />))
  const label = overrides.isFull ? 'Join waitlist' : 'Join session'
  const trigger = Array.from(container.querySelectorAll('button')).find((b) =>
    b.textContent?.includes(label),
  )
  expect(trigger, label).toBeDefined()
  await act(async () => trigger!.click())
  dialog()
  expect(request).not.toHaveBeenCalled()
}

async function fill(id: string, value: string) {
  const input = dialog().querySelector<HTMLInputElement>('#' + id)!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function clickInput(selector: string) {
  const input = dialog().querySelector<HTMLInputElement>(selector)
  expect(input, selector).not.toBeNull()
  await act(async () => input!.click())
}

async function submit() {
  const form = dialog().querySelector('form')!
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
}

const sent = (index = 0) => JSON.parse(request.mock.calls[index][1].body)
const accept = () => clickInput('#guest-waiver')
const selectGroup = (label: string) =>
  clickInput('input[name="guest-group"][value="' + label + '"]')

describe('signing up from a shared session link', () => {
  it('does not offer registration for a cancelled session', async () => {
    await act(async () => root.render(<EventRsvpForm {...session} isCancelled />))
    expect(container.textContent).not.toMatch(/Join (session|waitlist)/i)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(request).not.toHaveBeenCalled()
  })

  it('requires explicit consent, uses the typed guest name, and opens the confirmed ticket', async () => {
    request.mockResolvedValueOnce(booked)
    await open({ defaultAttendee: undefined })
    await fill('guest-name', guest.name)
    await fill('guest-email', guest.email)
    await fill('guest-phone', guest.phone)
    expect(dialog().querySelector<HTMLInputElement>('#guest-waiver')?.checked).toBe(false)
    await submit()
    expect(request).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
    await accept()
    await submit()
    expect(request).toHaveBeenCalledOnce()
    expect(request.mock.calls[0][0]).toBe('/api/events/social-run/rsvp')
    expect(request.mock.calls[0][1].method).toBe('POST')
    expect(sent()).toMatchObject({
      ...guest,
      waiverAccepted: true,
      waiverSignedName: guest.name,
      joinWaitlist: false,
    })
    expect(sent()).not.toHaveProperty('emergencyContactName')
    expect(push).toHaveBeenCalledWith(ticketUrl)
  })

  it('directs a returning guest to email without displaying or navigating to a private ticket', async () => {
    request.mockResolvedValueOnce(
      response(202, {
        ok: true,
        recoveryRequired: true,
        message: 'Check your email for a private link to your reservation.',
      }),
    )
    await open()
    await accept()
    await submit()
    expect(request).toHaveBeenCalledOnce()
    expect(dialog().textContent).toMatch(/check your (email|inbox)|private link|sent.*link/i)
    expect(dialog().querySelector('a[href*="/ticket/"]')).toBeNull()
    expect(push).not.toHaveBeenCalled()
  })

  it('requires both emergency contact fields when requested by the host', async () => {
    request.mockResolvedValueOnce(booked)
    await open({ requireEmergencyContact: true })
    await accept()
    await submit()
    expect(request).not.toHaveBeenCalled()
    await fill('guest-emergency-name', 'Jo Tan')
    await submit()
    expect(request).not.toHaveBeenCalled()
    await fill('guest-emergency-phone', '+65 9876 5432')
    await submit()
    expect(request).toHaveBeenCalledOnce()
    expect(sent()).toMatchObject({
      emergencyContactName: 'Jo Tan',
      emergencyContactPhone: '+65 9876 5432',
    })
  })

  it('keeps the guest’s entries available after a temporary failure', async () => {
    request
      .mockResolvedValueOnce(response(503, { error: 'Please try again.' }))
      .mockResolvedValueOnce(booked)
    await open()
    await fill('guest-name', 'Kai Lee')
    await accept()
    await submit()
    expect(push).not.toHaveBeenCalled()
    expect(dialog().querySelector('[role="alert"]')?.textContent).toContain('Please try again.')
    expect(dialog().querySelector<HTMLInputElement>('#guest-name')?.value).toBe('Kai Lee')
    await submit()
    expect(sent(1)).toMatchObject({
      name: 'Kai Lee',
      waiverSignedName: 'Kai Lee',
      joinWaitlist: false,
    })
    expect(push).toHaveBeenCalledWith(ticketUrl)
  })

  it('asks for another submit if a spot disappears before booking', async () => {
    request.mockResolvedValueOnce(justFilled).mockResolvedValueOnce(waitlisted)
    await open()
    await accept()
    await submit()
    expect(request).toHaveBeenCalledOnce()
    expect(sent().joinWaitlist).toBe(false)
    expect(push).not.toHaveBeenCalled()
    expect(dialog().querySelector('[type="submit"]')?.textContent).toMatch(/waitlist/i)
    await submit()
    expect(request).toHaveBeenCalledTimes(2)
    expect(sent(1)).toMatchObject({ ...guest, joinWaitlist: true })
    expect(push).toHaveBeenCalledWith(ticketUrl)
  })

  it('uses the overall waitlist even if the selected group has room', async () => {
    request.mockResolvedValueOnce(waitlisted)
    await open({ isFull: true, spotsLeft: 0, groupBuckets: [openGroup] })
    await selectGroup(openGroup.label)
    await accept()
    await submit()
    expect(sent()).toMatchObject({ groupLabel: openGroup.label, joinWaitlist: true })
  })

  it('waitlists the selected full group while the rest of the session is open', async () => {
    request.mockResolvedValueOnce(waitlisted)
    await open({ groupBuckets: [openGroup, fullGroup] })
    await selectGroup(fullGroup.label)
    expect(dialog().querySelector('[type="submit"]')?.textContent).toMatch(/waitlist/i)
    await accept()
    await submit()
    expect(sent()).toMatchObject({ groupLabel: fullGroup.label, joinWaitlist: true })
  })

  it('lets the guest choose another open group after a capacity conflict', async () => {
    request.mockResolvedValueOnce(justFilled).mockResolvedValueOnce(booked)
    const otherGroup = { ...openGroup, label: 'Easy 10K' }
    await open({ groupBuckets: [openGroup, otherGroup] })
    await selectGroup(openGroup.label)
    await accept()
    await submit()
    expect(request).toHaveBeenCalledOnce()
    expect(push).not.toHaveBeenCalled()
    await selectGroup(otherGroup.label)
    await submit()
    expect(sent(1)).toMatchObject({ groupLabel: otherGroup.label, joinWaitlist: false })
    expect(push).toHaveBeenCalledWith(ticketUrl)
  })
})
