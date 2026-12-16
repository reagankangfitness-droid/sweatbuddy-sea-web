'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import {
  ArrowDownUp,
  Bookmark,
  ChevronDown,
  List,
  LocateFixed,
  Map as MapIcon,
  Plus,
  Search,
  Ticket,
  X,
} from 'lucide-react'
import { HeaderAccountMenu } from '@/components/account/HeaderAccountMenu'
import { DIRECTORY_CATEGORIES } from '@/lib/directory-constants'
import {
  changeMode,
  defaultDiscovery,
  discoveryPath,
  findActivities,
  parseDiscovery,
  type DiscoveryData,
  type DiscoveryFilters as Filters,
  type LocationPoint,
} from '@/lib/explore-directory'
import type { LiveMapBounds } from '@/lib/live-map'
import { useClubBookmarks } from './club-bookmarks'
import { DiscoveryCard, resultId, type DiscoveryRow } from './DiscoveryCard'
import { DiscoveryFilters, extraFilters } from './DiscoveryFilters'

const LiveMapCanvas = dynamic(
  () => import('./LiveMapCanvas').then((module) => module.LiveMapCanvas),
  {
    ssr: false,
    loading: () => <div className="grid size-full place-items-center text-sm">Loading map…</div>,
  },
)
const wrapper = 'mx-auto w-full max-w-[1440px] px-[5%] sm:px-[min(4.4vw,64px)]'
const mapAction =
  'inline-flex min-h-11 items-center gap-2 rounded-full border border-black/10 bg-white px-4 text-[13px] font-semibold shadow-md hover:bg-[#F4EB7A]'

function ExploreHeader({ savedCount }: { savedCount: number }) {
  return (
    <header className="relative z-30 shrink-0 bg-[#10110F] pt-[env(safe-area-inset-top)] text-white">
      <div className={`${wrapper} flex h-[60px] items-center justify-between gap-2 sm:h-[72px]`}>
        <Link
          href="/"
          aria-label="SweatBuddies home"
          className="inline-flex min-h-11 items-center text-[clamp(20px,5.65vw,22px)] font-semibold leading-none tracking-[-0.06em] sm:text-[28px]"
        >
          sweat<span className="font-normal italic text-[#F4EB7A]">buddies</span>
        </Link>
        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-0.5 text-sm font-medium min-[360px]:gap-1.5 sm:gap-5"
        >
          <Link
            href="/map/live"
            className="hidden min-h-11 items-center hover:underline sm:inline-flex"
          >
            Live updates
          </Link>
          <Link
            prefetch={false}
            href="/saved"
            aria-label={`Saved clubs, ${savedCount} saved`}
            className="relative inline-flex min-h-11 min-w-10 items-center justify-center gap-2 hover:underline"
          >
            <Bookmark className="size-[19px]" aria-hidden fill={savedCount ? '#F4EB7A' : 'none'} />
            <span className="hidden sm:inline">
              Saved{savedCount ? ' (' + savedCount + ')' : ''}
            </span>
          </Link>
          <Link
            href="/me"
            aria-label="My passes"
            className="inline-flex min-h-11 min-w-10 items-center justify-center gap-2 hover:underline"
          >
            <Ticket className="size-5" aria-hidden />
            <span className="hidden lg:inline">My passes</span>
          </Link>
          <Link
            href="/host/new"
            aria-label="Host a session"
            className="inline-flex size-10 items-center justify-center rounded-full hover:bg-white/15 md:w-auto md:border md:border-white/60 md:px-4"
          >
            <Plus className="size-[21px] md:hidden" aria-hidden />
            <span className="hidden md:inline">Host a session</span>
          </Link>
          <HeaderAccountMenu variant="dark" />
        </nav>
      </div>
    </header>
  )
}

export function ExploreDirectory({
  events,
  clubs,
  serverNowMs,
}: DiscoveryData & { serverNowMs: number }) {
  const data = useMemo(() => ({ events, clubs }), [events, clubs])
  const [now, setNow] = useState(serverNowMs)
  const [filters, setFilters] = useState(defaultDiscovery)
  const [bounds, setBounds] = useState<LiveMapBounds | null>(null)
  const [pending, setPending] = useState<LiveMapBounds | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [point, setPoint] = useState<LocationPoint | null>(null)
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState('')
  const [flyKey, setFlyKey] = useState(0)
  const locationRequest = useRef(0)
  const { savedCount, isSaved, toggleClub } = useClubBookmarks()
  const searchRef = useRef<HTMLInputElement>(null)
  const categoryRef = useRef<HTMLDivElement>(null)
  const sidebar = useRef<HTMLDivElement>(null)
  const isClubs = filters.mode === 'clubs'
  const map = filters.map
  const back = discoveryPath(filters)
  const results = useMemo(
    () => findActivities(data, filters, now, point, bounds),
    [data, filters, now, point, bounds],
  )
  const bySlug = useMemo(() => new Map(clubs.map((c) => [c.slug, c])), [clubs])
  const rows: DiscoveryRow[] = isClubs ? results.clubs : results.events
  const chosen = rows.find((r) => resultId(r) === selected)
  const extras = extraFilters(filters)
  const sort = point ? 'nearest' : filters.soonest ? 'soonest' : 'default'
  const sortName = point ? 'Nearest' : filters.soonest ? 'Soonest' : isClubs ? 'A–Z' : 'Highlights'

  useEffect(() => {
    function restore() {
      setFilters(parseDiscovery(window.location.search))
      setSelected(null)
    }
    restore()
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 60000)
    window.addEventListener('popstate', restore)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('popstate', restore)
    }
  }, [])
  useEffect(() => {
    const strip = categoryRef.current
    const active = strip?.querySelector<HTMLElement>('[aria-pressed="true"][data-activity]')
    if (!strip || !active) return
    if (!filters.category) strip.scrollLeft = 0
    else if (
      active.offsetLeft + active.offsetWidth > strip.scrollLeft + strip.clientWidth ||
      active.offsetLeft < strip.scrollLeft
    )
      strip.scrollLeft = active.offsetLeft - 14
  }, [filters.category, isClubs])
  function resetMapSelection() {
    setPending(null)
    setSelected(null)
    setHovered(null)
    if (sidebar.current) sidebar.current.scrollTop = 0
  }
  function apply(next: Filters) {
    setFilters(next)
    resetMapSelection()
    window.history.replaceState(null, '', discoveryPath(next))
  }
  const update = (patch: Partial<Filters>) => apply({ ...filters, ...patch })
  const clearPosition = () => {
    locationRequest.current += 1
    setPoint(null)
    setError('')
    setLocating(false)
  }
  function clear() {
    clearPosition()
    setBounds(null)
    apply({ ...defaultDiscovery, mode: filters.mode, map })
  }
  function locate() {
    const key = ++locationRequest.current
    setError('')
    const fail = () => {
      if (key !== locationRequest.current) return
      setLocating(false)
      setError('Location unavailable. Search for an area or choose one in Filters.')
    }
    if (!navigator.geolocation) {
      fail()
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (key !== locationRequest.current) return
        const { latitude: lat, longitude: lng } = coords
        setLocating(false)
        if (lat < 1.15 || lat > 1.5 || lng < 103.55 || lng > 104.15) {
          setError('Sessions are in Singapore. Choose a local area in Filters.')
          return
        }
        setPoint({ lat, lng })
        setBounds(null)
        setFlyKey(key)
        resetMapSelection()
      },
      fail,
      { timeout: 9000, maximumAge: 60000 },
    )
  }
  const filterProps = { filters, now, data, bounds, onApply: apply }
  function resultCard(row: DiscoveryRow, compact = false, priority = false) {
    return (
      <DiscoveryCard
        row={row}
        club={'source' in row && row.clubSlug ? bySlug.get(row.clubSlug) : undefined}
        back={back}
        now={now}
        point={point}
        compact={compact}
        priority={priority}
        saved={'slug' in row && isSaved(row.slug)}
        onSave={(slug) => toggleClub(slug, bySlug.get(slug)?.name ?? 'club')}
      />
    )
  }
  function selectPin(id: string | null) {
    setSelected(id)
    if (id) setPending(null)
    if (id && sidebar.current) {
      const target = Array.from(
        sidebar.current.querySelectorAll<HTMLElement>('[data-result]'),
      ).find((item) => item.dataset.result === id)
      target?.scrollIntoView({ block: 'nearest' })
    }
  }
  return (
    <div className={`flex min-h-dvh flex-col bg-[#FAF9F6] text-[#11120F] ${map ? 'h-dvh' : ''}`}>
      <ExploreHeader savedCount={savedCount} />
      <main className="flex min-h-0 flex-1 flex-col">
        <section aria-label="Explore Singapore" className={`${wrapper} shrink-0 pt-5 sm:pt-8`}>
          <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-4 lg:grid-cols-[1fr_minmax(380px,45%)_auto] lg:gap-4">
            <h1 className="whitespace-nowrap text-[clamp(22px,7.1vw,34px)] font-semibold leading-[1.05] tracking-[-0.056em] sm:text-[40px] xl:text-[48px]">
              Explore Singapore
            </h1>
            <button
              type="button"
              aria-label={map ? 'Show list' : 'Show map'}
              onClick={() => update({ map: !map })}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#F4EB7A] px-4 text-sm font-semibold tracking-tight hover:bg-[#EBE063] sm:h-12 sm:px-6 sm:text-[15px] lg:order-last"
            >
              {map ? (
                <List className="size-[17px]" aria-hidden />
              ) : (
                <MapIcon className="size-[17px]" aria-hidden />
              )}
              {map ? 'List' : 'Map'}
            </button>
            <div className="col-span-2 flex min-w-0 items-center gap-2.5 lg:col-span-1">
              <div
                role="search"
                className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-full border border-black/15 bg-white pl-4 pr-1 focus-within:border-black"
              >
                <Search className="size-[19px] shrink-0 text-[#585A54]" aria-hidden />
                <input
                  ref={searchRef}
                  aria-label="Search by activity, club or area"
                  autoComplete="off"
                  maxLength={120}
                  inputMode="search"
                  placeholder="Search activity, club or area"
                  value={filters.q}
                  onChange={(e) => update({ q: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                    if (e.key === 'Escape') update({ q: '' })
                  }}
                  className="h-11 w-full min-w-0 bg-transparent text-[16px] tracking-[-0.015em] outline-none placeholder:text-[14px] placeholder:text-[#6B6C65]"
                />
                {filters.q && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-black/5"
                    onClick={() => {
                      update({ q: '' })
                      searchRef.current?.focus()
                    }}
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                )}
              </div>
              <DiscoveryFilters {...filterProps} />
            </div>
          </div>
          <div
            ref={categoryRef}
            className="relative -mx-[5.56%] mt-3 flex items-center gap-2 overflow-x-auto whitespace-nowrap px-[5.56%] py-0.5 [scrollbar-width:none] sm:mx-0 sm:mt-5 sm:px-0 [&::-webkit-scrollbar]:hidden"
          >
            {!isClubs && (
              <>
                <DiscoveryFilters {...filterProps} datesOnly />
                <span className="mx-1 h-6 w-px shrink-0 bg-black/15" aria-hidden />
              </>
            )}
            {[{ slug: '', shortLabel: 'All activities' }, ...DIRECTORY_CATEGORIES].map((c) => (
              <button
                type="button"
                data-activity=""
                key={c.slug}
                aria-pressed={filters.category === c.slug}
                onClick={() => update({ category: filters.category === c.slug ? '' : c.slug })}
                className="inline-flex min-h-10 shrink-0 items-center rounded-full border border-black/15 px-4 text-[14px] font-medium tracking-[-0.012em] hover:border-black/55 aria-pressed:border-[#151612] aria-pressed:bg-[#151612] aria-pressed:text-white"
              >
                {c.shortLabel}
              </button>
            ))}
          </div>
          {(extras.length > 0 || bounds) && (
            <div className="mt-2 flex items-center gap-2 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&>*]:shrink-0 [&::-webkit-scrollbar]:hidden">
              {extras.map((tag) => (
                <button
                  type="button"
                  className="inline-flex min-h-9 items-center gap-2 rounded-full bg-[#EDECE4] px-3 text-[13px] font-medium"
                  key={tag.label}
                  onClick={() => update(tag.patch)}
                >
                  {tag.label}
                  <X className="size-3.5" aria-hidden />
                </button>
              ))}
              {bounds && (
                <button
                  type="button"
                  className="inline-flex min-h-9 items-center gap-2 rounded-full bg-[#EDECE4] px-3 text-[13px] font-medium"
                  onClick={() => {
                    setBounds(null)
                    resetMapSelection()
                  }}
                >
                  Map area
                  <X className="size-3.5" aria-hidden />
                </button>
              )}
              <button
                type="button"
                onClick={clear}
                className="min-h-9 px-1 text-[13px] underline underline-offset-4"
              >
                Clear all
              </button>
            </div>
          )}
          {error && (
            <p
              role="status"
              className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-[#F4EBD9] px-4 py-1 text-sm"
            >
              {error}
              <button
                aria-label="Dismiss"
                className="grid size-10 shrink-0 place-items-center"
                onClick={() => setError('')}
              >
                <X className="size-4" aria-hidden />
              </button>
            </p>
          )}
          <div
            className={`mt-2 flex items-center justify-between gap-1 sm:mt-4 ${map ? '' : 'border-b border-black/15'}`}
          >
            <div className="flex items-center gap-[clamp(12px,4.6vw,28px)]">
              {(['sessions', 'clubs'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={filters.mode === mode}
                  onClick={() => apply(changeMode(filters, mode))}
                  className="-mb-px flex min-h-[52px] items-center gap-1.5 border-b-[3px] border-transparent text-[clamp(14px,4.2vw,16px)] font-semibold tracking-[-0.03em] text-[#6B6C66] aria-pressed:border-[#12130F] aria-pressed:text-black sm:min-h-14 sm:text-[18px]"
                >
                  {mode === 'clubs' ? 'Clubs' : 'Sessions'}
                  <span className="text-[12px] font-medium tabular-nums text-[#6B6C66] sm:text-[14px]">
                    {mode === 'clubs' ? results.clubs.length : results.events.length}
                  </span>
                </button>
              ))}
            </div>
            <label className="relative flex min-h-11 items-center gap-1.5 text-[13px] font-medium tracking-tight focus-within:underline sm:text-sm">
              <ArrowDownUp className="hidden size-4 sm:block" aria-hidden />
              {locating ? 'Locating…' : sortName}
              <ChevronDown className="size-3.5" aria-hidden />
              <select
                aria-label="Sort results"
                className="absolute inset-0 w-full cursor-pointer opacity-0"
                value={sort}
                onChange={(e) => {
                  if (e.target.value === 'nearest') locate()
                  else {
                    clearPosition()
                    update({ soonest: e.target.value === 'soonest' })
                  }
                }}
              >
                <option value="default">{isClubs ? 'A–Z' : 'Highlights'}</option>
                {!isClubs && <option value="soonest">Soonest</option>}
                <option value="nearest">Nearest</option>
              </select>
            </label>
          </div>
          <span className="sr-only" aria-live="polite">
            {rows.length} {filters.mode} found
          </span>
        </section>
        {rows.length === 0 ? (
          <div className={`${wrapper} py-14 text-center`}>
            <h2 className="text-[26px] font-semibold tracking-[-0.04em]">
              No matching {filters.mode}
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-[15px] text-[#62635A]">
              {bounds
                ? 'Try a wider area or clear the map selection.'
                : 'Try a different activity, club or area.'}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                onClick={clear}
                className="min-h-12 rounded-full bg-[#F4EB7A] px-6 text-sm font-semibold"
              >
                Clear all
              </button>
              {!isClubs && results.clubs.length > 0 && (
                <button
                  onClick={() => apply(changeMode(filters, 'clubs'))}
                  className="min-h-12 rounded-full border border-black/20 px-6 text-sm font-semibold"
                >
                  Browse clubs
                </button>
              )}
            </div>
          </div>
        ) : map ? (
          <div className="relative grid min-h-[328px] flex-1 border-t border-black/10 lg:grid-cols-[minmax(340px,30%)_1fr]">
            <div
              ref={sidebar}
              aria-label="Map results"
              className="hidden overflow-y-auto overscroll-contain border-r border-black/10 lg:block"
            >
              {rows.map((r) => (
                <div
                  key={resultId(r)}
                  className={`border-b border-black/10 px-5 py-4 hover:bg-black/[0.035] ${selected === resultId(r) ? 'bg-[#F4EB7A]/45' : ''}`}
                  onMouseEnter={() => setHovered(resultId(r))}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(resultId(r))}
                  onBlur={() => setHovered(null)}
                >
                  {resultCard(r, true)}
                </div>
              ))}
            </div>
            <div className="relative isolate min-h-0 min-w-0 overflow-hidden">
              <LiveMapCanvas
                discovery
                mode={isClubs ? 'clubs' : 'live'}
                liveEvents={results.events}
                communities={results.clubs}
                selectedId={selected}
                hoveredId={hovered}
                rippledId={null}
                onSelect={selectPin}
                onHover={setHovered}
                onUserViewportChange={setPending}
                userLocation={point}
                flyToUserKey={flyKey}
                flyToTarget={null}
                disableAutoFit={!!bounds}
                isSingleDayView={!!filters.date && filters.date !== 'weekend'}
                nowMs={now}
              />
              <div className="absolute left-3 top-3 z-[3] flex items-center gap-2">
                <button type="button" onClick={locate} disabled={locating} className={mapAction}>
                  <LocateFixed className="size-4" aria-hidden />
                  {locating ? 'Locating…' : 'Near me'}
                </button>
                {pending && (
                  <button
                    type="button"
                    className={mapAction}
                    onClick={() => {
                      setBounds(pending)
                      resetMapSelection()
                    }}
                  >
                    Search this area
                  </button>
                )}
              </div>
              {chosen && (
                <div className="absolute inset-x-3 bottom-[max(40px,env(safe-area-inset-bottom))] z-[4] mx-auto max-w-[410px] rounded-[20px] bg-white p-3 pr-9 shadow-[0_5px_30px_#0003]">
                  <button
                    className="absolute right-0 top-0 grid size-10 place-items-center rounded-full"
                    aria-label="Close preview"
                    onClick={() => setSelected(null)}
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                  {resultCard(chosen, true, true)}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div
            aria-label={isClubs ? 'Clubs' : 'Sessions'}
            className={`${wrapper} grid grid-cols-1 gap-x-6 gap-y-8 pb-16 pt-5 sm:grid-cols-2 sm:gap-y-10 sm:pt-7 lg:grid-cols-3`}
          >
            {rows.map((r, index) => (
              <div className="min-w-0" key={resultId(r)}>
                {resultCard(r, false, index < 3)}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
