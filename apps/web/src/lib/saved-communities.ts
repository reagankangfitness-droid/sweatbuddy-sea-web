'use client'

import { useCallback, useEffect, useState } from 'react'

const STORAGE_KEY = 'sweatbuddies:saved-communities:v2'
const SYNC_EVENT = 'sweatbuddies:saved-updated'

function readSavedSlugs(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return Array.from(new Set(parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)))
  } catch {
    return []
  }
}

function writeSavedSlugs(slugs: string[]) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(slugs))
    window.dispatchEvent(new Event(SYNC_EVENT))
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function useSavedCommunities() {
  const [savedSlugs, setSavedSlugs] = useState<string[]>([])
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    const sync = () => {
      setSavedSlugs(readSavedSlugs())
      setHydrated(true)
    }

    sync()
    window.addEventListener('storage', sync)
    window.addEventListener(SYNC_EVENT, sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener(SYNC_EVENT, sync)
    }
  }, [])

  const isSaved = useCallback(
    (slug: string) => savedSlugs.includes(slug),
    [savedSlugs],
  )

  const toggleSaved = useCallback((slug: string): boolean => {
    const current = readSavedSlugs()
    const exists = current.includes(slug)
    const next = exists ? current.filter((item) => item !== slug) : [slug, ...current]
    writeSavedSlugs(next)
    setSavedSlugs(next)
    return !exists
  }, [])

  const clearSaved = useCallback(() => {
    writeSavedSlugs([])
    setSavedSlugs([])
  }, [])

  return {
    savedSlugs,
    savedCount: savedSlugs.length,
    hydrated,
    isSaved,
    toggleSaved,
    clearSaved,
  }
}
