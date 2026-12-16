'use client'

import { Fragment, useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import maplibregl, {
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
} from 'maplibre-gl'
import { ChevronRight, Loader2, MapPin, RefreshCw, X } from 'lucide-react'
import type { DirectoryCommunity } from '@/lib/directory'
import { SINGAPORE_CENTER } from '@/lib/directory-constants'
import {
  getActivityShortLabel,
  getEventTimeInfo,
  getSportVisualMeta,
  type LiveMapBounds,
  type LiveMapEvent,
  type SportGlyphKind,
} from '@/lib/live-map'
import { isPosterCover } from '@/lib/poster-studio'

const STYLE_URL =
  process.env.NEXT_PUBLIC_OPENFREEMAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/positron'

const SINGAPORE_BOUNDS: [[number, number], [number, number]] = [
  [103.58, 1.18],
  [104.12, 1.48],
]

export interface UserCoordinates {
  lat: number
  lng: number
}

export interface MapCameraTarget {
  lat: number
  lng: number
  zoom: number
  key: number
}

interface LiveMapCanvasProps {
  mode: 'live' | 'clubs'
  liveEvents: LiveMapEvent[]
  communities: DirectoryCommunity[]
  selectedId: string | null
  hoveredId: string | null
  rippledId: string | null
  onSelect: (id: string | null) => void
  onHover?: (id: string | null) => void
  onUserViewportChange?: (bounds: LiveMapBounds) => void
  userLocation: UserCoordinates | null
  flyToUserKey: number
  flyToTarget: MapCameraTarget | null
  discovery?: boolean
  disableAutoFit?: boolean
  isSingleDayView?: boolean
  nowMs: number
  className?: string
}

const SVG_NS = 'http://www.w3.org/2000/svg'

/** Crisp 12px monochrome vector glyph per sport category (XSS-safe DOM creation). */
function createSportSvg(glyph: SportGlyphKind): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', '12')
  svg.setAttribute('height', '12')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '2.3')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')

  const addPath = (d: string) => {
    const p = document.createElementNS(SVG_NS, 'path')
    p.setAttribute('d', d)
    svg.appendChild(p)
  }
  const addCircle = (cx: string, cy: string, r: string) => {
    const c = document.createElementNS(SVG_NS, 'circle')
    c.setAttribute('cx', cx)
    c.setAttribute('cy', cy)
    c.setAttribute('r', r)
    svg.appendChild(c)
  }

  if (glyph === 'running') {
    addCircle('16', '5', '2')
    addPath('M12 9l3.5 1.5L18 13')
    addPath('M9.5 11.5L13 9l-1.5 5.5 4 2.5L14 21')
    addPath('M6 17.5l4-2')
  } else if (glyph === 'racquet') {
    addCircle('13.5', '9.5', '5.5')
    addPath('M9.5 13.5L5 18')
    addPath('M4 19l2-2')
    addCircle('19', '18', '1.8')
  } else if (glyph === 'pilates') {
    addCircle('12', '5.5', '2')
    addPath('M5 13c2.5-2 5-3 7-3s4.5 1 7 3')
    addPath('M12 10v5')
    addPath('M7.5 19l4.5-4 4.5 4')
  } else {
    addPath('M13 2L4.5 13.5H12L11 22L19.5 10.5H12L13 2Z')
  }

  return svg
}

function attachCoverPhoto(
  button: HTMLButtonElement,
  media: HTMLSpanElement,
  coverImage: string,
  alt: string,
) {
  if (isPosterCover(coverImage)) {
    button.classList.remove('sb-live-pin--has-photo')
    return
  }
  if (media.querySelector('img')) {
    button.classList.add('sb-live-pin--has-photo')
    return
  }
  const img = document.createElement('img')
  img.src = coverImage
  img.alt = alt
  img.className = 'sb-live-pin__photo'
  img.loading = 'lazy'
  img.decoding = 'async'
  img.addEventListener('error', () => {
    button.classList.remove('sb-live-pin--has-photo')
    img.remove()
  })
  media.insertBefore(img, media.firstChild)
  button.classList.add('sb-live-pin--has-photo')
}

function applyDaylightEditorialStyle(map: MapLibreMap) {
  const layers = map.getStyle().layers ?? []
  for (const layer of layers) {
    const id = layer.id
    const lower = id.toLowerCase()
    try {
      if (layer.type === 'background') {
        map.setPaintProperty(id, 'background-color', '#F7F7F5')
        continue
      }

      if (layer.type === 'fill') {
        if (lower.includes('water')) {
          map.setPaintProperty(id, 'fill-color', '#CBE6F7')
        } else if (
          lower.includes('park') ||
          lower.includes('wood') ||
          lower.includes('forest') ||
          lower.includes('grass') ||
          lower.includes('landcover')
        ) {
          map.setPaintProperty(id, 'fill-color', '#DCECD5')
          map.setPaintProperty(id, 'fill-opacity', 0.9)
        } else if (lower.includes('building')) {
          map.setPaintProperty(id, 'fill-color', '#EEEEEB')
          map.setPaintProperty(id, 'fill-opacity', 0.9)
        } else if (lower.includes('residential') || lower.includes('landuse')) {
          map.setPaintProperty(id, 'fill-color', '#F3F3F0')
        }
        continue
      }

      if (layer.type === 'line') {
        if (lower.includes('water')) {
          map.setPaintProperty(id, 'line-color', '#B8DDF3')
        } else if (lower.includes('boundary') || lower.includes('border')) {
          map.setPaintProperty(id, 'line-color', '#D4D7DC')
          map.setPaintProperty(id, 'line-opacity', 0.65)
        } else if (lower.includes('casing')) {
          map.setPaintProperty(id, 'line-color', '#E2E2DD')
        } else if (lower.includes('motorway') || lower.includes('trunk')) {
          map.setPaintProperty(id, 'line-color', '#FFFFFF')
        } else if (
          lower.includes('highway') ||
          lower.includes('road') ||
          lower.includes('street') ||
          lower.includes('bridge') ||
          lower.includes('tunnel')
        ) {
          map.setPaintProperty(id, 'line-color', '#FFFFFF')
        } else if (lower.includes('rail') || lower.includes('transit')) {
          map.setPaintProperty(id, 'line-color', '#D1D5DB')
          map.setPaintProperty(id, 'line-opacity', 0.6)
        }
        continue
      }

      if (layer.type === 'symbol') {
        if (
          lower.includes('shield') ||
          lower.includes('motorway_ref') ||
          lower.includes('road_ref')
        ) {
          map.setLayoutProperty(id, 'visibility', 'none')
          continue
        }

        if (lower.includes('water')) {
          map.setPaintProperty(id, 'text-color', '#5B87A8')
          map.setPaintProperty(id, 'text-halo-color', '#CBE6F7')
          map.setPaintProperty(id, 'text-halo-width', 1.2)
          continue
        }

        const isPoi = /poi|transit|station|airport|hospital|school|shop|amenity/.test(lower)
        map.setPaintProperty(id, 'text-color', isPoi ? '#6B7280' : '#374151')
        map.setPaintProperty(id, 'text-halo-color', 'rgba(255, 255, 255, 0.92)')
        map.setPaintProperty(id, 'text-halo-width', 1.5)
        if (isPoi) {
          map.setPaintProperty(id, 'text-opacity', [
            'interpolate',
            ['linear'],
            ['zoom'],
            11,
            0.25,
            13,
            0.7,
            15,
            0.9,
          ])
        }
      }
    } catch {
      // Ignore paint/layout properties unsupported on specific vector layers
    }
  }
}

// The discovery map sits beside the feed. Keep its camera clear of the
// overlaid search button and, once selected, the preview at the bottom.
function getCameraPadding(map: MapLibreMap, discovery: boolean, selected = false) {
  if (discovery) {
    const { clientWidth: w, clientHeight: h } = map.getContainer()
    return {
      top: Math.min(60, Math.floor(h * 0.23)),
      right: Math.min(64, Math.floor(w * 0.19)),
      bottom: Math.min(selected ? 184 : 54, Math.floor(h * 0.52)),
      left: Math.min(40, Math.floor(w * 0.16)),
    }
  }
  if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
    return { top: 112, right: 64, bottom: 96, left: 430 }
  }
  return { top: 94, right: 44, bottom: 48, left: 44 }
}

// MapLibre retains easeTo/flyTo padding, which would apply the preview inset
// a second time when a later filter change calls fitBounds.
function getCameraFocus(map: MapLibreMap, discovery: boolean, selected = false) {
  const padding = getCameraPadding(map, discovery, selected)
  if (!discovery) return { padding }
  const { left, right, top, bottom } = padding
  const offset: [number, number] = [(left - right) / 2, (top - bottom) / 2]
  return { offset }
}

type MapListing = {
  id: string
  title: string
  place: string
  details: string
  photo: string | null
  latitude: number
  longitude: number
}

type PinGroup = { x: number; y: number; items: MapListing[] }

function groupPins(map: MapLibreMap, listings: MapListing[]) {
  const groups: PinGroup[] = []
  const { clientWidth, clientHeight } = map.getContainer()
  for (const listing of listings) {
    const { x, y } = map.project([listing.longitude, listing.latitude])
    if (x < 0 || x > clientWidth || y < 0 || y > clientHeight) continue
    // Keep the pin on a real venue, not on a fictitious midpoint. Recompute
    // after zooming so venues split apart as soon as their targets fit.
    const match = groups.find((point) => Math.hypot(point.x - x, point.y - y) < 53)
    if (match) match.items.push(listing)
    else groups.push({ x, y, items: [listing] })
  }
  return groups
}

function PinPhoto({ item }: { item: MapListing }) {
  return (
    <span className="relative grid size-full place-items-center overflow-hidden rounded-[inherit] bg-[#354738] text-white">
      <MapPin aria-hidden className="size-[18px]" />
      {item.photo && !isPosterCover(item.photo) && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          key={item.photo}
          src={item.photo}
          alt=""
          decoding="async"
          onError={(event) => {
            event.currentTarget.hidden = true
          }}
          className="absolute inset-0 size-full object-cover"
        />
      )}
    </span>
  )
}

function LocationChoice({
  items,
  mode,
  trigger,
  onSelect,
}: {
  items: MapListing[]
  mode: LiveMapCanvasProps['mode']
  trigger: ReactElement
  onSelect: LiveMapCanvasProps['onSelect']
}) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[75] bg-black/55" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-[76] mx-auto flex max-h-[82dvh] w-full max-w-lg flex-col rounded-t-[26px] bg-[#FAF9F6] px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 text-[#10110F] shadow-xl sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-[26px] sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="text-[21px] font-semibold leading-tight tracking-[-0.04em]">
              {items.length} {mode === 'live' ? 'sessions' : 'clubs'} here
            </Dialog.Title>
            <Dialog.Close
              aria-label="Close map results"
              className="-mr-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-black/5"
            >
              <X aria-hidden className="size-5" />
            </Dialog.Close>
          </div>
          <Dialog.Description className="pb-4 text-sm text-[#565851]">
            Choose {mode === 'live' ? 'a session' : 'a club'} to see its details.
          </Dialog.Description>
          <ul className="min-h-0 divide-y divide-black/10 overflow-y-auto overscroll-contain border-t border-black/10">
            {items.map((item) => (
              <li key={item.id}>
                <Dialog.Close asChild>
                  <button
                    onClick={() => onSelect(item.id)}
                    type="button"
                    className="flex min-h-[76px] w-full items-center gap-3 py-3 text-left hover:bg-black/[0.03] focus-visible:outline-offset-[-2px]"
                  >
                    <span className="size-14 shrink-0 rounded-xl">
                      <PinPhoto item={item} />
                    </span>
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <span className="block text-[13px] text-[#62635B]">{item.details}</span>
                      <span className="block text-[16px] font-semibold leading-tight tracking-tight">
                        {item.title}
                      </span>
                      <span className="mt-1 block text-[13px] text-[#555650]">{item.place}</span>
                    </span>
                    <ChevronRight aria-hidden className="size-4 shrink-0" />
                  </button>
                </Dialog.Close>
              </li>
            ))}
          </ul>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

type DiscoveryPinProps = Pick<
  LiveMapCanvasProps,
  'mode' | 'selectedId' | 'hoveredId' | 'onSelect' | 'onHover'
> & { listings: MapListing[] }

function DiscoveryPins({
  map,
  listings,
  mode,
  selectedId,
  hoveredId,
  onSelect,
  onHover,
}: DiscoveryPinProps & { map: MapLibreMap }) {
  const [groups, setGroups] = useState<PinGroup[]>([])
  useEffect(() => {
    const render = () => setGroups(groupPins(map, listings))
    render()
    map.on('move', render)
    map.on('resize', render)
    return () => {
      map.off('move', render)
      map.off('resize', render)
    }
  }, [map, listings])
  return (
    <div
      className="pointer-events-none absolute inset-0 z-[1] overflow-hidden"
      role="group"
      aria-label={mode === 'live' ? 'Session locations' : 'Club locations'}
    >
      {groups.map(({ x, y, items }) => {
        const selected = items.find((item) => item.id === selectedId)
        const hovered = items.find((item) => item.id === hoveredId)
        const item = selected || hovered || items[0]
        const cluster = items.length > 1
        const key = items[0].id
        const label = cluster
          ? items.length +
            ' ' +
            (mode === 'live' ? 'sessions' : 'clubs') +
            ' near ' +
            items[0].place
          : [item.title, item.details, item.place].join(' · ')
        const trigger = (
          <button
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={cluster ? undefined : !!selected}
            className={`pointer-events-auto absolute size-11 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] shadow-[0_2px_9px_#0004] transition-[border-color,scale] hover:z-10 hover:scale-110 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black ${selected || hovered ? 'z-[2] scale-110 border-[#F4EB7A] ring-2 ring-[#161713]' : 'border-white hover:border-[#F4EB7A]'}`}
            style={{ left: x, top: y }}
            onMouseEnter={() => onHover?.(item.id)}
            onMouseLeave={() => onHover?.(null)}
            onClick={cluster ? undefined : () => onSelect(item.id)}
          >
            <PinPhoto item={item} />
            {cluster && (
              <span className="absolute -right-2 -top-2 inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full border border-white bg-[#11120E] px-1 text-xs font-semibold tabular-nums text-white">
                {items.length}
              </span>
            )}
          </button>
        )
        return cluster ? (
          <LocationChoice
            key={key}
            mode={mode}
            items={items}
            trigger={trigger}
            onSelect={onSelect}
          />
        ) : (
          <Fragment key={key}>{trigger}</Fragment>
        )
      })}
    </div>
  )
}

function VenueFallback({
  listings,
  mode,
  selectedId,
  onSelect,
  onRetry,
}: Omit<DiscoveryPinProps, 'hoveredId' | 'onHover'> & { onRetry: () => void }) {
  const venues = new Map<string, MapListing[]>()
  for (const item of listings) {
    const bucket = venues.get(item.place)
    if (bucket) bucket.push(item)
    else venues.set(item.place, [item])
  }
  return (
    <div
      className={`h-full overflow-y-auto overscroll-contain bg-[#FAF9F6] px-5 pt-16 text-[#10110F] ${selectedId ? 'pb-40' : 'pb-6'}`}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[20px] font-semibold leading-tight tracking-tight">Browse by venue</h3>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-black/20 px-3 text-[13px] font-medium hover:border-black"
        >
          <RefreshCw aria-hidden className="size-3.5" />
          Retry map
        </button>
      </div>
      <p role="status" className="mt-1 text-[14px] text-[#5D5E57]">
        The street map couldn’t load. You can still explore these locations.
      </p>
      <ul className="mt-4 divide-y divide-black/10 border-y border-black/10">
        {Array.from(venues, ([place, items]) => {
          const cluster = items.length > 1
          const active = items.some((item) => item.id === selectedId)
          const trigger = (
            <button
              type="button"
              onClick={cluster ? undefined : () => onSelect(items[0].id)}
              className={`flex min-h-[72px] w-full items-center gap-3 py-3 text-left hover:bg-black/[0.03] ${active ? 'bg-[#F4EB7A]/30' : ''}`}
            >
              <span className="size-11 shrink-0 rounded-xl">
                <PinPhoto item={items[0]} />
              </span>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <span className="block text-[15px] font-semibold tracking-tight">{place}</span>
                <span className="mt-0.5 block text-[13px] text-[#5D5E57]">
                  {cluster
                    ? items.length + ' ' + (mode === 'live' ? 'sessions' : 'clubs')
                    : items[0].title}
                </span>
              </span>
              <ChevronRight aria-hidden className="size-4 shrink-0" />
            </button>
          )
          return (
            <li key={place}>
              {cluster ? (
                <LocationChoice mode={mode} items={items} trigger={trigger} onSelect={onSelect} />
              ) : (
                trigger
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function LiveMapCanvas({
  mode,
  liveEvents,
  communities,
  selectedId,
  hoveredId,
  rippledId,
  onSelect,
  onHover,
  onUserViewportChange,
  userLocation,
  flyToUserKey,
  flyToTarget,
  discovery = false,
  disableAutoFit = false,
  isSingleDayView = false,
  nowMs,
  className = '',
}: LiveMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markersRef = useRef<
    Map<
      string,
      {
        marker: Marker
        button: HTMLButtonElement
        media?: HTMLSpanElement
        coverImage?: string | null
        title?: string
        isToday: boolean
      }
    >
  >(new Map())
  const userMarkerRef = useRef<Marker | null>(null)
  const onSelectRef = useRef(onSelect)
  const onHoverRef = useRef(onHover)
  const onViewportRef = useRef(onUserViewportChange)
  const programmaticMoveRef = useRef(false)
  const zoomedInRef = useRef(false)
  const [readyMap, setReadyMap] = useState<MapLibreMap | null>(null)
  const mapReady = readyMap !== null
  const listings = useMemo<MapListing[]>(
    () =>
      !discovery
        ? []
        : mode === 'live'
          ? liveEvents.map((event) => ({
              id: event.id,
              title: event.title,
              place: event.place || event.clubName,
              photo: event.coverImage,
              details: [
                event.clubName,
                getEventTimeInfo(event.startsAtIso, nowMs, event.endsAtIso).relativeLabel,
              ].join(' · '),
              latitude: event.latitude,
              longitude: event.longitude,
            }))
          : communities.map((club) => ({
              id: club.slug,
              title: club.name,
              place: club.meetingPoint || club.usualArea,
              photo: club.coverImage,
              details: club.usualSchedule,
              latitude: club.latitude,
              longitude: club.longitude,
            })),
    [discovery, mode, liveEvents, communities, nowMs],
  )
  const [mapError, setMapError] = useState<string | null>(null)

  useEffect(() => {
    onSelectRef.current = onSelect
    onHoverRef.current = onHover
    onViewportRef.current = onUserViewportChange
  }, [onSelect, onHover, onUserViewportChange])

  // Initialize MapLibre once
  useEffect(() => {
    const container = containerRef.current
    if (!container || mapRef.current || mapError) return

    let map: MapLibreMap
    try {
      map = new maplibregl.Map({
        container,
        style: STYLE_URL,
        center: [SINGAPORE_CENTER.lng, SINGAPORE_CENTER.lat],
        zoom: 11.4,
        minZoom: discovery ? 8.6 : 10.3,
        maxZoom: 17.5,
        // A tight maxBounds forces portrait maps to zoom in until markers
        // near the east and west coasts are outside the phone's viewport.
        maxBounds: discovery
          ? [
              [102.8, 0.35],
              [104.9, 2.3],
            ]
          : SINGAPORE_BOUNDS,
        attributionControl: false,
      })
    } catch (error) {
      setMapError(error instanceof Error ? error.message : 'Unable to load live map.')
      return
    }

    mapRef.current = map
    map.addControl(
      new NavigationControl({ showCompass: false }),
      discovery ? 'top-right' : 'bottom-right',
    )
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left')

    let styleReady = false
    let failedTiles = 0
    let receivedTile = false
    function fallback() {
      if (mapRef.current !== map) return
      setReadyMap(null)
      setMapError('The street map could not load.')
    }
    const deadline = window.setTimeout(fallback, 10000)
    map.on('style.load', () => {
      styleReady = true
      applyDaylightEditorialStyle(map)
    })
    map.on('sourcedata', (event) => {
      if (event.tile && event.sourceDataType === 'content') receivedTile = true
    })
    map.on('error', (event) => {
      // A single failed symbol or glyph shouldn't take a working map offline.
      if (!styleReady) {
        fallback()
        return
      }
      if ('tile' in event || 'sourceId' in event) failedTiles++
      if (!receivedTile && failedTiles >= 4) fallback()
    })
    map.on('webglcontextlost', fallback)
    map.on('load', () => {
      if (mapRef.current !== map) return
      window.clearTimeout(deadline)
      if (failedTiles > 0 && !receivedTile) {
        fallback()
        return
      }
      setReadyMap(map)
    })

    map.on('click', (event) => {
      const target = event.originalEvent.target as HTMLElement | null
      if (!target?.closest('.sb-live-pin') && !target?.closest('.sb-pin-btn')) {
        onSelectRef.current(null)
      }
    })

    const syncZoomClasses = () => {
      const nextZoomed = map.getZoom() >= 13.4
      zoomedInRef.current = nextZoomed
      for (const entry of markersRef.current.values()) {
        if (entry.button.classList.contains('sb-live-pin')) {
          entry.button.classList.toggle('sb-live-pin--zoomed', nextZoomed)
        }
      }
    }

    const emitBoundsIfUser = (e: { originalEvent?: unknown }) => {
      syncZoomClasses()
      if (discovery ? !e.originalEvent : programmaticMoveRef.current) {
        programmaticMoveRef.current = false
        return
      }
      const b = map.getBounds()
      onViewportRef.current?.({
        north: b.getNorth(),
        south: b.getSouth(),
        east: b.getEast(),
        west: b.getWest(),
      })
    }

    map.on('dragend', emitBoundsIfUser)
    map.on('zoomend', emitBoundsIfUser)

    const markers = markersRef.current
    const resizeObserver = new ResizeObserver(() => {
      map.resize()
    })
    resizeObserver.observe(container)

    return () => {
      window.clearTimeout(deadline)
      mapRef.current = null
      resizeObserver.disconnect()
      for (const entry of markers.values()) {
        entry.marker.remove()
      }
      markers.clear()
      userMarkerRef.current?.remove()
      userMarkerRef.current = null
      map.remove()
    }
  }, [mapError, discovery])

  // Stable key for marker DOM rebuild (includes live headcounts/beacons + day view mode)
  const pinDataSignature = useMemo(() => {
    if (mode === 'live') {
      return `live:${isSingleDayView ? 'day' : 'week'}:${liveEvents
        .map(
          (e) =>
            `${e.id}:${e.confirmedRsvpCount + e.pulseCount}:${e.spotsLeft ?? ''}:${e.latestBeacon?.status ?? ''}`,
        )
        .join('|')}`
    }
    return `clubs:${communities.map((c) => c.slug).join('|')}`
  }, [mode, isSingleDayView, liveEvents, communities])

  // Separate ID-only signature so updating a pulse count doesn't jank camera zoom
  const pinIdsSignature = useMemo(() => {
    if (mode === 'live') {
      return `live:${liveEvents.map((e) => e.id).join('|')}`
    }
    return `clubs:${communities.map((c) => c.slug).join('|')}`
  }, [mode, liveEvents, communities])
  const lastFittedIdsRef = useRef<string>('')

  // Render live event markers or club markers
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    for (const entry of markersRef.current.values()) {
      entry.marker.remove()
    }
    markersRef.current.clear()

    const bounds = new LngLatBounds()
    let count = 0

    if (discovery) {
      if (disableAutoFit || userLocation) lastFittedIdsRef.current = ''
      for (const item of listings) {
        bounds.extend([item.longitude, item.latitude])
        count++
      }
    } else if (mode === 'live') {
      const isZoomed = map.getZoom() >= 13.4
      zoomedInRef.current = isZoomed

      for (const item of liveEvents) {
        const info = getEventTimeInfo(item.startsAtIso, nowMs, item.endsAtIso)
        const sport = getSportVisualMeta(item.category)
        const activityTag = getActivityShortLabel({
          category: item.category,
          title: item.title,
          clubName: item.clubName,
        })
        const timeText = isSingleDayView ? info.singleDayTimeLabel : info.compactPinLabel
        const totalGoing = item.confirmedRsvpCount + item.pulseCount
        const hasUrgentSpots = item.spotsLeft !== null && item.spotsLeft > 0 && item.spotsLeft <= 5
        const isAmberBeacon =
          item.latestBeacon?.status === 'SHELTERED' || item.latestBeacon?.status === 'DELAYED'

        const button = document.createElement('button')
        button.type = 'button'
        button.className = [
          'sb-live-pin',
          info.isLivePulse ? 'sb-live-pin--today' : '',
          isZoomed ? 'sb-live-pin--zoomed' : '',
          // Listings that book elsewhere get a quieter, outlined pin than native sessions.
          item.hostedEventSlug ? 'sb-live-pin--native' : 'sb-live-pin--external',
        ]
          .filter(Boolean)
          .join(' ')
        button.setAttribute(
          'aria-label',
          `${activityTag} — ${item.clubName}: ${item.title} (${info.relativeLabel}${
            item.hostedEventSlug ? ', book on SweatBuddies' : ', external listing'
          })`,
        )

        // Left circular media badge: Sport SVG glyph (or circular Cover Photo for Today/Live & Selected pins)
        const media = document.createElement('span')
        media.className = 'sb-live-pin__media'

        const glyphWrap = document.createElement('span')
        glyphWrap.className = 'sb-live-pin__glyph'
        glyphWrap.appendChild(createSportSvg(sport.glyph))
        media.appendChild(glyphWrap)

        if (info.isLivePulse && item.coverImage) {
          attachCoverPhoto(button, media, item.coverImage, item.clubName)
        }

        if (info.isLivePulse || item.latestBeacon) {
          const dot = document.createElement('span')
          dot.className = isAmberBeacon
            ? 'sb-live-pin__dot sb-live-pin__dot--amber'
            : 'sb-live-pin__dot'
          dot.setAttribute('aria-hidden', 'true')
          media.appendChild(dot)
        }

        button.appendChild(media)

        // Activity tag + compact time
        const actEl = document.createElement('span')
        actEl.className = 'sb-live-pin__activity'
        actEl.textContent = activityTag
        button.appendChild(actEl)

        const sepEl = document.createElement('span')
        sepEl.className = 'sb-live-pin__sep'
        sepEl.textContent = '·'
        sepEl.setAttribute('aria-hidden', 'true')
        button.appendChild(sepEl)

        const timeEl = document.createElement('span')
        timeEl.className = 'sb-live-pin__time'
        timeEl.textContent = timeText
        button.appendChild(timeEl)

        if (hasUrgentSpots) {
          const meta = document.createElement('span')
          meta.className = 'sb-live-pin__meta sb-live-pin__meta--urgent'
          meta.textContent = `${item.spotsLeft} left`
          button.appendChild(meta)
        } else if (totalGoing > 0) {
          const meta = document.createElement('span')
          meta.className = 'sb-live-pin__meta'
          meta.textContent = `${totalGoing}`
          button.appendChild(meta)
        }

        const full = document.createElement('span')
        full.className = 'sb-live-pin__full'
        full.textContent = `· ${item.clubName}`
        button.appendChild(full)

        button.addEventListener('click', (event) => {
          event.stopPropagation()
          onSelectRef.current(item.id)
        })
        button.addEventListener('mouseenter', () => onHoverRef.current?.(item.id))
        button.addEventListener('mouseleave', () => onHoverRef.current?.(null))

        const marker = new maplibregl.Marker({ element: button, anchor: 'center' })
          .setLngLat([item.longitude, item.latitude])
          .addTo(map)

        marker.getElement().style.zIndex = info.isLivePulse
          ? '20'
          : hasUrgentSpots || totalGoing > 0
            ? '15'
            : '10'
        markersRef.current.set(item.id, {
          marker,
          button,
          media,
          coverImage: item.coverImage,
          title: item.clubName,
          isToday: info.isLivePulse,
        })
        bounds.extend([item.longitude, item.latitude])
        count++
      }
    } else {
      for (const club of communities) {
        const sport = getSportVisualMeta(club.category)
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'sb-pin-btn'
        button.setAttribute('aria-label', `${club.name} in ${club.usualArea}`)

        const iconWrap = document.createElement('span')
        iconWrap.className = 'sb-pin-btn__icon'
        iconWrap.appendChild(createSportSvg(sport.glyph))
        button.appendChild(iconWrap)

        const label = document.createElement('span')
        label.className = 'sb-pin-btn__label'
        label.textContent = club.name
        button.appendChild(label)

        button.addEventListener('click', (event) => {
          event.stopPropagation()
          onSelectRef.current(club.slug)
        })
        button.addEventListener('mouseenter', () => onHoverRef.current?.(club.slug))
        button.addEventListener('mouseleave', () => onHoverRef.current?.(null))

        const marker = new maplibregl.Marker({ element: button, anchor: 'center' })
          .setLngLat([club.longitude, club.latitude])
          .addTo(map)

        marker.getElement().style.zIndex = '10'
        markersRef.current.set(club.slug, { marker, button, isToday: false })
        bounds.extend([club.longitude, club.latitude])
        count++
      }
    }

    if (
      count > 0 &&
      !userLocation &&
      !disableAutoFit &&
      lastFittedIdsRef.current !== pinIdsSignature
    ) {
      lastFittedIdsRef.current = pinIdsSignature
      programmaticMoveRef.current = true
      if (count === 1) {
        const center = bounds.getCenter()
        map.easeTo({
          center: [center.lng, center.lat],
          zoom: 13.6,
          ...getCameraFocus(map, discovery),
          duration: 450,
        })
      } else {
        map.fitBounds(bounds, {
          padding: getCameraPadding(map, discovery),
          maxZoom: 13.4,
          duration: 500,
        })
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, pinDataSignature, discovery, disableAutoFit, userLocation])

  // Sync hovered, selected & ripple highlight
  useEffect(() => {
    const map = mapRef.current
    for (const [id, entry] of markersRef.current.entries()) {
      const isSelected = id === selectedId
      const isHovered = id === hoveredId
      const isRippled = id === rippledId

      if (mode === 'live') {
        entry.button.classList.toggle('sb-live-pin--selected', isSelected)
        entry.button.classList.toggle('sb-live-pin--hovered', isHovered && !isSelected)
        entry.button.classList.toggle('sb-live-pin--rippled', isRippled)
        // Show circular cover photo on Today/Live OR Selected pins
        if (entry.media && entry.coverImage) {
          if (isSelected || entry.isToday) {
            attachCoverPhoto(entry.button, entry.media, entry.coverImage, entry.title ?? '')
          } else {
            entry.button.classList.remove('sb-live-pin--has-photo')
          }
        }
      } else {
        entry.button.classList.toggle('sb-pin-btn--selected', isSelected)
        entry.button.classList.toggle('sb-pin-btn--hovered', isHovered && !isSelected)
      }

      entry.marker.getElement().style.zIndex =
        isSelected || isRippled ? '45' : isHovered ? '35' : entry.isToday ? '20' : '10'
    }

    if (!discovery && map && selectedId) {
      const target = markersRef.current.get(selectedId)
      if (target) {
        const lngLat = target.marker.getLngLat()
        programmaticMoveRef.current = true
        map.easeTo({
          center: [lngLat.lng, lngLat.lat],
          zoom: Math.max(map.getZoom(), 13.2),
          padding: getCameraPadding(map, discovery),
          duration: 400,
        })
      }
    }
  }, [selectedId, hoveredId, rippledId, mode, discovery])

  const selection = listings.find((item) => item.id === selectedId)
  const lat = selection?.latitude
  const lng = selection?.longitude
  useEffect(() => {
    if (!readyMap || lat === undefined || lng === undefined) return
    readyMap.easeTo({
      center: [lng, lat],
      zoom: Math.max(readyMap.getZoom(), 13.2),
      ...getCameraFocus(readyMap, true, true),
      duration: 400,
    })
  }, [readyMap, lat, lng, selectedId])

  // Corridor quick-jump flyTo
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !flyToTarget) return
    programmaticMoveRef.current = true
    map.flyTo({
      center: [flyToTarget.lng, flyToTarget.lat],
      zoom: flyToTarget.zoom,
      ...getCameraFocus(map, discovery),
      duration: 650,
    })
  }, [mapReady, flyToTarget, discovery])

  // User GPS pulsing dot + flyTo on Near Me click
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    userMarkerRef.current?.remove()
    userMarkerRef.current = null

    if (userLocation) {
      const dot = document.createElement('div')
      dot.className = 'sb-user-dot'
      dot.setAttribute('aria-label', 'Your location')
      userMarkerRef.current = new maplibregl.Marker({ element: dot, anchor: 'center' })
        .setLngLat([userLocation.lng, userLocation.lat])
        .addTo(map)
      userMarkerRef.current.getElement().style.zIndex = '30'

      programmaticMoveRef.current = true
      map.flyTo({
        center: [userLocation.lng, userLocation.lat],
        zoom: 13.4,
        ...getCameraFocus(map, discovery),
        duration: 700,
      })
    }
  }, [mapReady, userLocation, flyToUserKey, discovery])

  if (mapError && discovery) {
    return (
      <div className={`relative h-full w-full overflow-hidden ${className}`}>
        <VenueFallback
          listings={listings}
          mode={mode}
          selectedId={selectedId}
          onSelect={onSelect}
          onRetry={() => {
            lastFittedIdsRef.current = ''
            setMapError(null)
          }}
        />
      </div>
    )
  }

  if (mapError) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center bg-[#F6F6F5] p-6 text-center ${className}`}
      >
        <p className="text-sm font-semibold text-[#0A0A0A]">Map unavailable right now</p>
        <p className="mt-1 max-w-xs text-xs text-[#525252]">{mapError}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 py-2 text-xs font-medium text-white"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Reload
        </button>
      </div>
    )
  }

  return (
    <div className={`relative h-full w-full overflow-hidden bg-[#F7F7F5] ${className}`}>
      <div ref={containerRef} className="h-full w-full" aria-label="Live fitness map" />
      {discovery && readyMap && (
        <DiscoveryPins
          map={readyMap}
          listings={listings}
          mode={mode}
          selectedId={selectedId}
          hoveredId={hoveredId}
          onSelect={onSelect}
          onHover={onHover}
        />
      )}

      {!mapReady && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#F7F7F5]/80">
          <div className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-white px-4 py-2 text-xs font-medium text-[#0A0A0A] shadow-sm">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Loading live map…
          </div>
        </div>
      )}
    </div>
  )
}
