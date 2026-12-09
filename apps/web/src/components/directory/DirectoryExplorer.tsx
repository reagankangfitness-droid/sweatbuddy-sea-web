'use client'

import { useEffect, useMemo, useState } from 'react'
import { CommunityCover } from '@/components/directory/CommunityCover'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  ArrowUpRight,
  ChevronDown,
  Clock,
  List,
  Map as MapIcon,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { filterCommunities, type DirectoryCommunity } from '@/lib/directory'
import {
  DIRECTORY_CATEGORIES,
  formatJoinPlatform,
  getCategoryLabel,
  SINGAPORE_REGIONS,
  TIME_OF_DAY_OPTIONS,
} from '@/lib/directory-constants'
import { CommunityCard } from './CommunityCard'
import { DirectoryMap } from './DirectoryMap'
import { SiteHeader } from './SiteHeader'
import { SiteFooter } from './SiteFooter'

interface DirectoryExplorerProps {
  communities: DirectoryCommunity[]
  initialQuery?: string
  initialCategory?: string | null
  initialRegion?: string | null
  initialWhen?: string | null
  initialBeginner?: boolean
  initialSolo?: boolean
  initialFree?: boolean
}

export function DirectoryExplorer({
  communities,
  initialQuery = '',
  initialCategory = null,
  initialRegion = null,
  initialWhen = null,
  initialBeginner = false,
  initialSolo = false,
  initialFree = false,
}: DirectoryExplorerProps) {
  const router = useRouter()
  const pathname = usePathname()

  const [query, setQuery] = useState(initialQuery)
  const [category, setCategory] = useState<string | null>(initialCategory)
  const [region, setRegion] = useState<string | null>(initialRegion)
  const [when, setWhen] = useState<string | null>(initialWhen)
  const [beginner, setBeginner] = useState(initialBeginner)
  const [solo, setSolo] = useState(initialSolo)
  const [free, setFree] = useState(initialFree)

  const [desktopShowMap, setDesktopShowMap] = useState(true)
  const [mobileView, setMobileView] = useState<'list' | 'map'>('list')
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null)
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)

  const filtered = useMemo(
    () =>
      filterCommunities(communities, {
        q: query,
        category,
        region,
        when,
        beginner,
        solo,
        free,
      }),
    [communities, query, category, region, when, beginner, solo, free],
  )

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const item of communities) {
      counts[item.category] = (counts[item.category] ?? 0) + 1
    }
    return counts
  }, [communities])

  const selectedCommunity = useMemo(
    () => filtered.find((item) => item.slug === selectedSlug) ?? null,
    [filtered, selectedSlug],
  )

  const activeFilterCount =
    (region ? 1 : 0) + (when ? 1 : 0) + (beginner ? 1 : 0) + (solo ? 1 : 0) + (free ? 1 : 0)

  const hasAnyFilter = Boolean(query.trim() || category || activeFilterCount > 0)

  // Keep URL synchronized for shareable/refresh-safe filters
  useEffect(() => {
    const params = new URLSearchParams()
    if (query.trim()) params.set('q', query.trim())
    if (category) params.set('category', category)
    if (region) params.set('region', region)
    if (when) params.set('when', when)
    if (beginner) params.set('beginner', '1')
    if (solo) params.set('solo', '1')
    if (free) params.set('free', '1')

    const next = params.toString() ? `${pathname}?${params.toString()}` : pathname
    const timer = window.setTimeout(() => {
      router.replace(next, { scroll: false })
    }, 180)
    return () => window.clearTimeout(timer)
  }, [query, category, region, when, beginner, solo, free, pathname, router])

  // Clear selection if filtered out
  useEffect(() => {
    if (selectedSlug && !filtered.some((item) => item.slug === selectedSlug)) {
      setSelectedSlug(null)
    }
  }, [filtered, selectedSlug])

  function resetAllFilters() {
    setQuery('')
    setCategory(null)
    setRegion(null)
    setWhen(null)
    setBeginner(false)
    setSolo(false)
    setFree(false)
    setSelectedSlug(null)
  }

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#0A0A0A]">
      <SiteHeader />

      {/* Search + Category + Filter Bar */}
      <section className="sticky top-16 z-30 border-b border-black/10 bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-[1440px] px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Search input */}
            <div className="relative flex-1 lg:max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737373]" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search clubs, areas, pace, or activities..."
                aria-label="Search Singapore fitness communities"
                className="h-11 w-full rounded-full border border-black/15 bg-[#F6F6F5] pl-10 pr-9 text-sm text-[#0A0A0A] placeholder:text-[#737373] transition-colors focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#737373] hover:bg-black/5 hover:text-[#0A0A0A]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Category horizontal rail */}
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0">
              <button
                type="button"
                onClick={() => setCategory(null)}
                className={`inline-flex h-10 shrink-0 items-center rounded-full px-4 text-xs font-semibold transition-colors sm:h-9 ${
                  category === null
                    ? 'bg-[#0A0A0A] text-white'
                    : 'bg-[#F6F6F5] text-[#525252] hover:bg-[#EAEAE8] hover:text-[#0A0A0A]'
                }`}
              >
                All ({communities.length})
              </button>
              {DIRECTORY_CATEGORIES.map((item) => {
                const active = category === item.slug
                const count = categoryCounts[item.slug] ?? 0
                return (
                  <button
                    key={item.slug}
                    type="button"
                    onClick={() => setCategory(active ? null : item.slug)}
                    className={`inline-flex h-10 shrink-0 items-center rounded-full px-4 text-xs font-semibold transition-colors sm:h-9 ${
                      active
                        ? 'bg-[#0A0A0A] text-white'
                        : 'bg-[#F6F6F5] text-[#525252] hover:bg-[#EAEAE8] hover:text-[#0A0A0A]'
                    }`}
                  >
                    {item.shortLabel}
                    <span className={`ml-1.5 font-mono text-[10px] ${active ? 'text-white/75' : 'text-[#737373]'}`}>
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Secondary Filter Strip */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {/* Mobile collapsible toggle */}
              <button
                type="button"
                onClick={() => setFiltersOpen((prev) => !prev)}
                className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold sm:hidden ${
                  activeFilterCount > 0 || filtersOpen
                    ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                    : 'border-black/15 bg-white text-[#0A0A0A]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Filters
                {activeFilterCount > 0 && (
                  <span className="font-mono text-[10px]">({activeFilterCount})</span>
                )}
              </button>

              <div
                className={`${
                  filtersOpen ? 'flex' : 'hidden sm:flex'
                } w-full flex-wrap items-center gap-2 pt-1 sm:w-auto sm:pt-0`}
              >
                <div className="relative inline-flex items-center">
                  <select
                    aria-label="Filter by Singapore area"
                    value={region ?? ''}
                    onChange={(event) => setRegion(event.target.value || null)}
                    className={`h-9 appearance-none rounded-full border pl-3.5 pr-8 text-xs font-medium outline-none transition-colors ${
                      region
                        ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                        : 'border-black/15 bg-white text-[#0A0A0A] hover:border-black/40'
                    }`}
                  >
                    <option value="">All areas</option>
                    {SINGAPORE_REGIONS.map((item) => (
                      <option key={item.slug} value={item.slug} className="text-[#0A0A0A]">
                        {item.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className={`pointer-events-none absolute right-2.5 h-3.5 w-3.5 ${
                      region ? 'text-white' : 'text-[#525252]'
                    }`}
                  />
                </div>

                <div className="relative inline-flex items-center">
                  <select
                    aria-label="Filter by schedule time"
                    value={when ?? ''}
                    onChange={(event) => setWhen(event.target.value || null)}
                    className={`h-9 appearance-none rounded-full border pl-3.5 pr-8 text-xs font-medium outline-none transition-colors ${
                      when
                        ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                        : 'border-black/15 bg-white text-[#0A0A0A] hover:border-black/40'
                    }`}
                  >
                    <option value="">Anytime</option>
                    {TIME_OF_DAY_OPTIONS.map((item) => (
                      <option key={item.slug} value={item.slug} className="text-[#0A0A0A]">
                        {item.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className={`pointer-events-none absolute right-2.5 h-3.5 w-3.5 ${
                      when ? 'text-white' : 'text-[#525252]'
                    }`}
                  />
                </div>

                <FilterPill active={beginner} onClick={() => setBeginner((prev) => !prev)}>
                  First-timer friendly
                </FilterPill>
                <FilterPill active={solo} onClick={() => setSolo((prev) => !prev)}>
                  Solo-friendly
                </FilterPill>
                <FilterPill active={free} onClick={() => setFree((prev) => !prev)}>
                  Free
                </FilterPill>

                {hasAnyFilter && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="h-9 px-2.5 text-xs font-semibold text-[#525252] underline underline-offset-4 hover:text-[#0A0A0A]"
                  >
                    Clear all
                  </button>
                )}
              </div>
            </div>

            {/* Result count + Desktop Map toggle */}
            <div className="flex items-center gap-3">
              <p className="font-mono text-xs text-[#525252]">
                <span className="font-semibold text-[#0A0A0A]">{filtered.length}</span>{' '}
                {filtered.length === 1 ? 'community' : 'communities'}
              </p>

              <button
                type="button"
                onClick={() => setDesktopShowMap((prev) => !prev)}
                className="hidden h-9 items-center gap-1.5 rounded-full border border-black/15 bg-white px-3.5 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] lg:inline-flex"
              >
                {desktopShowMap ? (
                  <>
                    <List className="h-3.5 w-3.5" />
                    Hide map
                  </>
                ) : (
                  <>
                    <MapIcon className="h-3.5 w-3.5" />
                    Show map
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-12">
        {/* Editorial title strip */}
        <div className="mb-6 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-3xl">
              {category
                ? `Singapore ${getCategoryLabel(category)} Communities`
                : 'Singapore Fitness Communities'}
            </h1>
            <p className="mt-1 text-sm text-[#525252]">
              Independent &amp; outdoor groups only—verified schedules, meeting spots, and direct
              join links.
            </p>
          </div>
        </div>

        {/* Mobile Map View */}
        {mobileView === 'map' && (
          <div className="relative h-[calc(100dvh-248px)] min-h-[360px] overflow-hidden rounded-2xl border border-black/10 lg:hidden">
            <DirectoryMap
              communities={filtered}
              selectedSlug={selectedSlug}
              hoveredSlug={hoveredSlug}
              onSelect={setSelectedSlug}
            />
            {selectedCommunity && (
              <MapPreviewCard
                community={selectedCommunity}
                onClose={() => setSelectedSlug(null)}
              />
            )}
          </div>
        )}

        {/* Cards + Desktop Split Map */}
        <div
          className={`${mobileView === 'map' ? 'hidden lg:grid' : 'grid'} gap-8 ${
            desktopShowMap
              ? 'lg:grid-cols-[minmax(0,1fr)_44%] xl:grid-cols-[minmax(0,1fr)_46%]'
              : 'lg:grid-cols-1'
          }`}
        >
          <div className="min-w-0">
            {filtered.length > 0 ? (
              <div
                className={`grid gap-x-6 gap-y-9 sm:grid-cols-2 ${
                  desktopShowMap ? 'lg:grid-cols-2' : 'lg:grid-cols-3 xl:grid-cols-4'
                }`}
              >
                {filtered.map((community) => (
                  <CommunityCard
                    key={community.slug}
                    community={community}
                    highlighted={selectedSlug === community.slug}
                    onMouseEnter={() => setHoveredSlug(community.slug)}
                    onMouseLeave={() => setHoveredSlug(null)}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-black/10 bg-[#F6F6F5] px-6 py-16 text-center">
                <p className="text-lg font-semibold tracking-tight text-[#0A0A0A]">
                  No communities match these filters
                </p>
                <p className="mx-auto mt-2 max-w-sm text-sm text-[#525252]">
                  Try broadening the area or time of day, or suggest a Singapore club we should add next.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="rounded-full bg-[#0A0A0A] px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-85"
                  >
                    Reset filters
                  </button>
                  <Link
                    href="/submit"
                    className="rounded-full border border-black/15 bg-white px-5 py-2.5 text-sm font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
                  >
                    Suggest a community
                  </Link>
                </div>
              </div>
            )}
          </div>

          {desktopShowMap && (
            <aside className="hidden lg:block">
              <div className="sticky top-[196px] h-[calc(100vh-220px)] min-h-[480px] overflow-hidden rounded-2xl border border-black/10">
                <DirectoryMap
                  communities={filtered}
                  selectedSlug={selectedSlug}
                  hoveredSlug={hoveredSlug}
                  onSelect={setSelectedSlug}
                  onHover={setHoveredSlug}
                />
                {selectedCommunity && (
                  <MapPreviewCard
                    community={selectedCommunity}
                    onClose={() => setSelectedSlug(null)}
                  />
                )}
              </div>
            </aside>
          )}
        </div>
      </main>

      {/* Mobile Floating Map / List Toggle Pill (Airbnb-style) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center lg:hidden">
        <button
          type="button"
          onClick={() => {
            setMobileView((prev) => (prev === 'list' ? 'map' : 'list'))
            setSelectedSlug(null)
          }}
          className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-[#0A0A0A] px-5 py-3 text-sm font-semibold text-white shadow-[0_10px_30px_rgba(10,10,10,0.28)] transition-transform active:scale-95"
        >
          {mobileView === 'list' ? (
            <>
              <MapIcon className="h-4 w-4" />
              Show map
            </>
          ) : (
            <>
              <List className="h-4 w-4" />
              Show list
            </>
          )}
        </button>
      </div>

      <SiteFooter />
    </div>
  )
}

function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-9 rounded-full border px-3.5 text-xs font-medium transition-colors ${
        active
          ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
          : 'border-black/15 bg-white text-[#0A0A0A] hover:border-black/40'
      }`}
    >
      {children}
    </button>
  )
}

function MapPreviewCard({
  community,
  onClose,
}: {
  community: DirectoryCommunity
  onClose: () => void
}) {
  return (
    <div className="absolute inset-x-3 bottom-3 z-30 rounded-2xl border border-black/15 bg-white p-3.5 shadow-[0_16px_40px_rgba(10,10,10,0.2)] sm:inset-x-4 sm:bottom-4">
      <div className="flex gap-3.5">
        <Link
          href={`/communities/${community.slug}`}
          className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-[#F6F6F5]"
        >
          <CommunityCover
            src={community.coverImage}
            name={community.name}
            category={community.category}
            sizes="96px"
            variant="thumb"
          />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Link
              href={`/communities/${community.slug}`}
              className="truncate text-sm font-semibold text-[#0A0A0A] hover:underline"
            >
              {community.name}
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#737373] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="mt-1 flex items-center gap-1 truncate text-xs text-[#525252]">
            <Clock className="h-3 w-3 shrink-0 text-[#737373]" />
            <span className="truncate">{community.usualSchedule}</span>
          </p>
          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[#525252]">
            <MapPin className="h-3 w-3 shrink-0 text-[#737373]" />
            <span className="truncate">{community.meetingPoint || community.usualArea}</span>
          </p>

          <div className="mt-2.5 flex items-center gap-2">
            <Link
              href={`/communities/${community.slug}`}
              className="inline-flex items-center rounded-full bg-[#0A0A0A] px-3 py-1 text-xs font-semibold text-white hover:opacity-85"
            >
              View details
            </Link>
            <a
              href={community.primaryJoinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full border border-black/15 px-3 py-1 text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
            >
              {formatJoinPlatform(community.joinPlatform)}
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
