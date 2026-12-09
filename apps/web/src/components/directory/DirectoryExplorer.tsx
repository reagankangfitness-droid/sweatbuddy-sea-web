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
    <div className="flex min-h-screen flex-col text-[#0A0A0A]">
      <SiteHeader />

      {/* 2001 Sport-Tech Filter Console */}
      <section className="sticky top-[90px] z-30 border-b-2 border-[#0A0A0A] bg-[#F6F5F0]/95 backdrop-blur-sm">
        <div className="mx-auto max-w-[1440px] px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Search input */}
            <div className="relative flex-1 lg:max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0A0A0A]" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="SEARCH CLUBS, AREAS, PACE..."
                aria-label="Search Singapore fitness communities"
                className="h-10 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white pl-10 pr-9 font-mono text-xs text-[#0A0A0A] placeholder:text-[#737373] shadow-[2px_2px_0_#0A0A0A] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-[2px] text-[#0A0A0A] hover:bg-[#CCFF00]"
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
                className={`inline-flex h-9 shrink-0 items-center rounded-[2px] border-[1.5px] border-[#0A0A0A] px-3 font-mono text-[11px] font-bold uppercase tracking-wider transition-all ${
                  category === null
                    ? 'bg-[#0038FF] text-white shadow-[2px_2px_0_#0A0A0A]'
                    : 'bg-white text-[#0A0A0A] hover:bg-[#E6ECFF] hover:text-[#0038FF]'
                }`}
              >
                All [{communities.length}]
              </button>
              {DIRECTORY_CATEGORIES.map((item) => {
                const active = category === item.slug
                const count = categoryCounts[item.slug] ?? 0
                return (
                  <button
                    key={item.slug}
                    type="button"
                    onClick={() => setCategory(active ? null : item.slug)}
                    className={`inline-flex h-9 shrink-0 items-center rounded-[2px] border-[1.5px] border-[#0A0A0A] px-3 font-mono text-[11px] font-bold uppercase tracking-wider transition-all ${
                      active
                        ? 'bg-[#0038FF] text-white shadow-[2px_2px_0_#0A0A0A]'
                        : 'bg-white text-[#0A0A0A] hover:bg-[#E6ECFF] hover:text-[#0038FF]'
                    }`}
                  >
                    {item.shortLabel}
                    <span className="ml-1.5 opacity-80">[{count}]</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Secondary Filter Strip */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFiltersOpen((prev) => !prev)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-[2px] border-[1.5px] border-[#0A0A0A] px-3 font-mono text-[11px] font-bold uppercase tracking-wider sm:hidden ${
                  activeFilterCount > 0 || filtersOpen
                    ? 'bg-[#0038FF] text-white shadow-[2px_2px_0_#0A0A0A]'
                    : 'bg-white text-[#0A0A0A]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Filters
                {activeFilterCount > 0 && <span>[{activeFilterCount}]</span>}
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
                    className={`h-8 appearance-none rounded-[2px] border border-[#0A0A0A] pl-3 pr-7 font-mono text-[11px] font-bold uppercase tracking-wider outline-none transition-colors ${
                      region
                        ? 'bg-[#0038FF] text-white shadow-[2px_2px_0_#0A0A0A]'
                        : 'bg-white text-[#0A0A0A] hover:bg-[#E6ECFF] hover:text-[#0038FF]'
                    }`}
                  >
                    <option value="">Area: All</option>
                    {SINGAPORE_REGIONS.map((item) => (
                      <option key={item.slug} value={item.slug} className="text-[#0A0A0A]">
                        {item.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className={`pointer-events-none absolute right-2 h-3.5 w-3.5 ${
                      region ? 'text-white' : 'text-[#0A0A0A]'
                    }`}
                  />
                </div>

                <div className="relative inline-flex items-center">
                  <select
                    aria-label="Filter by schedule time"
                    value={when ?? ''}
                    onChange={(event) => setWhen(event.target.value || null)}
                    className={`h-8 appearance-none rounded-[2px] border border-[#0A0A0A] pl-3 pr-7 font-mono text-[11px] font-bold uppercase tracking-wider outline-none transition-colors ${
                      when
                        ? 'bg-[#0038FF] text-white shadow-[2px_2px_0_#0A0A0A]'
                        : 'bg-white text-[#0A0A0A] hover:bg-[#E6ECFF] hover:text-[#0038FF]'
                    }`}
                  >
                    <option value="">Time: Any</option>
                    {TIME_OF_DAY_OPTIONS.map((item) => (
                      <option key={item.slug} value={item.slug} className="text-[#0A0A0A]">
                        {item.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className={`pointer-events-none absolute right-2 h-3.5 w-3.5 ${
                      when ? 'text-white' : 'text-[#0A0A0A]'
                    }`}
                  />
                </div>

                <FilterPill active={beginner} onClick={() => setBeginner((prev) => !prev)}>
                  First-timer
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
                    className="h-8 px-2 font-mono text-[11px] font-bold uppercase text-[#0038FF] underline underline-offset-4 hover:text-[#0A0A0A]"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Result count + Desktop Map toggle */}
            <div className="flex items-center gap-3">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#525252]">
                INDEX:{' '}
                <span className="bg-[#0A0A0A] px-1.5 py-0.5 text-[#CCFF00]">
                  {String(filtered.length).padStart(2, '0')}
                </span>{' '}
                {filtered.length === 1 ? 'CLUB' : 'CLUBS'}
              </p>

              <button
                type="button"
                onClick={() => setDesktopShowMap((prev) => !prev)}
                className="hidden h-8 items-center gap-1.5 rounded-[2px] border border-[#0A0A0A] bg-white px-3 font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A] transition-colors hover:bg-[#CCFF00] lg:inline-flex"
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
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-14">
        {/* 2001 Zine Masthead Strip */}
        <div className="mb-6 flex flex-col gap-2 border-b-2 border-[#0A0A0A] pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#525252]">
              ISSUE 01 // SINGAPORE GRASSROOTS DIRECTORY
            </p>
            <h1 className="mt-1 text-2xl font-bold uppercase tracking-[-0.03em] text-[#0A0A0A] sm:text-4xl">
              {category
                ? `Singapore ${getCategoryLabel(category)} Index`
                : 'Singapore Fitness Index'}
            </h1>
            <p className="mt-1.5 text-sm text-[#404040]">
              Independent &amp; outdoor crews only—verified schedules, meeting points, and direct
              RSVP / join links.
            </p>
          </div>
          <Link
            href="/this-week"
            className="zine-btn inline-flex h-10 w-fit items-center gap-2 bg-white px-4 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#CCFF00]"
          >
            This week&apos;s board
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Mobile Map View */}
        {mobileView === 'map' && (
          <div className="zine-box relative h-[calc(100dvh-268px)] min-h-[360px] overflow-hidden lg:hidden">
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
                className={`grid gap-6 sm:grid-cols-2 ${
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
              <div className="zine-box px-6 py-16 text-center">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#525252]">
                  [0 RESULTS]
                </p>
                <p className="mt-2 text-lg font-bold tracking-tight text-[#0A0A0A]">
                  No communities match these filters
                </p>
                <p className="mx-auto mt-2 max-w-sm text-sm text-[#525252]">
                  Try broadening the area or time of day, or host your own Singapore session.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="zine-btn bg-[#0A0A0A] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-[#CCFF00]"
                  >
                    Reset filters
                  </button>
                  <Link
                    href="/host"
                    className="zine-btn bg-[#CCFF00] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A]"
                  >
                    + Host a session
                  </Link>
                </div>
              </div>
            )}
          </div>

          {desktopShowMap && (
            <aside className="hidden lg:block">
              <div className="zine-box sticky top-[210px] h-[calc(100vh-234px)] min-h-[480px] overflow-hidden">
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

      {/* Mobile Floating Map / List Toggle */}
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center lg:hidden">
        <button
          type="button"
          onClick={() => {
            setMobileView((prev) => (prev === 'list' ? 'map' : 'list'))
            setSelectedSlug(null)
          }}
          className="zine-btn pointer-events-auto inline-flex items-center gap-2 bg-[#0A0A0A] px-5 py-3 font-mono text-xs font-bold uppercase tracking-wider text-[#CCFF00]"
        >
          {mobileView === 'list' ? (
            <>
              <MapIcon className="h-4 w-4" />
              Open map
            </>
          ) : (
            <>
              <List className="h-4 w-4" />
              Open list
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
      className={`h-8 rounded-[2px] border border-[#0A0A0A] px-3 font-mono text-[11px] font-bold uppercase tracking-wider transition-all ${
        active
          ? 'bg-[#0038FF] text-white shadow-[2px_2px_0_#0A0A0A]'
          : 'bg-white text-[#0A0A0A] hover:bg-[#E6ECFF] hover:text-[#0038FF]'
      }`}
    >
      {active ? `[✓ ${children}]` : children}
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
    <div className="zine-box-lg absolute inset-x-3 bottom-3 z-30 p-3.5 sm:inset-x-4 sm:bottom-4">
      <div className="flex gap-3.5">
        <Link
          href={`/communities/${community.slug}`}
          className="relative h-20 w-24 shrink-0 overflow-hidden rounded-[2px] border border-[#0A0A0A] bg-[#EBEAE4]"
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
              className="truncate text-sm font-bold text-[#0A0A0A] hover:text-[#0038FF] hover:underline"
            >
              {community.name}
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] border border-transparent text-[#0A0A0A] hover:border-[#0A0A0A] hover:bg-[#CCFF00]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="mt-1 flex items-center gap-1 truncate font-mono text-[11px] text-[#404040]">
            <Clock className="h-3 w-3 shrink-0 text-[#0A0A0A]" />
            <span className="truncate">{community.usualSchedule}</span>
          </p>
          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[#525252]">
            <MapPin className="h-3 w-3 shrink-0 text-[#0A0A0A]" />
            <span className="truncate">{community.meetingPoint || community.usualArea}</span>
          </p>

          <div className="mt-2.5 flex items-center gap-2">
            <Link
              href={`/communities/${community.slug}`}
              className="zine-btn inline-flex items-center bg-[#0A0A0A] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#CCFF00]"
            >
              Details
            </Link>
            <a
              href={community.primaryJoinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="zine-btn inline-flex items-center gap-1 bg-white px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#CCFF00]"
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
