import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SessionInvite } from '../SessionInvite'

vi.mock('@/lib/prisma', () => ({ prisma: {} }))

const session = {
  slug: 'run-and-coffee',
  title: 'Morning run + coffee',
  startsAt: '2099-12-16T23:30:00.000Z',
  endsAt: null,
  locationName: 'Marina Barrage',
  priceCents: 0,
  hostName: 'Sunday Striders',
  coverImage: null,
  category: 'running',
  paceOrLevel: null,
  listedOnMap: true,
  isFull: false,
}
const origin = 'https://example.org'
const guestUrl = origin + '/e/run-and-coffee'
const rosterHref = '/host/events/private-id'
const writeText = vi.fn()
let root: Root
let node: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('navigator', { clipboard: { writeText: writeText.mockReset() } })
  node = document.createElement('div')
  document.body.append(node)
  root = createRoot(node)
})
afterEach(async () => {
  await act(async () => root.unmount())
  node.remove()
  vi.unstubAllGlobals()
})

async function render(props: Partial<ComponentProps<typeof SessionInvite>> = {}) {
  await act(async () =>
    root.render(
      <SessionInvite session={session} origin={origin} rosterHref={rosterHref} {...props} />,
    ),
  )
}

function link(label: string) {
  const anchor = [...node.querySelectorAll('a')].find((a) => a.textContent?.trim() === label)
  expect(anchor, label).toBeDefined()
  return new URL(anchor!.href)
}

async function click(label: string) {
  const button = [...node.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)
  expect(button, label).toBeDefined()
  await act(async () => button!.click())
}

async function edit(text: string) {
  await click('Edit')
  const input = node.querySelector<HTMLTextAreaElement>('#invite-text')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  return input
}

describe('SessionInvite', () => {
  it('uses the edited invitation and a single guest link for both chat apps and the clipboard', async () => {
    await render()
    const message = '5K & coffee? +1 welcome ☕️'
    await edit(message + '\n' + guestUrl)
    await click('Done')
    const whatsapp = link('WhatsApp')
    const telegram = link('Telegram')
    expect(whatsapp.origin).toBe('https://wa.me')
    expect(whatsapp.searchParams.get('text')).toBe(message + '\n' + guestUrl)
    expect(telegram.origin + telegram.pathname).toBe('https://t.me/share/url')
    expect(telegram.searchParams.get('url')).toBe(guestUrl)
    expect(telegram.searchParams.get('text')).toBe(message)
    await click('Copy invite with link')
    await click('Copy link')
    expect(writeText.mock.calls).toEqual([[message + '\n' + guestUrl], [guestUrl]])
    expect(link('Manage guest list').pathname).toBe(rosterHref)
  })

  it('discards empty or cancelled edits and can restore the full-session draft', async () => {
    await render({ session: { ...session, isFull: true, listedOnMap: false }, justCreated: false })
    expect(node.textContent).toContain('Link only')
    expect(node.textContent).toContain('Session live')
    const original = link('WhatsApp').href
    expect(link('WhatsApp').searchParams.get('text')).toContain('join the waitlist')
    await edit('Bring a friend!')
    await click('Done')
    const custom = link('WhatsApp').href
    expect(custom).not.toBe(original)
    await edit('   ')
    await click('Done')
    expect(link('WhatsApp').href).toBe(custom)
    const input = await edit('Discard this draft')
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(link('WhatsApp').href).toBe(custom)
    await click('Edit')
    await click('Reset')
    await click('Done')
    expect(link('WhatsApp').href).toBe(original)
  })

  it.each(['WhatsApp', 'Telegram'])('keeps the %s preview local', async (channel) => {
    await render({ preview: true, origin: undefined })
    expect(node.querySelector('a[href^="https://"]')).toBeNull()
    await click(channel)
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog?.textContent).toContain(channel + ' preview')
    expect(dialog?.textContent).toContain(window.location.origin + '/e/run-and-coffee')
    expect(dialog?.textContent).not.toContain('private-id')
    expect(writeText).not.toHaveBeenCalled()
  })

  it.each(['Copy link', 'Copy invite with link'])(
    'provides selectable text if the clipboard rejects %s',
    async (label) => {
      writeText.mockRejectedValueOnce(new Error('Clipboard unavailable'))
      await render()
      await click(label)
      const field = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        '[role="dialog"] [readonly]',
      )
      const expected = label === 'Copy link' ? guestUrl : link('WhatsApp').searchParams.get('text')
      expect(field?.value).toBe(expected)
      expect(writeText).toHaveBeenCalledWith(expected)
    },
  )
})
