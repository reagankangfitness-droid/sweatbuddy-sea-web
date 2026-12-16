import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { useSavedCommunities } from '../saved-communities'

const key = 'sweatbuddies:saved-communities:v2'
type Saved = ReturnType<typeof useSavedCommunities>

describe('saved clubs', () => {
  let root: ReturnType<typeof createRoot>
  let useSaved: typeof useSavedCommunities
  let first: Saved
  let second: Saved

  function Consumers() {
    first = useSaved()
    second = useSaved()
    return null
  }

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.resetModules()
    useSaved = (await import('../saved-communities')).useSavedCommunities
    window.localStorage.clear()
    root = createRoot(document.createElement('div'))
  })
  afterEach(() => {
    act(() => root.unmount())
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    window.localStorage.clear()
  })

  function mount(slugs?: string[]) {
    if (slugs) window.localStorage.setItem(key, JSON.stringify(slugs))
    act(() => root.render(<Consumers />))
  }

  it('keeps existing local bookmarks, ignores invalid entries and syncs consumers', () => {
    window.localStorage.setItem(key, JSON.stringify(['run', null, 'run', '', 4, ' racquet ']))
    mount()
    expect(first.hydrated).toBe(true)
    expect(first.storageAvailable).toBe(true)
    expect(first.savedSlugs).toEqual(['run', 'racquet'])
    act(() => {
      expect(first.toggleSaved('swim')).toBe(true)
    })
    expect(second.savedCount).toBe(3)
    expect(second.isSaved('swim')).toBe(true)
    act(() => {
      expect(second.toggleSaved('run')).toBe(false)
    })
    expect(first.savedSlugs).toEqual(['swim', 'racquet'])
    expect(window.localStorage.getItem(key)).toBe(JSON.stringify(first.savedSlugs))
  })

  it('restores the removed club in place without replacing other edits', () => {
    mount(['run', 'swim', 'bike', 'walk'])
    let undo!: () => void
    act(() => {
      undo = first.removeSaved('swim')
    })
    expect(second.savedSlugs).toEqual(['run', 'bike', 'walk'])
    act(() => {
      second.removeSaved('bike')
      second.toggleSaved('dance')
      undo()
    })
    expect(first.savedSlugs).toEqual(['dance', 'run', 'swim', 'walk'])
    act(() => {
      undo()
    })
    expect(second.savedSlugs).toEqual(first.savedSlugs)
  })

  it('merges a cleared list back into the latest bookmarks, even after a save in another tab', () => {
    mount(['run', 'swim', 'bike'])
    let undo!: () => void
    act(() => {
      undo = first.clearSaved()
    })
    expect(second.savedCount).toBe(0)
    act(() => {
      window.localStorage.setItem(key, JSON.stringify(['swim', 'dance']))
      window.dispatchEvent(new StorageEvent('storage', { key }))
    })
    expect(first.savedSlugs).toEqual(['swim', 'dance'])
    act(() => {
      undo()
    })
    expect(second.savedSlugs).toEqual(['swim', 'dance', 'run', 'bike'])
    act(() => {
      window.localStorage.clear()
      window.dispatchEvent(new StorageEvent('storage', { key: null }))
    })
    expect(first.savedCount).toBe(0)
  })

  it('handles malformed bookmarks without disabling future saves', () => {
    window.localStorage.setItem(key, 'invalid JSON')
    mount()
    expect(first.savedSlugs).toEqual([])
    act(() => {
      first.toggleSaved('run')
    })
    expect(window.localStorage.getItem(key)).toBe('["run"]')
  })

  it('keeps a shared temporary list across remounts when reading is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Blocked')
    })
    mount()
    expect(first.storageAvailable).toBe(false)
    act(() => {
      first.toggleSaved('run')
    })
    expect(second.isSaved('run')).toBe(true)
    act(() => root.render(null))
    mount()
    expect(first.savedSlugs).toEqual(['run'])
    expect(window.localStorage.length).toBe(0)
  })

  it('retains existing clubs and supports undo when writes fail', () => {
    mount(['run'])
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Quota')
    })
    act(() => {
      first.toggleSaved('walk')
    })
    expect(second.storageAvailable).toBe(false)
    expect(second.savedSlugs).toEqual(['walk', 'run'])
    let undo!: () => void
    act(() => {
      undo = second.removeSaved('run')
    })
    expect(first.savedSlugs).toEqual(['walk'])
    act(() => {
      undo()
    })
    expect(first.savedSlugs).toEqual(['walk', 'run'])
    expect(window.localStorage.getItem(key)).toBe('["run"]')
  })
})
