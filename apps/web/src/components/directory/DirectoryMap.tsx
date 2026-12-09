'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import maplibregl, {
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  type MapMouseEvent,
} from 'maplibre-gl'
import { Loader2, RefreshCw } from 'lucide-react'
import type { DirectoryCommunity } from '@/lib/directory'
import { SINGAPORE_CENTER } from '@/lib/directory-constants'

const STYLE_URL =
  process.env.NEXT_PUBLIC_OPENFREEMAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/positron'

const SINGAPORE_BOUNDS: [[number, number], [number, number]] = [
  [103.58, 1.18],
  [104.12, 1.48],
]

interface DirectoryMapProps {
  communities: DirectoryCommunity[]
  selectedSlug: string | null
  hoveredSlug: string | null
  onSelect: (slug: string | null) => void
  onHover?: (slug: string | null) => void
  className?: string
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Refines OpenFreeMap Positron into an airy, Apple Maps / Airbnb Daylight aesthetic:
 * alabaster land, serene coastal blue water, botanical sage parks, crisp white roads,
 * and restrained charcoal typography so pure-black community pins read effortlessly.
 */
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
        // Hide noisy highway shield boxes for a cleaner Apple Maps / Airbnb look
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

function findPoiAtPoint(map: MapLibreMap, event: MapMouseEvent) {
  const poiLayerIds = (map.getStyle().layers ?? [])
    .filter(
      (layer) =>
        layer.type === 'symbol' &&
        /poi|transit|station|airport|hospital|school|shop|amenity|park/.test(layer.id.toLowerCase()),
    )
    .map((layer) => layer.id)

  if (poiLayerIds.length === 0) return null

  const feature = map
    .queryRenderedFeatures(event.point, { layers: poiLayerIds })
    .find((candidate) => typeof candidate.properties?.name === 'string' && candidate.properties.name.trim())

  if (!feature) return null
  const rawCat = String(
    feature.properties?.subclass ??
      feature.properties?.class ??
      feature.properties?.type ??
      'Nearby place',
  )
    .replace(/[_-]+/g, ' ')
    .trim()

  return {
    name: String(feature.properties?.name),
    category: rawCat.replace(/\b\w/g, (ch) => ch.toUpperCase()),
  }
}

export function DirectoryMap({
  communities,
  selectedSlug,
  hoveredSlug,
  onSelect,
  onHover,
  className = '',
}: DirectoryMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markersRef = useRef<Map<string, { marker: Marker; button: HTMLButtonElement }>>(new Map())
  const poiPopupRef = useRef<Popup | null>(null)
  const onSelectRef = useRef(onSelect)
  const onHoverRef = useRef(onHover)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [retryTick, setRetryTick] = useState(0)

  useEffect(() => {
    onSelectRef.current = onSelect
    onHoverRef.current = onHover
  }, [onSelect, onHover])

  const communitySignature = useMemo(
    () => communities.map((item) => `${item.slug}:${item.latitude},${item.longitude}`).join('|'),
    [communities],
  )

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const markers = markersRef.current

    let disposed = false
    setStatus('loading')

    let map: MapLibreMap
    try {
      map = new maplibregl.Map({
        container,
        style: STYLE_URL,
        center: [SINGAPORE_CENTER.lng, SINGAPORE_CENTER.lat],
        zoom: 11.6,
        minZoom: 10.8,
        maxZoom: 18,
        maxBounds: SINGAPORE_BOUNDS,
        attributionControl: { compact: true },
      })
    } catch {
      setStatus('error')
      return
    }

    mapRef.current = map
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')

    const handleLoad = () => {
      if (disposed) return
      applyDaylightEditorialStyle(map)
      setStatus('ready')
      window.setTimeout(() => {
        if (!disposed) map.resize()
      }, 100)
    }

    const handleError = () => {
      if (!disposed && !map.loaded()) {
        setStatus('error')
      }
    }

    const handleClick = (event: MapMouseEvent) => {
      poiPopupRef.current?.remove()
      poiPopupRef.current = null

      const poi = findPoiAtPoint(map, event)
      if (poi) {
        onSelectRef.current(null)
        poiPopupRef.current = new Popup({
          className: 'sb-map-poi-popup',
          closeButton: true,
          closeOnClick: true,
          maxWidth: '240px',
          offset: 10,
        })
          .setLngLat(event.lngLat)
          .setHTML(
            `<div class="sb-map-poi-popup__content">
              <span class="sb-map-poi-popup__eyebrow">Nearby landmark</span>
              <strong class="sb-map-poi-popup__title">${escapeHtml(poi.name)}</strong>
              <span class="sb-map-poi-popup__category">${escapeHtml(poi.category)}</span>
            </div>`,
          )
          .addTo(map)
        return
      }

      onSelectRef.current(null)
    }

    const timeout = window.setTimeout(() => {
      if (!disposed && !map.loaded()) {
        setStatus('error')
      }
    }, 12000)

    map.on('load', handleLoad)
    map.on('error', handleError)
    map.on('click', handleClick)

    return () => {
      disposed = true
      window.clearTimeout(timeout)
      poiPopupRef.current?.remove()
      poiPopupRef.current = null
      markers.forEach(({ marker }) => marker.remove())
      markers.clear()
      map.remove()
      mapRef.current = null
    }
  }, [retryTick])

  useEffect(() => {
    const map = mapRef.current
    if (!map || status !== 'ready') return

    markersRef.current.forEach(({ marker }) => marker.remove())
    markersRef.current.clear()

    const bounds = new LngLatBounds()

    for (const community of communities) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'sb-pin-btn'
      button.setAttribute('aria-label', `${community.name} — ${community.usualArea}`)
      button.innerHTML = `<span class="sb-pin-btn__dot"></span><span class="sb-pin-btn__label">${escapeHtml(community.name)}</span>`

      button.addEventListener('click', (event) => {
        event.stopPropagation()
        poiPopupRef.current?.remove()
        onSelectRef.current(community.slug)
      })
      button.addEventListener('mouseenter', () => onHoverRef.current?.(community.slug))
      button.addEventListener('mouseleave', () => onHoverRef.current?.(null))

      const marker = new Marker({ element: button, anchor: 'center' })
        .setLngLat([community.longitude, community.latitude])
        .addTo(map)

      markersRef.current.set(community.slug, { marker, button })
      bounds.extend([community.longitude, community.latitude])
    }

    if (communities.length === 1) {
      map.easeTo({
        center: [communities[0].longitude, communities[0].latitude],
        zoom: 13.5,
        duration: 400,
      })
    } else if (communities.length > 1) {
      map.fitBounds(bounds, { padding: 52, maxZoom: 13.5, duration: 450 })
    } else {
      map.easeTo({
        center: [SINGAPORE_CENTER.lng, SINGAPORE_CENTER.lat],
        zoom: 11.6,
        duration: 400,
      })
    }
  }, [communities, communitySignature, status])

  useEffect(() => {
    markersRef.current.forEach(({ marker, button }, slug) => {
      const isSelected = slug === selectedSlug
      const isHovered = slug === hoveredSlug
      button.classList.toggle('sb-pin-btn--selected', isSelected)
      button.classList.toggle('sb-pin-btn--hovered', isHovered)
      const wrapper = marker.getElement()
      wrapper.style.zIndex = isSelected ? '30' : isHovered ? '20' : '1'
    })
  }, [selectedSlug, hoveredSlug, status])

  return (
    <div className={`relative h-full w-full overflow-hidden bg-[#CBE6F7] ${className}`}>
      <div ref={containerRef} className="h-full w-full" />

      {status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#F7F7F5]/85 backdrop-blur-[1px]">
          <div className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-white px-4 py-2 text-xs font-medium text-[#525252] shadow-sm">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0A0A0A]" />
            Loading Singapore map
          </div>
        </div>
      )}

      {status === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#F7F7F5] p-6 text-center">
          <p className="text-sm font-semibold text-[#0A0A0A]">Map preview unavailable</p>
          <p className="mt-1 max-w-xs text-xs text-[#525252]">
            All {communities.length} Singapore communities remain browsable in the directory list.
          </p>
          <button
            type="button"
            onClick={() => setRetryTick((tick) => tick + 1)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-black/15 bg-white px-4 py-2 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry map
          </button>
        </div>
      )}
    </div>
  )
}
