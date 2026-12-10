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
import { getEventTimeInfo, type LiveMapEvent } from '@/lib/live-map'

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

interface LiveMapCanvasProps {
  mode: 'live' | 'clubs'
  liveEvents: LiveMapEvent[]
  communities: DirectoryCommunity[]
  selectedId: string | null
  hoveredId: string | null
  onSelect: (id: string | null) => void
  onHover?: (id: string | null) => void
  userLocation: UserCoordinates | null
  flyToUserKey: number
  nowMs: number
  className?: string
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
    return { top: 96, right: 64, bottom: 72, left: 430 }
  }
  return { top: 88, right: 44, bottom: 44, left: 44 }
}

export function LiveMapCanvas({
  mode,
  liveEvents,
  communities,
  selectedId,
  hoveredId,
  onSelect,
  onHover,
  userLocation,
  flyToUserKey,
  nowMs,
  className = '',
}: LiveMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markersRef = useRef<Map<string, { marker: Marker; button: HTMLButtonElement; isToday: boolean }>>(
    new Map(),
  )
  const userMarkerRef = useRef<Marker | null>(null)
  const onSelectRef = useRef(onSelect)
  const onHoverRef = useRef(onHover)
  const [mapReady, setMapReady] = useState(false)
  const [mapError, setMapError] = useState<string | null>(null)

  onSelectRef.current = onSelect
  onHoverRef.current = onHover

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
      setMapError(error instanceof Error ? error.message : 'Unable to load Singapore map.')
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

  // Stable key for camera fitting when the visible pin set changes
  const pinSetSignature = useMemo(() => {
    if (mode === 'live') {
      return `live:${liveEvents.map((e) => e.id).join('|')}`
    }
    return `clubs:${communities.map((c) => c.slug).join('|')}`
  }, [mode, liveEvents, communities])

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
      for (const item of liveEvents) {
        const info = getEventTimeInfo(item.startsAtIso, nowMs)
        const button = document.createElement('button')
        button.type = 'button'
        button.className = info.isLivePulse
          ? 'sb-live-pin sb-live-pin--today'
          : 'sb-live-pin'
        button.setAttribute('aria-label', `${item.clubName}: ${item.title} (${info.relativeLabel})`)

        if (info.isLivePulse) {
          const dot = document.createElement('span')
          dot.className = 'sb-live-pin__dot'
          dot.setAttribute('aria-hidden', 'true')
          button.appendChild(dot)
        }

        const compact = document.createElement('span')
        compact.textContent = info.compactPinLabel
        button.appendChild(compact)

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

        marker.getElement().style.zIndex = info.isLivePulse ? '20' : '10'
        markersRef.current.set(item.id, { marker, button, isToday: info.isLivePulse })
        bounds.extend([item.longitude, item.latitude])
        count++
      }
    } else {
      for (const club of communities) {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'sb-pin-btn'
        button.setAttribute('aria-label', `${club.name} in ${club.usualArea}`)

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

    if (count > 0 && !userLocation) {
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
  }, [mapReady, pinSetSignature])

  // Sync hovered & selected pin highlight + gentle pan to selected
  useEffect(() => {
    const map = mapRef.current
    for (const [id, entry] of markersRef.current.entries()) {
      const isSelected = id === selectedId
      const isHovered = id === hoveredId

      if (mode === 'live') {
        entry.button.classList.toggle('sb-live-pin--selected', isSelected)
        entry.button.classList.toggle('sb-live-pin--hovered', isHovered && !isSelected)
      } else {
        entry.button.classList.toggle('sb-pin-btn--selected', isSelected)
        entry.button.classList.toggle('sb-pin-btn--hovered', isHovered && !isSelected)
      }

      entry.marker.getElement().style.zIndex = isSelected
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
        map.easeTo({
          center: [lngLat.lng, lngLat.lat],
          zoom: Math.max(map.getZoom(), 13.2),
          padding: getCameraPadding(),
          duration: 400,
        })
      }
    }
  }, [selectedId, hoveredId, mode])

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
      <div ref={containerRef} className="h-full w-full" aria-label="Live Singapore fitness map" />

      {!mapReady && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#F7F7F5]/80">
          <div className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-white px-4 py-2 text-xs font-medium text-[#0A0A0A] shadow-sm">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Loading live Singapore map…
          </div>
        </div>
      )}
    </div>
  )
}
