import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ClubOrganizerPanel } from '../ClubOrganizerPanel'
import { DetailSaveButton, ReportOutdatedTrigger } from '../CommunityDetailActions'

vi.mock('sonner', () => ({ toast: vi.fn() }))

const club = { slug: 'striders', name: 'Sunday Striders' }
const request = vi.fn()
let container: HTMLDivElement
let root: Root

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', request.mockReset())
  window.localStorage.clear()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root.render(
      <>
        <DetailSaveButton {...club} />
        <ReportOutdatedTrigger {...club} />
        <ClubOrganizerPanel {...club} />
      </>,
    ),
  )
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  window.localStorage.clear()
  vi.unstubAllGlobals()
})

function dialog() {
  return document.querySelector<HTMLElement>('[role="dialog"]')
}

async function click(label: string) {
  const button = Array.from(document.querySelectorAll('button')).find(
    (b) => b.textContent === label,
  )
  expect(button, label).toBeDefined()
  await act(async () => button!.click())
  return button!
}

async function fill(label: string, value: string) {
  const field = Array.from(dialog()!.querySelectorAll('label')).find((l) =>
    l.textContent?.startsWith(label),
  )?.control
  expect(field, label).toBeDefined()
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field!), 'value')!.set!.call(field, value)
    field!.dispatchEvent(
      new Event(field instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }),
    )
  })
}

describe('Club page controls', () => {
  it('saves and removes the club without posting a form', async () => {
    const button = await click('Save')
    expect(button.getAttribute('aria-pressed')).toBe('true')
    await click('Saved')
    expect(button.getAttribute('aria-pressed')).toBe('false')
    expect(request).not.toHaveBeenCalled()
  })

  it.each(['Report outdated info', 'Confirm times'])(
    'labels the fields and closes %s on Escape without submitting',
    async (label) => {
      const trigger = await click(label)
      expect(dialog()?.getAttribute('aria-labelledby')).toBeTruthy()
      for (const field of dialog()!.querySelectorAll('input, textarea, select')) {
        expect(field.closest('label')).not.toBeNull()
      }
      await act(async () => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      })
      await act(async () => {
        await new Promise((resolve) => window.setTimeout(resolve, 5))
      })
      expect(dialog()).toBeNull()
      expect(document.activeElement).toBe(trigger)
      expect(request).not.toHaveBeenCalled()
    },
  )

  it('keeps the report fields after a failed submission and allows retry', async () => {
    await click('Report outdated info')
    await fill('What changed?', 'broken_link')
    await fill('Details (optional)', 'The link has moved.')
    request
      .mockResolvedValueOnce(Response.json({ error: 'Try again' }, { status: 500 }))
      .mockResolvedValueOnce(Response.json({ ok: true }))
    await click('Send report')
    expect(dialog()?.querySelector('[role=alert]')?.textContent).toBe('Try again')
    await click('Send report')
    expect(request.mock.calls[1][0]).toBe('/api/directory/report')
    expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({
      communitySlug: club.slug,
      communityName: club.name,
      issueType: 'broken_link',
      details: 'The link has moved.',
    })
    expect(dialog()?.textContent).toContain('Report received')
    await click('Done')
    expect(dialog()).toBeNull()
  })

  it('opens the full claim flow for this club and keeps direct publishing available', () => {
    expect(container.querySelector('a[href="/host/setup?club=striders"]')?.textContent).toContain(
      'Claim or manage club',
    )
    expect(container.querySelector('a[href="/host/new?club=striders"]')?.textContent).toContain(
      'Publish a session',
    )
    expect(request).not.toHaveBeenCalled()
  })

  it.each([true, false])(
    'distinguishes a schedule check from approval when verified is %s',
    async (verified) => {
      request.mockResolvedValueOnce(Response.json({ ok: true, verified }))
      await click('Confirm times')
      await fill('Your @handle or email', '@striders')
      await fill('Note (optional)', 'Meet at the gate.')
      await click('Submit schedule check')
      expect(request.mock.calls[0][0]).toBe('/api/directory/confirm-schedule')
      expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({
        communitySlug: club.slug,
        organizerContact: '@striders',
        note: 'Meet at the gate.',
      })
      expect(dialog()).toBeNull()
      expect(container.querySelector('[role=status]')?.textContent).toContain(
        verified ? 'Schedule marked current today.' : 'Schedule update sent for review.',
      )
    },
  )
})
