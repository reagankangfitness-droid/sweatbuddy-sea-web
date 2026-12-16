'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import maplibregl, {
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
} from 'maplibre-gl'
import { Loader2, RefreshCw } from 'lucide-react'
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
        if (lower.includes('shield') || lower.includes('motorway_ref') || lower.includes('road_ref')) {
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

function getCameraPadding() {
  if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
    return { top: 112, right: 64, bottom: 96, left: 430 }
  }
  return { top: 94, right: 44, bottom: 48, left: 44 }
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
  const [mapReady, setMapReady] = useState(false)
  const [mapError, setMapError] = useState<string | null>(null)

  useEffect(() => {
    onSelectRef.current = onSelect
    onHoverRef.current = onHover
    onViewportRef.current = onUserViewportChange
  }, [onSelect, onHover, onUserViewportChange])

  // Initialize MapLibre once
  useEffect(() => {
    const container = containerRef.current
    if (!container || mapRef.current) return

    let map: MapLibreMap
    try {
      map = new maplibregl.Map({
        container,
        style: STYLE_URL,
        center: [SINGAPORE_CENTER.lng, SINGAPORE_CENTER.lat],
        zoom: 11.4,
        minZoom: 10.3,
        maxZoom: 17.5,
        maxBounds: SINGAPORE_BOUNDS,
        attributionControl: false,
      })
    } catch (error) {
      setMapError(error instanceof Error ? error.message : 'Unable to load live map.')
      return
    }

    mapRef.current = map
    map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right')
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left')

    map.on('style.load', () => {
      applyDaylightEditorialStyle(map)
    })

    map.on('load', () => {
      applyDaylightEditorialStyle(map)
      setMapReady(true)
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

    const emitBoundsIfUser = () => {
      syncZoomClasses()
      if (programmaticMoveRef.current) {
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
      resizeObserver.disconnect()
      for (const entry of markers.values()) {
        entry.marker.remove()
      }
      markers.clear()
      userMarkerRef.current?.remove()
      userMarkerRef.current = null
      map.remove()
      mapRef.current = null
    }
  }, [])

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

    if (mode === 'live') {
      const isZoomed = map.getZoom() >= 13.4
      zoomedInRef.current = isZoomed

      for (const item of liveEvents) {
        const info = getEventTimeInfo(item.startsAtIso, nowMs)
        const sport = getSportVisualMeta(item.category)
        const activityTag = getActivityShortLabel({
          category: item.category,
          title: item.title,
          clubName: item.clubName,
        })
        const timeText = isSingleDayView ? info.singleDayTimeLabel : info.compactPinLabel
        const totalGoing = item.confirmedRsvpCount + item.pulseCount
        const hasUrgentSpots =
          item.spotsLeft !== null && item.spotsLeft > 0 && item.spotsLeft <= 5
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
          padding: getCameraPadding(),
          duration: 450,
        })
      } else {
        map.fitBounds(bounds, {
          padding: getCameraPadding(),
          maxZoom: 13.4,
          duration: 500,
        })
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, pinDataSignature])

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

      entry.marker.getElement().style.zIndex = isSelected || isRippled
        ? '45'
        : isHovered
          ? '35'
          : entry.isToday
            ? '20'
            : '10'
    }

    if (map && selectedId) {
      const target = markersRef.current.get(selectedId)
      if (target) {
        const lngLat = target.marker.getLngLat()
        programmaticMoveRef.current = true
        map.easeTo({
          center: [lngLat.lng, lngLat.lat],
          zoom: Math.max(map.getZoom(), 13.2),
          padding: getCameraPadding(),
          duration: 400,
        })
      }
    }
  }, [selectedId, hoveredId, rippledId, mode])

  // Corridor quick-jump flyTo
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !flyToTarget) return
    programmaticMoveRef.current = true
    map.flyTo({
      center: [flyToTarget.lng, flyToTarget.lat],
      zoom: flyToTarget.zoom,
      padding: getCameraPadding(),
      duration: 650,
    })
  }, [mapReady, flyToTarget])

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
        padding: getCameraPadding(),
        duration: 700,
      })
    }
  }, [mapReady, userLocation, flyToUserKey])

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
