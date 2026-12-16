import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GuestHeader } from '../GuestHeader'

const profile = { title: 'Sunday Striders', handle: 'sunday-striders' }
const profileUrl = window.location.origin + '/h/sunday-striders'
let root: Root
let container: HTMLDivElement
const writeText = vi.fn()
const nativeShare = vi.fn()

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  writeText.mockReset().mockResolvedValue(undefined)
  nativeShare.mockReset().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { share: nativeShare, clipboard: { writeText } })
  window.history.replaceState(null, '', '/h/sunday-striders?ticket=private&checkout=cancelled#list')
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

async function render(props: Partial<ComponentProps<typeof GuestHeader>>) {
  await act(async () => root.render(<GuestHeader backHref="/map" backLabel="Explore" {...props} />))
}

async function share(
  props: Partial<ComponentProps<typeof GuestHeader>> = { shareProfile: profile },
) {
  await render(props)
  const button = container.querySelector('button')!
  expect(button.textContent).toBe('Share')
  await act(async () => button.click())
  return button
}

describe('guest navigation', () => {
  it('shares just the encoded public profile path, including on a page with private parameters', async () => {
    await share({ shareProfile: { ...profile, handle: 'group / one' } })
    expect(nativeShare).toHaveBeenCalledWith({
      title: profile.title,
      url: window.location.origin + '/h/group%20%2F%20one',
    })
    expect(writeText).not.toHaveBeenCalled()
    expect(container.querySelector('nav')?.getAttribute('aria-label')).toBe('Profile navigation')
  })

  it('leaves the clipboard alone if the guest cancels the share sheet', async () => {
    nativeShare.mockRejectedValue(new DOMException('Cancelled', 'AbortError'))
    const button = await share()
    expect(button.textContent).toBe('Share')
    expect(writeText).not.toHaveBeenCalled()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('copies the profile link on browsers without native sharing', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const button = await share()
    expect(writeText).toHaveBeenCalledWith(profileUrl)
    expect(button.textContent).toBe('Copied')
  })

  it('provides a labelled, selectable profile link if sharing and copying fail', async () => {
    nativeShare.mockRejectedValue(new Error('Unavailable'))
    writeText.mockRejectedValue(new Error('Permission denied'))
    await share()
    const modal = document.querySelector('[role="dialog"]')!
    expect(modal.textContent).toContain('Share this profile')
    const input = modal.querySelector<HTMLInputElement>('input[aria-label="Profile link"]')!
    expect(input.value).toBe(profileUrl)
    expect(input.readOnly).toBe(true)
    input.focus()
    expect(input.selectionStart).toBe(0)
    expect(input.selectionEnd).toBe(profileUrl.length)
    await act(async () => modal.querySelector('button')!.click())
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('preserves the original public session share URL', async () => {
    await share({ shareSession: { title: 'Easy run', slug: 'easy-run' } })
    expect(nativeShare).toHaveBeenCalledWith({
      title: 'Easy run',
      url: window.location.origin + '/e/easy-run',
    })
  })

  it('keeps My passes on ticket pages, with no share control', async () => {
    await render({ backHref: '/e/easy-run', backLabel: 'Session' })
    expect(container.querySelector('a[href="/me"]')?.textContent).toBe('My passes')
    expect(container.querySelector('a[href="/e/easy-run"]')?.textContent).toContain('Session')
    expect(container.querySelector('button')).toBeNull()
  })
  it('returns waitlisted guests to their waitlist', async () => {
    await render({ passesHref: '/me?view=waitlist' })
    expect(container.querySelector('a[href="/me?view=waitlist"]')?.textContent).toBe('My passes')
  })
})

describe('club sharing', () => {
  const shareClub = { title: 'Sunday Striders', slug: 'sunday-striders' }
  const publicUrl = window.location.origin + '/communities/sunday-striders'

  it('shares just the club page without the original search or Saved view', async () => {
    window.history.replaceState(
      null,
      '',
      '/communities/sunday-striders?back=%2Fsaved%3Fview%3Dupcoming',
    )
    await share({ shareClub })
    expect(nativeShare).toHaveBeenCalledWith({ title: shareClub.title, url: publicUrl })
    expect(writeText).not.toHaveBeenCalled()
  })

  it('copies the public club URL when sharing is unavailable', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const button = await share({ shareClub })
    expect(writeText).toHaveBeenCalledWith(publicUrl)
    expect(button.textContent).toBe('Copied')
  })

  it('labels the manual copy fallback for a club', async () => {
    nativeShare.mockRejectedValue(new Error('Unavailable'))
    writeText.mockRejectedValue(new Error('Denied'))
    await share({ shareClub })
    const modal = document.querySelector('[role="dialog"]')!
    expect(modal.textContent).toContain('Share this club')
    expect(modal.querySelector<HTMLInputElement>('[aria-label="Club link"]')?.value).toBe(publicUrl)
    await act(async () => modal.querySelector('button')!.click())
  })
})
