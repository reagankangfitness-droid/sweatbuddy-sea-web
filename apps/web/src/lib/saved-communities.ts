'use client'

import { useCallback, useSyncExternalStore } from 'react'

const STORAGE_KEY = 'sweatbuddies:saved-communities:v2'
const SYNC_EVENT = 'sweatbuddies:saved-updated'

function parseSaved(raw: string | null): string[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const slugs = parsed.filter((item): item is string => typeof item === 'string' && !!item.trim())
    return [...new Set(slugs.map((slug) => slug.trim()))]
  } catch {
    return []
  }
}

type SavedList = { savedSlugs: string[]; storageAvailable: boolean }
const empty: SavedList = { savedSlugs: [], storageAvailable: true }
let snapshot = empty
let lastRaw: string | null = null

// Keep the same snapshot for every subscriber until the underlying list changes.
// If storage is blocked, the tab can still share edits across client-side navigation.
function readSaved(): SavedList {
  if (!snapshot.storageAvailable) return snapshot
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw !== lastRaw) {
      snapshot = { savedSlugs: parseSaved(raw), storageAvailable: true }
      lastRaw = raw
    }
  } catch {
    snapshot = { ...snapshot, storageAvailable: false }
  }
  return snapshot
}

function writeSaved(savedSlugs: string[]) {
  if (snapshot.storageAvailable) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedSlugs))
    } catch {
      snapshot = { savedSlugs, storageAvailable: false }
    }
  } else {
    snapshot = { savedSlugs, storageAvailable: false }
  }
  window.dispatchEvent(new Event(SYNC_EVENT))
}

function subscribe(sync: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) sync()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(SYNC_EVENT, sync)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(SYNC_EVENT, sync)
  }
}

function toggleSaved(slug: string): boolean {
  const { savedSlugs } = readSaved()
  const exists = savedSlugs.includes(slug)
  writeSaved(exists ? savedSlugs.filter((item) => item !== slug) : [slug, ...savedSlugs])
  return !exists
}

function removeSaved(slug: string) {
  const { savedSlugs } = readSaved()
  const index = savedSlugs.indexOf(slug)
  if (index < 0) return () => {}
  writeSaved(savedSlugs.filter((item) => item !== slug))

  // Undo only this removal. More recent saves stay at the front of the list.
  const older = new Set(savedSlugs.slice(index + 1))
  return () => {
    const { savedSlugs: current } = readSaved()
    if (current.includes(slug)) return
    const next = [...current]
    const before = next.findIndex((item) => older.has(item))
    next.splice(before < 0 ? next.length : before, 0, slug)
    writeSaved(next)
  }
}

function clearSaved() {
  const { savedSlugs } = readSaved()
  writeSaved([])
  return () => {
    const { savedSlugs: current } = readSaved()
    writeSaved([...new Set([...current, ...savedSlugs])])
  }
}

export function useSavedCommunities() {
  const saved = useSyncExternalStore(subscribe, readSaved, () => null)
  const { savedSlugs, storageAvailable } = saved ?? empty
  const isSaved = useCallback((slug: string) => savedSlugs.includes(slug), [savedSlugs])

  return {
    savedSlugs,
    savedCount: savedSlugs.length,
    hydrated: saved !== null,
    storageAvailable,
    isSaved,
    toggleSaved,
    removeSaved,
    clearSaved,
  }
}
