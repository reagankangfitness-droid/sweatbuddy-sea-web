import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sessionClubReturn } from '@/lib/club-navigation'
import { ClubDirectoryBack, ClubHeader, useClubSessionHref } from '../ClubDirectoryBack'

afterEach(() => {
  history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

describe('Club directory return links', () => {
  it.each([
    ['/saved', 'Saved', '/saved'],
    ['/saved?view=upcoming', 'Saved', '/saved?view=upcoming'],
    ['/map?view=clubs&q=Run&extra=x', 'Explore', '/map?view=clubs&q=Run'],
    ['/saved?view=upcoming&extra=x', 'All clubs', '/map?view=clubs'],
    ['//other.example/saved', 'All clubs', '/map?view=clubs'],
    ['', 'All clubs', '/map?view=clubs'],
  ])('returns from the club to %s using the expected view', async (back, label, href) => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const search = back ? '?back=' + encodeURIComponent(back) : ''
    history.replaceState(null, '', '/communities/striders' + search)
    const mount = document.createElement('div')
    const root = createRoot(mount)
    try {
      await act(async () => root.render(<ClubDirectoryBack />))
      const link = mount.querySelector('a')
      expect(link?.getAttribute('href')).toBe(href)
      expect(link?.textContent?.trim()).toBe(label)
    } finally {
      await act(async () => root.unmount())
    }
  })
})

function ClubWithSession() {
  const href = useClubSessionHref('striders')
  return (
    <>
      <ClubHeader name="Sunday Striders" slug="striders" />
      <a data-session href={href('coffee-run')}>
        Coffee run
      </a>
    </>
  )
}

describe('club and session navigation', () => {
  it.each([
    ['/saved', '/saved'],
    ['/saved?view=upcoming', '/saved?view=upcoming'],
    ['/map?view=clubs&layout=map&q=Night+run&private=1', '/map?view=clubs&layout=map&q=Night+run'],
    ['https://example.invalid', ''],
    ['', ''],
  ])('preserves the original view through session details for %s', async (origin, expected) => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    history.replaceState(null, '', '/communities/striders?back=' + encodeURIComponent(origin))
    const mount = document.createElement('div')
    const root = createRoot(mount)
    try {
      await act(async () => root.render(<ClubWithSession />))
      expect(mount.querySelector('nav')?.getAttribute('aria-label')).toBe('Club navigation')
      expect(mount.querySelector('nav a')?.getAttribute('href')).toBe(expected || '/map?view=clubs')
      const session = new URL(mount.querySelector<HTMLAnchorElement>('[data-session]')!.href)
      expect(session.pathname).toBe('/e/coffee-run')
      expect(session.searchParams.get('from')).toBe('club')
      const back = session.searchParams.get('back')
      const club =
        '/communities/striders' + (expected ? '?back=' + encodeURIComponent(expected) : '')
      expect(back).toBe(club)
      expect(sessionClubReturn('striders', back)).toBe(club)
      expect(sessionClubReturn(null, back)).toBeNull()
      expect(sessionClubReturn('other-club', back)).toBeNull()
    } finally {
      await act(async () => root.unmount())
    }
  })
  it('does not pass arbitrary query parameters, duplicate paths or other origins through club links', () => {
    const path = '/communities/striders'
    expect(sessionClubReturn('striders', path + '?back=%2F%2Fexample.invalid&ticket=hidden')).toBe(
      path,
    )
    expect(sessionClubReturn('striders', [path, path])).toBeNull()
    expect(sessionClubReturn('striders', path + '-other')).toBeNull()
    expect(sessionClubReturn('striders', 'https://example.invalid' + path)).toBeNull()
  })
})
