import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RecapPhotoEditor } from '../RecapPhotoEditor'

vi.mock('sonner', () => ({ toast: { success: vi.fn() } }))

const request = vi.fn()
const revoke = vi.fn()
const endpoint = '/api/host/events/past/recap-photo'
let node: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', request.mockReset())
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:chosen-photo'
      static revokeObjectURL = revoke.mockReset()
    },
  )
  node = document.createElement('div')
  document.body.append(node)
  root = createRoot(node)
})
afterEach(async () => {
  await act(async () => root.unmount())
  node.remove()
  vi.unstubAllGlobals()
})
const render = async (hasPhoto = false) =>
  act(async () => root.render(<RecapPhotoEditor eventId="past" hasPhoto={hasPhoto} />))
function button(text: string) {
  const el = [...document.querySelectorAll('button')].find((b) => b.textContent === text)
  expect(el, text).toBeDefined()
  return el!
}
async function click(label: string) {
  await act(async () => button(label).click())
}
async function choose(photo: File) {
  const input = document.querySelector<HTMLInputElement>('input[type=file]')!
  Object.defineProperty(input, 'files', { value: [photo], configurable: true })
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}
async function consent() {
  const preview = document.querySelector<HTMLImageElement>('img[alt="Selected group photo"]')!
  await act(async () => {
    preview.dispatchEvent(new Event('load'))
  })
  await act(async () => document.querySelector<HTMLInputElement>('input[type=checkbox]')!.click())
}
const jpeg = new File(['picture'], 'runners.jpg', { type: 'image/jpeg' })
const ok = () => Response.json({ ok: true })

describe('RecapPhotoEditor', () => {
  it('validates the selection, requires consent, and saves the photo after a retry', async () => {
    await render()
    await click('Add group photo')
    await choose(new File(['html'], 'photo.html', { type: 'text/html' }))
    expect(document.querySelector('[role=alert]')?.textContent).toContain('up to 4 MB')
    expect(request).not.toHaveBeenCalled()
    await choose(jpeg)
    expect(button('Save photo').disabled).toBe(true)
    await consent()
    request
      .mockResolvedValueOnce(Response.json({ error: 'Upload paused' }, { status: 503 }))
      .mockResolvedValueOnce(ok())
    await click('Save photo')
    expect(document.querySelector('[role=alert]')?.textContent).toBe('Upload paused')
    expect(button('Save photo').disabled).toBe(false)
    await click('Save photo')
    expect(request).toHaveBeenCalledTimes(2)
    expect(request).toHaveBeenLastCalledWith(endpoint, {
      method: 'POST',
      body: expect.any(FormData),
    })
    expect(request.mock.calls[1][1].body.get('photo').name).toBe(jpeg.name)
    expect(revoke).toHaveBeenCalledWith('blob:chosen-photo')
    expect(document.querySelector('[role=dialog]')).toBeNull()
    expect(node.querySelector('img')?.getAttribute('src')).toBe(endpoint + '?v=1')
    expect(button('Manage photo')).toBeDefined()
  })
  it('discards an uncommitted replacement and resets consent on a new selection', async () => {
    await render(true)
    await click('Manage photo')
    await click('Replace photo')
    await choose(jpeg)
    await consent()
    expect(button('Save photo').disabled).toBe(false)
    await choose(new File(['picture2'], 'friends.jpg', { type: 'image/jpeg' }))
    expect(document.querySelector<HTMLInputElement>('input[type=checkbox]')!.checked).toBe(false)
    await choose(new File(['html'], 'image.html', { type: 'text/html' }))
    expect(document.querySelector('img[alt="Selected group photo"]')).toBeNull()
    expect(button('Replace photo')).toBeDefined()
    await act(async () =>
      document.querySelector<HTMLButtonElement>('button[aria-label=Close]')!.click(),
    )
    expect(request).not.toHaveBeenCalled()
    expect(node.querySelector('img')?.getAttribute('src')).toBe(endpoint)
  })
  it('retains the existing photo until the host confirms removal', async () => {
    await render(true)
    await click('Manage photo')
    await click('Remove photo')
    expect(document.activeElement).toBe(button('Keep photo'))
    await click('Keep photo')
    await click('Remove photo')
    expect(request).not.toHaveBeenCalled()
    request.mockResolvedValueOnce(ok())
    await click('Remove from recaps')
    expect(request).toHaveBeenCalledExactlyOnceWith(endpoint, { method: 'DELETE' })
    expect(node.querySelector('img')).toBeNull()
    expect(button('Add group photo')).toBeDefined()
  })
})
