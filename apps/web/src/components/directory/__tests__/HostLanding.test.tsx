import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOST_SESSION_TEMPLATES } from '@/lib/host-session-templates'
import { HostLanding } from '../HostLanding'
import { MobileBottomNav } from '../MobileBottomNav'

const { pathname } = vi.hoisted(() => ({ pathname: { value: '/' } }))
vi.mock('next/navigation', () => ({ usePathname: () => pathname.value }))

describe('host homepage', () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    pathname.value = '/'
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  })

  it('offers creation, dashboard access, discovery, and all five editor templates', async () => {
    await act(async () => root.render(<HostLanding />))
    const link = (href: string) => container.querySelector('a[href="' + href + '"]')
    expect(link('/host/new')?.textContent).toContain('Create a session')
    expect(link('/host?next=/host')?.textContent).toContain('My sessions')
    expect(link('/host/setup')?.textContent).toContain('Set up your club')
    expect(link('/map')?.textContent).toContain('Find a session')
    for (const template of HOST_SESSION_TEMPLATES) {
      const item = link('/host/new?vibe=' + template.id)
      expect(item?.textContent).toContain(template.label)
      expect(item?.textContent).toContain(
        template.durationLabel + ' · ' + template.capacity + ' spots',
      )
    }
  })

  it('previews an example that leads to the matching template without booking anything', async () => {
    await act(async () => root.render(<HostLanding />))
    await act(async () => container.querySelector('button')!.click())
    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain('Sample session')
    expect(dialog.textContent).toContain('Easy social run + coffee')
    expect(dialog.querySelector('a')?.getAttribute('href')).toBe('/host/new?vibe=run')
    await act(async () =>
      dialog.querySelector<HTMLButtonElement>('button[aria-label="Close example"]')!.click(),
    )
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('keeps floating navigation clear of the landing and Explore pages but available on the live map', async () => {
    await act(async () => root.render(<MobileBottomNav />))
    expect(container.querySelector('nav')).toBeNull()
    pathname.value = '/map'
    await act(async () => root.render(<MobileBottomNav />))
    expect(container.querySelector('nav')).toBeNull()
    pathname.value = '/map/live'
    await act(async () => root.render(<MobileBottomNav />))
    expect(container.querySelector('nav a[href="/me"]')).not.toBeNull()
  })
})
