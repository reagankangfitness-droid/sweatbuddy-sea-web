'use client'

import { useRef, useState } from 'react'
import { Camera, Check, Image as ImageIcon, Palette, Shuffle, Upload } from 'lucide-react'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import { sanitizeCoverImageUrl } from '@/lib/hosted-events'
import {
  POSTER_FONT_OPTIONS,
  POSTER_THEMES,
  encodePosterCover,
  getNextShuffledCover,
  parsePosterCover,
} from '@/lib/poster-studio'
import { CURATED_COVER_PRESETS } from '@/lib/sg-spots'

interface SessionCoverProps {
  coverImage: string
  title: string
  category: string
  dateLabel: string
  priceLabel: string
  capacityLabel: string
  locationName: string
  hasHost: boolean
  onCoverChange: (src: string) => void
  onUploadingChange: (busy: boolean) => void
}

const COVER_OPTIONS = [
  { id: 'photos', label: 'Photos', icon: ImageIcon },
  { id: 'posters', label: 'Posters', icon: Palette },
  { id: 'upload', label: 'Upload', icon: Upload },
] as const

export function SessionCover({
  coverImage,
  title,
  category,
  dateLabel,
  priceLabel,
  capacityLabel,
  locationName,
  hasHost,
  onCoverChange,
  onUploadingChange,
}: SessionCoverProps) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<(typeof COVER_OPTIONS)[number]['id']>('photos')
  const [uploading, setUploading] = useState(false)
  const [customUrl, setCustomUrl] = useState('')
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const poster = parsePosterCover(coverImage)
  const displayTitle = title.trim() || 'Your session name'
  const details = [priceLabel, capacityLabel].filter(Boolean).join(' · ')

  function applyUrl() {
    const url = sanitizeCoverImageUrl(customUrl)
    if (!url || !/^https?:\/\//i.test(url)) {
      setError('Enter an image link starting with https:// or http://.')
      return
    }
    if (url.length > 500) {
      setError('Choose an image link with 500 characters or fewer.')
      return
    }
    setError('')
    onCoverChange(url)
    setCustomUrl('')
  }

  async function uploadPhoto(file: File) {
    if (!hasHost || uploading) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPG, PNG or WebP photo.')
      return
    }
    if (!file.size || file.size > 4 * 1024 * 1024) {
      setError('Choose a photo up to 4 MB.')
      return
    }

    setError('')
    setUploading(true)
    onUploadingChange(true)
    try {
      const body = new FormData()
      body.append('file', file)
      const response = await fetch('/api/host/upload-cover', { method: 'POST', body })
      const result = (await response.json()) as { url?: string; error?: string }
      if (!response.ok || !result.url) {
        setError(result.error || 'Could not upload this photo. Try another or paste a link.')
        return
      }
      onCoverChange(result.url)
    } catch {
      setError('Could not upload the photo. Check your connection and try again.')
    } finally {
      setUploading(false)
      onUploadingChange(false)
    }
  }

  return (
    <div
      className="min-w-0"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open && !uploading) {
          event.stopPropagation()
          setOpen(false)
          toggle.current?.focus()
        }
      }}
    >
      <div
        className={`relative isolate w-full overflow-hidden rounded-3xl bg-[#20201E] ${poster ? 'aspect-square' : 'aspect-[2/1] min-h-44 lg:aspect-square'}`}
      >
        <EventCoverVisual
          coverImage={coverImage}
          title={displayTitle}
          category={category}
          subtitle={locationName.trim() || 'Add a meeting spot'}
          size="poster"
          className="[overflow-wrap:anywhere]"
        />
        {poster ? (
          <div
            className={`pointer-events-none absolute inset-x-5 top-14 text-xs font-medium ${poster.theme.ink === 'light' ? 'text-white' : 'text-black'}`}
          >
            <p>{dateLabel}</p>
            <p className="mt-0.5 truncate opacity-80">{details}</p>
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/90 via-black/35 to-transparent p-4 text-white sm:p-5 lg:p-6">
            {dateLabel && (
              <p className="mb-1 text-xs font-semibold tabular-nums text-[#F4EB7A]">{dateLabel}</p>
            )}
            <p className="line-clamp-2 text-balance text-[23px] font-semibold leading-[1.1] tracking-[-0.035em] [overflow-wrap:anywhere] sm:text-[28px] lg:line-clamp-3">
              {displayTitle}
            </p>
            <div className="mt-2 flex items-baseline gap-2 text-xs font-medium text-white/90">
              {details && <span className="max-w-full shrink-0 truncate">{details}</span>}
              {locationName.trim() && <span className="truncate">· {locationName.trim()}</span>}
            </div>
          </div>
        )}
        <button
          ref={toggle}
          id="event-cover"
          type="button"
          aria-expanded={open}
          aria-controls="event-cover-picker"
          disabled={uploading}
          onClick={() => setOpen(!open)}
          className="absolute right-3 top-3 z-20 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/20 bg-black/65 px-3 text-xs font-medium text-white shadow-sm backdrop-blur-sm transition-colors hover:bg-black/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <Camera aria-hidden="true" className="h-3.5 w-3.5" />
          Change cover
        </button>
      </div>

      {open && (
        <div
          id="event-cover-picker"
          className="mt-3 rounded-2xl border border-black/10 bg-white p-3.5 text-[#171717]"
        >
          <div
            role="group"
            aria-label="Cover source"
            className="grid grid-cols-3 gap-1 rounded-xl bg-[#F4F4F2] p-1"
          >
            {COVER_OPTIONS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                disabled={uploading}
                onClick={() => {
                  setTab(id)
                  setError('')
                }}
                className={`inline-flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-medium transition-colors ${tab === id ? 'bg-white shadow-sm' : 'text-neutral-600 hover:text-black'}`}
              >
                <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          {tab === 'photos' && (
            <div className="mt-3 grid grid-cols-5 gap-2">
              {CURATED_COVER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.label}
                  aria-pressed={coverImage === preset.src}
                  onClick={() => onCoverChange(preset.src)}
                  className="relative aspect-square overflow-hidden rounded-xl transition-opacity hover:opacity-90 aria-pressed:ring-2 aria-pressed:ring-black aria-pressed:ring-offset-1"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={preset.src} alt={preset.label} className="h-full w-full object-cover" />
                  {coverImage === preset.src && <SelectedMark />}
                </button>
              ))}
            </div>
          )}

          {tab === 'posters' && (
            <>
              <div className="mt-3 grid grid-cols-4 gap-2">
                {POSTER_THEMES.map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    title={theme.label}
                    aria-pressed={poster?.theme.id === theme.id}
                    onClick={() => onCoverChange(encodePosterCover(theme.id, poster?.fontStyle))}
                    className="min-w-0 rounded-lg text-left"
                  >
                    <span
                      className="relative block aspect-square rounded-xl border border-black/10"
                      style={{ background: theme.swatch }}
                    >
                      {poster?.theme.id === theme.id && <SelectedMark />}
                    </span>
                    <span className="mt-1 block truncate text-[11px]">{theme.label}</span>
                  </button>
                ))}
              </div>
              <div
                role="group"
                aria-label="Poster typography"
                className="mt-3 grid grid-cols-3 gap-1.5"
              >
                {POSTER_FONT_OPTIONS.map((font) => (
                  <button
                    key={font.id}
                    type="button"
                    aria-pressed={poster?.fontStyle === font.id}
                    onClick={() =>
                      onCoverChange(
                        encodePosterCover(poster?.theme.id ?? POSTER_THEMES[0].id, font.id),
                      )
                    }
                    className={`min-h-10 rounded-xl border border-black/10 text-xs font-medium hover:border-black/30 aria-pressed:bg-black aria-pressed:text-white ${font.id === 'editorial' ? 'font-serif italic' : font.id === 'mono' ? 'font-mono text-[11px]' : ''}`}
                  >
                    {font.label}
                  </button>
                ))}
              </div>
            </>
          )}

          {tab === 'upload' ? (
            <div className="mt-3 space-y-3">
              <input
                ref={fileInput}
                type="file"
                aria-label="Cover photo"
                accept="image/jpeg,image/png,image/webp"
                disabled={!hasHost || uploading}
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (file) void uploadPhoto(file)
                }}
              />
              <button
                type="button"
                disabled={!hasHost || uploading}
                onClick={() => fileInput.current?.click()}
                className="flex w-full flex-col items-center gap-1.5 rounded-xl border border-dashed border-black/20 bg-[#FAF9F6] px-3 py-5 text-center text-xs font-medium enabled:hover:border-black/50"
              >
                <Upload className="h-5 w-5" aria-hidden="true" />
                {!hasHost
                  ? 'Sign in to upload a photo'
                  : uploading
                    ? 'Uploading photo…'
                    : 'Upload from camera roll'}
                <span className="text-[11px] font-normal text-neutral-600">
                  JPG, PNG or WebP · Up to 4 MB
                </span>
              </button>
              <div>
                <label htmlFor="event-cover-url" className="text-xs font-medium">
                  Or paste an image URL
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="event-cover-url"
                    type="url"
                    value={customUrl}
                    disabled={uploading}
                    onChange={(event) => {
                      setCustomUrl(event.target.value)
                      setError('')
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        applyUrl()
                      }
                    }}
                    placeholder="https://…"
                    className="h-10 min-w-0 flex-1 rounded-xl border border-black/15 px-3 text-base sm:text-sm"
                  />
                  <button
                    type="button"
                    disabled={uploading || !customUrl.trim()}
                    onClick={applyUrl}
                    className="h-10 rounded-xl bg-black px-4 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
                  >
                    Use
                  </button>
                </div>
              </div>
              {error && (
                <p role="alert" className="text-xs text-red-700">
                  {error}
                </p>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onCoverChange(getNextShuffledCover(coverImage, category))}
              className="mt-3 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-black/10 text-xs font-medium transition-colors hover:border-black/25"
            >
              <Shuffle aria-hidden="true" className="h-3.5 w-3.5" />
              Shuffle cover
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function SelectedMark() {
  return (
    <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-[#F4EB7A] text-black shadow-sm">
      <Check aria-hidden="true" className="h-3 w-3" strokeWidth={3} />
    </span>
  )
}
