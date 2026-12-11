'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudRain,
  Globe,
  Image as ImageIcon,
  Layers,
  Mail,
  MapPin,
  Palette,
  Plus,
  Repeat,
  Route,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Ticket,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import { DIRECTORY_CATEGORIES, getCategoryLabel } from '@/lib/directory-constants'
import {
  DEFAULT_GROUP_TEMPLATES,
  DEFAULT_WAIVER_TEXT,
  formatSgd,
  type EventGroupBucket,
} from '@/lib/hosted-events'
import { resolveSgVenueCoordinates } from '@/lib/live-map'
import {
  POSTER_FONT_OPTIONS,
  POSTER_THEMES,
  encodePosterCover,
  getNextShuffledCover,
  isPosterCover,
  parsePosterCover,
  type PosterFontStyle,
} from '@/lib/poster-studio'
import {
  CURATED_COVER_PRESETS,
  PACE_LEVEL_PRESETS,
  SG_POPULAR_SPOTS,
  SWEAT_LOGISTICS_CHIPS,
  WET_WEATHER_PRESETS,
  getDefaultCoverForCategory,
  type SgPopularSpot,
} from '@/lib/sg-spots'

const DRAFT_STORAGE_KEY = 'sb_host_draft_v1'

export interface ComposerCommunityOption {
  slug: string
  name: string
}

export interface ComposerHostInfo {
  id: string
  email: string
  name: string | null
  clubName: string | null
}

export interface ComposerInitialValues {
  id?: string
  slug?: string
  title: string
  description: string
  category: string
  communitySlug: string
  date: string
  startTime: string
  endTime: string
  locationName: string
  locationUrl: string
  routeUrl?: string
  latitude: number | null
  longitude: number | null
  coverImage: string
  listedOnMap: boolean
  sweatTags: string[]
  paceOrLevel: string
  wetWeatherPlan: string
  soloFriendly: boolean
  requireEmergencyContact?: boolean
  cancelCutoffHours?: number | null
  groupBuckets?: EventGroupBucket[]
  capacity: string
  priceDollars: string
  waiverText: string
  status?: 'PUBLISHED' | 'CANCELLED'
}

interface LumaEventComposerProps {
  mode: 'create' | 'edit'
  host: ComposerHostInfo | null
  communities: ComposerCommunityOption[]
  initialValues: ComposerInitialValues
  autoPublish?: boolean
}

interface SavedDraftPayload {
  title: string
  description: string
  category: string
  communitySlug: string
  date: string
  startTime: string
  endTime: string
  locationName: string
  locationUrl: string
  routeUrl: string
  latitude: number | null
  longitude: number | null
  coverImage: string
  listedOnMap: boolean
  sweatTags: string[]
  paceOrLevel: string
  wetWeatherPlan: string
  soloFriendly: boolean
  requireEmergencyContact: boolean
  cancelCutoffHours: number | null
  groupBuckets: EventGroupBucket[]
  repeatWeeks: number
  capacity: string
  priceDollars: string
  waiverText: string
}

export function LumaEventComposer({
  mode,
  host,
  communities,
  initialValues,
  autoPublish = false,
}: LumaEventComposerProps) {
  const router = useRouter()

  const [title, setTitle] = useState(initialValues.title)
  const [category, setCategory] = useState(initialValues.category)
  const [date, setDate] = useState(initialValues.date)
  const [startTime, setStartTime] = useState(initialValues.startTime)
  const [endTime, setEndTime] = useState(initialValues.endTime)
  const [repeatWeeks, setRepeatWeeks] = useState(1)
  const [locationName, setLocationName] = useState(initialValues.locationName)
  const [locationUrl, setLocationUrl] = useState(initialValues.locationUrl)
  const [routeUrl, setRouteUrl] = useState(initialValues.routeUrl ?? '')
  const [latitude, setLatitude] = useState<number | null>(initialValues.latitude)
  const [longitude, setLongitude] = useState<number | null>(initialValues.longitude)
  const [coverImage, setCoverImage] = useState(
    initialValues.coverImage || getDefaultCoverForCategory(initialValues.category),
  )
  const [customCoverPicked, setCustomCoverPicked] = useState(Boolean(initialValues.coverImage))
  const [listedOnMap, setListedOnMap] = useState(initialValues.listedOnMap)
  const [sweatTags, setSweatTags] = useState<string[]>(initialValues.sweatTags)
  const [paceOrLevel, setPaceOrLevel] = useState(initialValues.paceOrLevel)
  const [wetWeatherPlan, setWetWeatherPlan] = useState(initialValues.wetWeatherPlan)
  const [soloFriendly, setSoloFriendly] = useState(initialValues.soloFriendly)
  const [requireEmergencyContact, setRequireEmergencyContact] = useState(
    Boolean(initialValues.requireEmergencyContact),
  )
  const [cancelCutoffHours, setCancelCutoffHours] = useState<number | null>(
    initialValues.cancelCutoffHours ?? null,
  )
  const [groupBuckets, setGroupBuckets] = useState<EventGroupBucket[]>(
    initialValues.groupBuckets ?? [],
  )
  const [capacity, setCapacity] = useState(initialValues.capacity)
  const [priceDollars, setPriceDollars] = useState(initialValues.priceDollars)
  const [description, setDescription] = useState(initialValues.description)
  const [communitySlug, setCommunitySlug] = useState(initialValues.communitySlug)
  const [waiverText, setWaiverText] = useState(initialValues.waiverText || DEFAULT_WAIVER_TEXT)
  const [status, setStatus] = useState<'PUBLISHED' | 'CANCELLED'>(
    initialValues.status ?? 'PUBLISHED',
  )

  // UI toggles for Luma-style clean progressive disclosure
  const [showCoverPicker, setShowCoverPicker] = useState(false)
  const [coverStudioTab, setCoverStudioTab] = useState<'posters' | 'photos' | 'upload'>('posters')
  const [uploadingCover, setUploadingCover] = useState(false)
  const [customCoverInput, setCustomCoverInput] = useState('')
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [showSpotList, setShowSpotList] = useState(false)
  const [showLocationUrl, setShowLocationUrl] = useState(Boolean(initialValues.locationUrl))
  const [showRouteUrl, setShowRouteUrl] = useState(Boolean(initialValues.routeUrl))
  const [editingPrice, setEditingPrice] = useState(Number(initialValues.priceDollars) > 0)
  const [editingCapacity, setEditingCapacity] = useState(false)
  const [showGroupsEditor, setShowGroupsEditor] = useState(
    (initialValues.groupBuckets?.length ?? 0) > 0,
  )
  const [showWaiverEditor, setShowWaiverEditor] = useState(false)
  const [showCommunityPicker, setShowCommunityPicker] = useState(
    Boolean(initialValues.communitySlug),
  )

  // Publish & zero-wall inline auth modal state
  const [submitting, setSubmitting] = useState(false)
  const [autoPublishing, setAutoPublishing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showAuthModal, setShowAuthModal] = useState(false)
  const [authEmail, setAuthEmail] = useState('')
  const [authName, setAuthName] = useState('')
  const [authClub, setAuthClub] = useState('')
  const [authSending, setAuthSending] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [authSentEmail, setAuthSentEmail] = useState<string | null>(null)
  const [devLoginUrl, setDevLoginUrl] = useState<string | null>(null)

  const autoPublishAttemptedRef = useRef(false)
  const hydratedDraftRef = useRef(false)

  const resolvedCoords = useMemo(() => {
    if (latitude !== null && longitude !== null) {
      return { latitude, longitude, isExact: true }
    }
    if (locationName.trim().length >= 2) {
      const approx = resolveSgVenueCoordinates(locationName, undefined, locationName)
      return { ...approx, isExact: false }
    }
    return { latitude: 1.2806, longitude: 103.8706, isExact: false }
  }, [latitude, longitude, locationName])

  const matchedSpot = useMemo(() => {
    const q = locationName.trim().toLowerCase()
    if (!q) return null
    return SG_POPULAR_SPOTS.find((spot) => spot.name.toLowerCase() === q) ?? null
  }, [locationName])

  const filteredSpots = useMemo(() => {
    const q = locationName.trim().toLowerCase()
    if (!q) return SG_POPULAR_SPOTS.slice(0, 8)
    const matches = SG_POPULAR_SPOTS.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.area.toLowerCase().includes(q) ||
        s.mrt.toLowerCase().includes(q),
    )
    return matches.length > 0 ? matches.slice(0, 8) : SG_POPULAR_SPOTS.slice(0, 6)
  }, [locationName])

  const pacePresets = PACE_LEVEL_PRESETS[category] ?? PACE_LEVEL_PRESETS['social-fitness']
  const parsedPrice = Number(priceDollars)
  const priceCentsPreview = Number.isFinite(parsedPrice) && parsedPrice > 0 ? Math.round(parsedPrice * 100) : 0
  const activePoster = useMemo(() => parsePosterCover(coverImage), [coverImage])
  const previewDateLabel = useMemo(() => {
    if (!date) return startTime || ''
    try {
      const parsed = new Date(`${date}T${startTime || '07:30'}:00+08:00`)
      if (Number.isNaN(parsed.getTime())) return `${date} · ${startTime}`
      const dayPart = new Intl.DateTimeFormat('en-SG', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: 'Asia/Singapore',
      }).format(parsed)
      return startTime ? `${dayPart} · ${startTime}` : dayPart
    } catch {
      return `${date} · ${startTime}`
    }
  }, [date, startTime])

  const buildPayload = useCallback(
    (source?: SavedDraftPayload) => {
      const v = source ?? {
        title,
        description,
        category,
        communitySlug,
        date,
        startTime,
        endTime,
        locationName,
        locationUrl,
        routeUrl,
        latitude,
        longitude,
        coverImage,
        listedOnMap,
        sweatTags,
        paceOrLevel,
        wetWeatherPlan,
        soloFriendly,
        requireEmergencyContact,
        cancelCutoffHours,
        groupBuckets,
        repeatWeeks,
        capacity,
        priceDollars,
        waiverText,
      }

      const cleanBuckets = v.groupBuckets
        .map((b) => ({
          label: b.label.trim().slice(0, 48),
          capacity:
            typeof b.capacity === 'number' && Number.isInteger(b.capacity) && b.capacity > 0
              ? b.capacity
              : null,
        }))
        .filter((b) => b.label.length > 0)

      const numericCapacity = v.capacity.trim() === '' ? null : Number(v.capacity)
      const numericPrice = v.priceDollars.trim() === '' ? 0 : Number(v.priceDollars)
      const coords =
        v.latitude !== null && v.longitude !== null
          ? { latitude: v.latitude, longitude: v.longitude }
          : v.locationName.trim()
            ? resolveSgVenueCoordinates(v.locationName, undefined, v.locationName)
            : { latitude: null, longitude: null }

      return {
        title: v.title.trim(),
        description: v.description.trim(),
        category: v.category,
        communitySlug: v.communitySlug || undefined,
        date: v.date,
        startTime: v.startTime,
        endTime: v.endTime.trim() || undefined,
        locationName: v.locationName.trim(),
        locationUrl: v.locationUrl.trim() || undefined,
        routeUrl: v.routeUrl.trim() || undefined,
        latitude: coords.latitude,
        longitude: coords.longitude,
        coverImage: v.coverImage || getDefaultCoverForCategory(v.category),
        listedOnMap: v.listedOnMap,
        sweatTags: v.sweatTags,
        paceOrLevel: v.paceOrLevel.trim() || undefined,
        wetWeatherPlan: v.wetWeatherPlan.trim() || undefined,
        soloFriendly: v.soloFriendly,
        requireEmergencyContact: v.requireEmergencyContact,
        cancelCutoffHours: v.cancelCutoffHours,
        groupBuckets: cleanBuckets,
        ...(mode === 'create' ? { repeatWeeks: v.repeatWeeks } : { status }),
        capacity: numericCapacity,
        priceDollars: numericPrice,
        waiverText: v.waiverText.trim() || DEFAULT_WAIVER_TEXT,
      }
    },
    [
      title,
      description,
      category,
      communitySlug,
      date,
      startTime,
      endTime,
      locationName,
      locationUrl,
      routeUrl,
      latitude,
      longitude,
      coverImage,
      listedOnMap,
      sweatTags,
      paceOrLevel,
      wetWeatherPlan,
      soloFriendly,
      requireEmergencyContact,
      cancelCutoffHours,
      groupBuckets,
      repeatWeeks,
      capacity,
      priceDollars,
      waiverText,
      mode,
      status,
    ],
  )

  const submitToApi = useCallback(
    async (draftOverride?: SavedDraftPayload) => {
      const payload = buildPayload(draftOverride)

      if (!payload.title || payload.title.length < 3 || !payload.locationName || !payload.date || !payload.startTime) {
        setError('Add an event name, date, start time, and meeting spot to publish.')
        return false
      }

      if (
        payload.capacity !== null &&
        (!Number.isInteger(payload.capacity) || payload.capacity < 1)
      ) {
        setError('Capacity must be a positive whole number, or leave blank for unlimited.')
        return false
      }

      if (!Number.isFinite(payload.priceDollars) || payload.priceDollars < 0) {
        setError('Price must be 0 (Free) or a valid SGD amount.')
        return false
      }

      setSubmitting(true)
      setError(null)
      try {
        const endpoint =
          mode === 'edit' && initialValues.id
            ? `/api/host/events/${initialValues.id}`
            : '/api/host/events'
        const response = await fetch(endpoint, {
          method: mode === 'edit' ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })

        const data = (await response.json()) as {
          ok?: boolean
          error?: string
          rosterUrl?: string
          createdCount?: number
        }

        if (!response.ok || !data.rosterUrl) {
          setError(data.error || 'Could not save event. Please check your details.')
          return false
        }

        if (mode === 'create' && typeof window !== 'undefined') {
          window.localStorage.removeItem(DRAFT_STORAGE_KEY)
        }

        if (mode === 'edit') {
          toast.success('Event updated')
          router.push(data.rosterUrl)
          router.refresh()
        } else {
          toast.success(
            data.createdCount && data.createdCount > 1
              ? `Published ${data.createdCount} weekly sessions!`
              : 'Session published live!',
          )
          router.push(`${data.rosterUrl}?created=1`)
        }
        return true
      } catch {
        setError('Network error while publishing. Please try again.')
        return false
      } finally {
        setSubmitting(false)
      }
    },
    [buildPayload, initialValues.id, mode, router],
  )

  // Restore saved draft in create mode (and auto-publish if returning from magic link)
  useEffect(() => {
    if (mode !== 'create' || typeof window === 'undefined' || hydratedDraftRef.current) return
    hydratedDraftRef.current = true
    try {
      const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY)
      if (!raw) return
      const draft = JSON.parse(raw) as Partial<SavedDraftPayload>
      if (draft.title) setTitle(draft.title)
      if (draft.description) setDescription(draft.description)
      if (draft.category) setCategory(draft.category)
      if (draft.communitySlug) setCommunitySlug(draft.communitySlug)
      if (draft.date) setDate(draft.date)
      if (draft.startTime) setStartTime(draft.startTime)
      if (draft.endTime !== undefined) setEndTime(draft.endTime)
      if (draft.locationName) setLocationName(draft.locationName)
      if (draft.locationUrl) {
        setLocationUrl(draft.locationUrl)
        setShowLocationUrl(true)
      }
      if (draft.routeUrl) {
        setRouteUrl(draft.routeUrl)
        setShowRouteUrl(true)
      }
      if (typeof draft.latitude === 'number') setLatitude(draft.latitude)
      if (typeof draft.longitude === 'number') setLongitude(draft.longitude)
      if (draft.coverImage) {
        setCoverImage(draft.coverImage)
        setCustomCoverPicked(true)
      }
      if (typeof draft.listedOnMap === 'boolean') setListedOnMap(draft.listedOnMap)
      if (Array.isArray(draft.sweatTags)) setSweatTags(draft.sweatTags)
      if (draft.paceOrLevel) setPaceOrLevel(draft.paceOrLevel)
      if (draft.wetWeatherPlan) setWetWeatherPlan(draft.wetWeatherPlan)
      if (typeof draft.soloFriendly === 'boolean') setSoloFriendly(draft.soloFriendly)
      if (typeof draft.requireEmergencyContact === 'boolean') {
        setRequireEmergencyContact(draft.requireEmergencyContact)
      }
      if (draft.cancelCutoffHours !== undefined) {
        setCancelCutoffHours(draft.cancelCutoffHours)
      }
      if (Array.isArray(draft.groupBuckets) && draft.groupBuckets.length > 0) {
        setGroupBuckets(draft.groupBuckets)
        setShowGroupsEditor(true)
      }
      if (typeof draft.repeatWeeks === 'number') setRepeatWeeks(draft.repeatWeeks)
      if (draft.capacity !== undefined) setCapacity(draft.capacity)
      if (draft.priceDollars !== undefined) {
        setPriceDollars(draft.priceDollars)
        if (Number(draft.priceDollars) > 0) setEditingPrice(true)
      }
      if (draft.waiverText) setWaiverText(draft.waiverText)

      if (autoPublish && host && !autoPublishAttemptedRef.current && draft.title && draft.locationName) {
        autoPublishAttemptedRef.current = true
        setAutoPublishing(true)
        void submitToApi({
          title: draft.title,
          description: draft.description ?? '',
          category: draft.category ?? 'running',
          communitySlug: draft.communitySlug ?? '',
          date: draft.date ?? initialValues.date,
          startTime: draft.startTime ?? '07:30',
          endTime: draft.endTime ?? '09:00',
          locationName: draft.locationName,
          locationUrl: draft.locationUrl ?? '',
          routeUrl: draft.routeUrl ?? '',
          latitude: draft.latitude ?? null,
          longitude: draft.longitude ?? null,
          coverImage: draft.coverImage ?? getDefaultCoverForCategory(draft.category ?? 'running'),
          listedOnMap: draft.listedOnMap ?? true,
          sweatTags: draft.sweatTags ?? [],
          paceOrLevel: draft.paceOrLevel ?? '',
          wetWeatherPlan: draft.wetWeatherPlan ?? '',
          soloFriendly: draft.soloFriendly ?? true,
          requireEmergencyContact: draft.requireEmergencyContact ?? false,
          cancelCutoffHours: draft.cancelCutoffHours ?? null,
          groupBuckets: draft.groupBuckets ?? [],
          repeatWeeks: draft.repeatWeeks ?? 1,
          capacity: draft.capacity ?? '25',
          priceDollars: draft.priceDollars ?? '0',
          waiverText: draft.waiverText ?? DEFAULT_WAIVER_TEXT,
        }).finally(() => setAutoPublishing(false))
      }
    } catch {
      // Ignore malformed draft
    }
  }, [autoPublish, host, initialValues.date, mode, submitToApi])

  // Auto-save draft locally in create mode
  useEffect(() => {
    if (mode !== 'create' || typeof window === 'undefined') return
    if (!title.trim() && !locationName.trim() && !description.trim()) return
    const draft: SavedDraftPayload = {
      title,
      description,
      category,
      communitySlug,
      date,
      startTime,
      endTime,
      locationName,
      locationUrl,
      routeUrl,
      latitude,
      longitude,
      coverImage,
      listedOnMap,
      sweatTags,
      paceOrLevel,
      wetWeatherPlan,
      soloFriendly,
      requireEmergencyContact,
      cancelCutoffHours,
      groupBuckets,
      repeatWeeks,
      capacity,
      priceDollars,
      waiverText,
    }
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft))
    } catch {
      // Storage full or unavailable
    }
  }, [
    mode,
    title,
    description,
    category,
    communitySlug,
    date,
    startTime,
    endTime,
    locationName,
    locationUrl,
    routeUrl,
    latitude,
    longitude,
    coverImage,
    listedOnMap,
    sweatTags,
    paceOrLevel,
    wetWeatherPlan,
    soloFriendly,
    requireEmergencyContact,
    cancelCutoffHours,
    groupBuckets,
    repeatWeeks,
    capacity,
    priceDollars,
    waiverText,
  ])

  function handleSelectCategory(nextSlug: string) {
    setCategory(nextSlug)
    if (!customCoverPicked) {
      setCoverImage(getDefaultCoverForCategory(nextSlug))
    }
  }

  function handleShuffleCover() {
    const next = getNextShuffledCover(coverImage, category)
    setCoverImage(next)
    setCustomCoverPicked(true)
  }

  function handleSelectPosterTheme(themeId: string, fontOverride?: PosterFontStyle) {
    const nextFont = fontOverride ?? activePoster?.fontStyle
    setCoverImage(encodePosterCover(themeId, nextFont))
    setCustomCoverPicked(true)
  }

  async function handleCoverFileUpload(file: File) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Please upload a JPG, PNG, or WebP photo.')
      return
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error('Photo must be under 4 MB.')
      return
    }

    setUploadingCover(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch('/api/host/upload-cover', {
        method: 'POST',
        body: formData,
      })
      const data = (await res.json()) as { ok?: boolean; url?: string; error?: string }
      if (!res.ok || !data.url) {
        toast.error(data.error || 'Could not upload photo right now.')
        return
      }
      setCoverImage(data.url)
      setCustomCoverPicked(true)
      toast.success('Cover photo uploaded')
    } catch {
      toast.error('Network error while uploading cover photo.')
    } finally {
      setUploadingCover(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  function handleSelectSpot(spot: SgPopularSpot) {
    setLocationName(spot.name)
    setLocationUrl(spot.googleMapsUrl)
    setLatitude(spot.latitude)
    setLongitude(spot.longitude)
    if (!wetWeatherPlan) {
      setWetWeatherPlan('Sheltered backup')
    }
    setShowSpotList(false)
  }

  function toggleSweatTag(tag: string) {
    setSweatTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag].slice(0, 8),
    )
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (!title.trim() || title.trim().length < 3) {
      setError('Give your session a title (at least 3 characters).')
      return
    }
    if (!locationName.trim()) {
      setError('Pick a Singapore meeting spot or enter a venue name.')
      return
    }
    if (!date || !startTime) {
      setError('Please pick a date and start time.')
      return
    }

    // Zero-wall publish: if signed out, pop the Luma-style inline email modal
    if (!host) {
      setShowAuthModal(true)
      return
    }

    await submitToApi()
  }

  async function handleSendPublishMagicLink(e: React.FormEvent) {
    e.preventDefault()
    setAuthError(null)
    if (!authEmail.trim()) {
      setAuthError('Enter your email to publish and manage your roster.')
      return
    }

    setAuthSending(true)
    try {
      const response = await fetch('/api/host/auth/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: authEmail.trim(),
          name: authName.trim() || undefined,
          clubName: authClub.trim() || undefined,
          next: '/host/new?autopublish=1',
        }),
      })
      const data = (await response.json()) as {
        ok?: boolean
        error?: string
        devLoginUrl?: string
      }
      if (!response.ok) {
        setAuthError(data.error || 'Could not send sign-in link right now.')
        return
      }
      setAuthSentEmail(authEmail.trim().toLowerCase())
      if (data.devLoginUrl) {
        setDevLoginUrl(data.devLoginUrl)
      }
    } catch {
      setAuthError('Network error while sending link. Please try again.')
    } finally {
      setAuthSending(false)
    }
  }

  return (
    <>
      {autoPublishing && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950">
          <span className="h-2.5 w-2.5 animate-ping rounded-full bg-emerald-500" />
          Signed in! Publishing your drafted session now…
        </div>
      )}

      <form onSubmit={handleFormSubmit} noValidate>
        {error && (
          <div
            role="alert"
            className="mb-6 rounded-2xl border border-black/20 bg-[#F6F6F5] px-4 py-3 text-sm font-medium text-[#0A0A0A]"
          >
            {error}
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start lg:gap-10">
          {/* LEFT COLUMN: Luma-style Cover Poster & Live Map Preview */}
          <div className="space-y-3.5 lg:sticky lg:top-24">
            <div className="group relative aspect-square w-full overflow-hidden rounded-3xl border border-black/10 bg-[#F6F6F5] shadow-[0_14px_40px_rgba(10,10,10,0.08)]">
              <EventCoverVisual
                coverImage={coverImage}
                title={title.trim() || 'Your session title appears here'}
                category={category}
                subtitle={locationName.trim() || 'Pick a Singapore meeting spot'}
                dateLabel={previewDateLabel}
                badgeLabel={formatSgd(priceCentsPreview)}
                size="poster"
              />

              {/* Photo-only editorial caption overlay (Poster Studio themes render native typography) */}
              {!isPosterCover(coverImage) && (
                <>
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                  <div className="pointer-events-none absolute left-3.5 top-3.5">
                    <span className="rounded-full bg-white/95 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0A0A0A] backdrop-blur">
                      {getCategoryLabel(category)}
                    </span>
                  </div>
                  <div className="pointer-events-none absolute bottom-4 left-4 right-4 text-white">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur">
                        {formatSgd(priceCentsPreview)}
                      </span>
                      {capacity.trim() && (
                        <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-medium backdrop-blur">
                          {capacity} spots
                        </span>
                      )}
                      {soloFriendly && (
                        <span className="rounded-full bg-emerald-400/25 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-100 backdrop-blur">
                          Solo-friendly
                        </span>
                      )}
                    </div>
                    <p className="mt-2 line-clamp-2 text-lg font-semibold leading-snug tracking-tight">
                      {title.trim() || 'Your session title appears here'}
                    </p>
                    <p className="mt-1 truncate text-xs text-white/80">
                      {locationName.trim() || 'Pick a Singapore meeting spot'}
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* 1-Tap Shuffle & Poster Studio Controls (Luma / Partiful Style) */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleShuffleCover}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-2xl border border-black/10 bg-white px-3 text-xs font-semibold text-[#0A0A0A] shadow-xs transition-colors hover:border-black/25 hover:bg-[#FAF9F6]"
              >
                <Shuffle className="h-3.5 w-3.5" />
                Shuffle cover
              </button>
              <button
                type="button"
                onClick={() => setShowCoverPicker((prev) => !prev)}
                className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-semibold transition-colors ${
                  showCoverPicker
                    ? 'bg-[#0A0A0A] text-white'
                    : 'border border-black/10 bg-white text-[#0A0A0A] shadow-xs hover:border-black/25 hover:bg-[#FAF9F6]'
                }`}
              >
                <Palette className="h-3.5 w-3.5" />
                {showCoverPicker ? 'Done styling' : 'Poster studio'}
              </button>
            </div>

            {/* 3-Tab Poster Studio Drawer */}
            {showCoverPicker && (
              <div className="rounded-2xl border border-black/10 bg-white p-3.5 shadow-sm">
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#F6F6F5] p-1">
                  {(
                    [
                      { id: 'posters', label: 'Posters', icon: Palette },
                      { id: 'photos', label: 'SG Photos', icon: ImageIcon },
                      { id: 'upload', label: 'Upload', icon: Upload },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon
                    const active = coverStudioTab === tab.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCoverStudioTab(tab.id)}
                        className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg text-[11px] font-semibold transition-colors ${
                          active
                            ? 'bg-white text-[#0A0A0A] shadow-xs'
                            : 'text-[#525252] hover:text-[#0A0A0A]'
                        }`}
                      >
                        <Icon className="h-3 w-3" />
                        {tab.label}
                      </button>
                    )
                  })}
                </div>

                {coverStudioTab === 'posters' && (
                  <div className="mt-3 space-y-3">
                    <div className="grid grid-cols-4 gap-2">
                      {POSTER_THEMES.map((theme) => {
                        const selected = activePoster?.theme.id === theme.id
                        return (
                          <button
                            key={theme.id}
                            type="button"
                            onClick={() => handleSelectPosterTheme(theme.id)}
                            className={`group/swatch relative flex flex-col items-start gap-1 rounded-xl border p-1.5 text-left transition-all ${
                              selected
                                ? 'border-[#0A0A0A] bg-[#FAF9F6]'
                                : 'border-black/10 hover:border-black/25'
                            }`}
                          >
                            <span
                              className="relative block aspect-square w-full overflow-hidden rounded-lg border border-black/10"
                              style={{ background: theme.swatch }}
                            >
                              {selected && (
                                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#0A0A0A] text-white">
                                  <Check className="h-2.5 w-2.5" />
                                </span>
                              )}
                            </span>
                            <span className="w-full truncate text-[10px] font-medium text-[#404040]">
                              {theme.label}
                            </span>
                          </button>
                        )
                      })}
                    </div>

                    <div className="border-t border-black/5 pt-2.5">
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                        Typography style
                      </p>
                      <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                        {POSTER_FONT_OPTIONS.map((opt) => {
                          const selected = activePoster?.fontStyle === opt.id
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                handleSelectPosterTheme(
                                  activePoster?.theme.id ?? POSTER_THEMES[0].id,
                                  opt.id,
                                )
                              }
                              className={`h-8 rounded-xl border text-[11px] font-semibold transition-colors ${
                                selected
                                  ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                                  : 'border-black/10 bg-[#FAF9F6] text-[#404040] hover:border-black/25'
                              } ${
                                opt.id === 'editorial'
                                  ? 'font-serif italic'
                                  : opt.id === 'mono'
                                    ? 'font-mono uppercase text-[10px]'
                                    : ''
                              }`}
                            >
                              {opt.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {coverStudioTab === 'photos' && (
                  <div className="mt-3">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                      Curated SG sweat covers
                    </p>
                    <div className="mt-2 grid grid-cols-5 gap-2">
                      {CURATED_COVER_PRESETS.map((preset) => {
                        const selected = coverImage === preset.src
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            title={preset.label}
                            onClick={() => {
                              setCoverImage(preset.src)
                              setCustomCoverPicked(true)
                            }}
                            className={`relative aspect-square overflow-hidden rounded-xl border-2 transition-all ${
                              selected
                                ? 'scale-[0.98] border-[#0A0A0A]'
                                : 'border-transparent opacity-80 hover:opacity-100'
                            }`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={preset.src}
                              alt={preset.label}
                              className="h-full w-full object-cover"
                            />
                            {selected && (
                              <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#0A0A0A] text-white">
                                <Check className="h-2.5 w-2.5" />
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {coverStudioTab === 'upload' && (
                  <div className="mt-3 space-y-3">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) void handleCoverFileUpload(file)
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingCover}
                      onClick={() => fileInputRef.current?.click()}
                      className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-black/20 bg-[#FAF9F6] px-4 py-5 text-center transition-colors hover:border-[#0A0A0A] disabled:opacity-60"
                    >
                      <Upload className="h-5 w-5 text-[#0A0A0A]" />
                      <span className="text-xs font-semibold text-[#0A0A0A]">
                        {uploadingCover ? 'Uploading photo…' : 'Upload from camera roll'}
                      </span>
                      <span className="text-[11px] text-[#737373]">
                        JPG, PNG, or WebP · Max 4 MB
                      </span>
                    </button>

                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        value={customCoverInput}
                        onChange={(e) => setCustomCoverInput(e.target.value)}
                        placeholder="Or paste image URL (https://...)"
                        className="h-9 min-w-0 flex-1 rounded-xl border border-black/15 px-2.5 text-xs text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const trimmed = customCoverInput.trim()
                          if (/^https?:\/\//i.test(trimmed)) {
                            setCoverImage(trimmed)
                            setCustomCoverPicked(true)
                            setCustomCoverInput('')
                            toast.success('Cover URL applied')
                          } else {
                            toast.error('Paste a valid https:// image URL')
                          }
                        }}
                        className="h-9 rounded-xl bg-[#0A0A0A] px-3 text-xs font-semibold text-white hover:bg-[#262626]"
                      >
                        Use
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Live Singapore Map Pin Card */}
            <div className="rounded-2xl border border-black/10 bg-[#F6F6F5]/75 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A0A0A]">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      listedOnMap ? 'bg-emerald-500' : 'bg-[#A3A3A3]'
                    }`}
                  />
                  {listedOnMap ? 'Live on Singapore Map' : 'Unlisted (Link only)'}
                </span>
                <span className="font-mono text-[10px] text-[#737373]">
                  {resolvedCoords.latitude.toFixed(4)}°N, {resolvedCoords.longitude.toFixed(4)}°E
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#525252]">
                {listedOnMap
                  ? matchedSpot
                    ? `Pinned at ${matchedSpot.area} (${matchedSpot.mrt}). Wet-weather shelter: ${matchedSpot.shelterNote}.`
                    : 'Your session automatically drops a live interactive pin on the SweatBuddies Singapore homepage map.'
                  : 'Only guests with your direct /e/ link can view and RSVP.'}
              </p>
            </div>
          </div>

          {/* RIGHT COLUMN: Luma-style Seamless Canvas */}
          <div className="space-y-5">
            {/* Category Pill Bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              {DIRECTORY_CATEGORIES.map((cat) => {
                const active = category === cat.slug
                return (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => handleSelectCategory(cat.slug)}
                    className={`h-8 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#0A0A0A] text-white'
                        : 'border border-black/10 bg-[#F6F6F5] text-[#404040] hover:border-black/25 hover:text-[#0A0A0A]'
                    }`}
                  >
                    {cat.label}
                  </button>
                )
              })}
            </div>

            {/* Oversized Borderless Event Name (Luma Signature) */}
            <div>
              <input
                id="event-title"
                type="text"
                required
                placeholder="Event Name — e.g. Saturday Easy 5K + Coffee"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full border-0 border-b border-black/10 bg-transparent pb-3 text-2xl font-semibold tracking-[-0.03em] text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none sm:text-3xl"
              />
            </div>

            {/* Luma Date & Time Capsule + Weekly Repeat */}
            <div className="rounded-2xl border border-black/10 bg-[#F6F6F5]/60 p-4">
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex w-12 items-center gap-1.5 text-xs font-medium text-[#737373]">
                      <Calendar className="h-3.5 w-3.5 text-[#0A0A0A]" />
                      Start
                    </span>
                    <input
                      id="event-date"
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="h-9 rounded-xl border border-black/10 bg-white px-3 text-xs font-semibold text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                    />
                    <input
                      id="event-start"
                      type="time"
                      required
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="h-9 rounded-xl border border-black/10 bg-white px-3 text-xs font-semibold text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex w-12 items-center gap-1.5 pl-5 text-xs font-medium text-[#737373]">
                      End
                    </span>
                    <input
                      id="event-end"
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="h-9 rounded-xl border border-black/10 bg-white px-3 text-xs font-semibold text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                    />
                    <span className="text-[11px] text-[#737373]">Optional end time</span>
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-left sm:min-w-[128px]">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                    <Globe className="h-3 w-3" />
                    GMT+08:00
                  </span>
                  <span className="mt-1 text-xs font-semibold text-[#0A0A0A]">Singapore</span>
                </div>
              </div>

              {mode === 'create' && (
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525252]">
                    <Repeat className="h-3.5 w-3.5 text-[#0A0A0A]" />
                    Weekly cadence
                  </span>
                  <div className="inline-flex rounded-full border border-black/10 bg-white p-0.5">
                    {[
                      { weeks: 1, label: 'One-off' },
                      { weeks: 2, label: 'Weekly × 2' },
                      { weeks: 4, label: 'Weekly × 4' },
                    ].map((opt) => (
                      <button
                        key={opt.weeks}
                        type="button"
                        onClick={() => setRepeatWeeks(opt.weeks)}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                          repeatWeeks === opt.weeks
                            ? 'bg-[#0A0A0A] text-white'
                            : 'text-[#525252] hover:text-[#0A0A0A]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Singapore Spot Picker (Luma Location Row + 1-Tap SG Spots) */}
            <div className="rounded-2xl border border-black/10 bg-[#F6F6F5]/60 p-4">
              <div className="flex items-center gap-2.5">
                <MapPin className="h-4 w-4 shrink-0 text-[#0A0A0A]" />
                <input
                  id="event-location"
                  type="text"
                  required
                  placeholder="Add Singapore meeting spot (or tap a popular spot below)"
                  value={locationName}
                  onFocus={() => setShowSpotList(true)}
                  onChange={(e) => {
                    setLocationName(e.target.value)
                    setLatitude(null)
                    setLongitude(null)
                  }}
                  className="h-9 min-w-0 flex-1 bg-transparent text-sm font-medium text-[#0A0A0A] placeholder:text-[#737373] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowSpotList((prev) => !prev)}
                  className="shrink-0 rounded-full border border-black/10 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#404040] hover:border-[#0A0A0A]"
                >
                  {showSpotList ? 'Hide spots' : 'SG Spots'}
                </button>
              </div>

              {/* 1-tap Singapore popular sweat spots */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(showSpotList ? filteredSpots : SG_POPULAR_SPOTS.slice(0, 5)).map((spot) => {
                  const active = locationName === spot.name
                  return (
                    <button
                      key={spot.id}
                      type="button"
                      onClick={() => handleSelectSpot(spot)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? 'bg-[#0A0A0A] text-white'
                          : 'border border-black/10 bg-white text-[#404040] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
                      }`}
                    >
                      {spot.area} · {spot.name.split('—')[0].trim()}
                    </button>
                  )
                })}
              </div>

              <div className="mt-3 flex flex-col gap-2 border-t border-black/10 pt-2.5">
                {showLocationUrl ? (
                  <input
                    id="event-location-url"
                    type="url"
                    placeholder="Google Maps pin URL (https://maps.google.com/?q=...)"
                    value={locationUrl}
                    onChange={(e) => setLocationUrl(e.target.value)}
                    className="h-9 w-full rounded-xl border border-black/10 bg-white px-3 text-xs text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
                  />
                ) : null}

                {showRouteUrl ? (
                  <div className="flex items-center gap-2 rounded-xl border border-black/10 bg-white px-3 focus-within:border-[#0A0A0A]">
                    <Route className="h-3.5 w-3.5 shrink-0 text-[#525252]" />
                    <input
                      id="event-route-url"
                      type="url"
                      placeholder="Strava / GPX / Route map URL (https://www.strava.com/routes/...)"
                      value={routeUrl}
                      onChange={(e) => setRouteUrl(e.target.value)}
                      className="h-9 min-w-0 flex-1 bg-transparent text-xs text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:outline-none"
                    />
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center gap-3">
                  {!showLocationUrl && (
                    <button
                      type="button"
                      onClick={() => setShowLocationUrl(true)}
                      className="text-[11px] font-semibold text-[#525252] hover:text-[#0A0A0A]"
                    >
                      + Custom Google Maps link
                    </button>
                  )}
                  {!showRouteUrl && (
                    <button
                      type="button"
                      onClick={() => setShowRouteUrl(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#525252] hover:text-[#0A0A0A]"
                    >
                      <Route className="h-3 w-3" />+ Strava / Route link
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Structured Sweat Chips (The SweatBuddies Wedge over Luma) */}
            <div className="rounded-2xl border border-black/10 bg-white p-4 space-y-4">
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                  Sweat Details (1-Tap)
                </p>
                <span className="text-[11px] text-[#737373]">Shown on event page &amp; live map</span>
              </div>

              {/* Pace / Level */}
              <div>
                <label htmlFor="pace-level" className="block text-xs font-semibold text-[#0A0A0A]">
                  Pace or skill level
                </label>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {pacePresets.map((preset) => {
                    const active = paceOrLevel === preset
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPaceOrLevel(active ? '' : preset)}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'bg-[#0A0A0A] text-white'
                            : 'border border-black/10 bg-[#F6F6F5] text-[#404040] hover:border-[#0A0A0A]'
                        }`}
                      >
                        {preset}
                      </button>
                    )
                  })}
                </div>
                <input
                  id="pace-level"
                  type="text"
                  value={paceOrLevel}
                  onChange={(e) => setPaceOrLevel(e.target.value)}
                  placeholder="Or type custom pace/level (e.g. 6:15/km easy 5K)"
                  className="mt-2 h-9 w-full rounded-xl border border-black/10 bg-[#F6F6F5]/50 px-3 text-xs text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
                />
              </div>

              {/* Logistics multi-select chips */}
              <div>
                <span className="block text-xs font-semibold text-[#0A0A0A]">Logistics &amp; vibe</span>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {SWEAT_LOGISTICS_CHIPS.map((chip) => {
                    const active = sweatTags.includes(chip)
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => toggleSweatTag(chip)}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'bg-[#0A0A0A] text-white'
                            : 'border border-black/10 bg-white text-[#404040] hover:border-[#0A0A0A]'
                        }`}
                      >
                        {active ? `✓ ${chip}` : `+ ${chip}`}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Wet-weather plan */}
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A0A0A]">
                  <CloudRain className="h-3.5 w-3.5 text-[#525252]" />
                  SG wet-weather plan
                </span>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {WET_WEATHER_PRESETS.map((plan) => {
                    const active = wetWeatherPlan === plan
                    return (
                      <button
                        key={plan}
                        type="button"
                        onClick={() => setWetWeatherPlan(active ? '' : plan)}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'bg-[#0A0A0A] text-white'
                            : 'border border-black/10 bg-[#F6F6F5] text-[#404040] hover:border-[#0A0A0A]'
                        }`}
                      >
                        {plan}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Description */}
            <div className="rounded-2xl border border-black/10 bg-[#F6F6F5]/60 p-4">
              <label htmlFor="event-description" className="block text-xs font-semibold text-[#0A0A0A]">
                Add description <span className="font-normal text-[#737373]">(optional)</span>
              </label>
              <textarea
                id="event-description"
                rows={3}
                placeholder="Meeting landmark, route notes, post-sweat coffee spot, or what to bring..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-2 w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>

            {/* Luma-Style Event Options Card */}
            <div>
              <p className="mb-2 px-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                Event Options
              </p>
              <div className="divide-y divide-black/10 overflow-hidden rounded-2xl border border-black/10 bg-white">
                {/* Tickets / Price row */}
                <div className="p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2.5 text-sm font-medium text-[#0A0A0A]">
                      <Ticket className="h-4 w-4 text-[#525252]" />
                      Tickets
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingPrice((prev) => !prev)}
                      className="rounded-full bg-[#F6F6F5] px-3 py-1 text-xs font-semibold text-[#0A0A0A] hover:bg-black/10"
                    >
                      {priceCentsPreview > 0
                        ? `${formatSgd(priceCentsPreview)} · Card & PayNow`
                        : 'Free'}
                    </button>
                  </div>
                  {editingPrice && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-black/5 pt-3">
                      <span className="text-xs font-semibold text-[#525252]">SGD S$</span>
                      <input
                        type="number"
                        min={0}
                        max={2000}
                        step="0.50"
                        value={priceDollars}
                        onChange={(e) => setPriceDollars(e.target.value)}
                        className="h-9 w-28 rounded-xl border border-black/15 px-3 text-sm font-semibold text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setPriceDollars('0')}
                        className="rounded-full border border-black/10 px-2.5 py-1 text-[11px] font-semibold text-[#525252] hover:border-[#0A0A0A]"
                      >
                        Set Free
                      </button>
                      <span className="text-[11px] text-[#737373]">
                        Stripe Checkout (Card + PayNow)
                      </span>
                    </div>
                  )}
                </div>

                {/* Capacity + Auto-Waitlist row */}
                <div className="p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2.5 text-sm font-medium text-[#0A0A0A]">
                      <Users className="h-4 w-4 text-[#525252]" />
                      Capacity
                    </span>
                    {groupBuckets.length > 0 ? (
                      <span className="rounded-full bg-[#F6F6F5] px-3 py-1 text-xs font-semibold text-[#525252]">
                        {groupBuckets.every((b) => b.capacity !== null)
                          ? `${groupBuckets.reduce((sum, b) => sum + (b.capacity ?? 0), 0)} spots (${groupBuckets.length} groups)`
                          : `Per-group (${groupBuckets.length} groups)`}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingCapacity((prev) => !prev)}
                        className="rounded-full bg-[#F6F6F5] px-3 py-1 text-xs font-semibold text-[#0A0A0A] hover:bg-black/10"
                      >
                        {capacity.trim() ? `${capacity} spots · Auto-Waitlist` : 'Unlimited'}
                      </button>
                    )}
                  </div>
                  {editingCapacity && groupBuckets.length === 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-black/5 pt-3">
                      <input
                        type="number"
                        min={1}
                        max={5000}
                        placeholder="Unlimited"
                        value={capacity}
                        onChange={(e) => setCapacity(e.target.value)}
                        className="h-9 w-28 rounded-xl border border-black/15 px-3 text-sm font-semibold text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                      />
                      {['12', '20', '30', ''].map((preset) => (
                        <button
                          key={preset || 'unlimited'}
                          type="button"
                          onClick={() => setCapacity(preset)}
                          className="rounded-full border border-black/10 px-2.5 py-1 text-[11px] font-semibold text-[#525252] hover:border-[#0A0A0A]"
                        >
                          {preset || 'Unlimited'}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Pace / Level / Wave Groups (Simplified Fitness Vertical Wedge) */}
                <div className="p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Layers className="h-4 w-4 text-[#525252]" />
                      <div>
                        <p className="text-sm font-medium text-[#0A0A0A]">
                          Pace / Level / Wave groups
                        </p>
                        <p className="text-[11px] text-[#737373]">
                          Optional buckets with per-group spots &amp; auto-waitlist
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (groupBuckets.length === 0) {
                          const starter =
                            DEFAULT_GROUP_TEMPLATES[category] ??
                            DEFAULT_GROUP_TEMPLATES['social-fitness']
                          setGroupBuckets(starter.map((b) => ({ ...b })))
                          setShowGroupsEditor(true)
                        } else {
                          setShowGroupsEditor((prev) => !prev)
                        }
                      }}
                      className="rounded-full bg-[#F6F6F5] px-3 py-1 text-xs font-semibold text-[#0A0A0A] hover:bg-black/10"
                    >
                      {groupBuckets.length > 0 ? `${groupBuckets.length} groups` : 'Single group'}
                    </button>
                  </div>

                  {showGroupsEditor && (
                    <div className="mt-3 space-y-2 border-t border-black/5 pt-3">
                      {groupBuckets.map((bucket, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={48}
                            value={bucket.label}
                            placeholder="Group label (e.g. 5K Chill)"
                            onChange={(e) => {
                              const val = e.target.value
                              setGroupBuckets((prev) =>
                                prev.map((b, i) => (i === idx ? { ...b, label: val } : b)),
                              )
                            }}
                            className="h-9 min-w-0 flex-1 rounded-xl border border-black/15 px-3 text-xs font-medium text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
                          />
                          <input
                            type="number"
                            min={1}
                            max={5000}
                            value={bucket.capacity ?? ''}
                            placeholder="Open"
                            onChange={(e) => {
                              const raw = e.target.value.trim()
                              const cap = raw === '' ? null : Math.max(1, Math.floor(Number(raw)))
                              setGroupBuckets((prev) =>
                                prev.map((b, i) =>
                                  i === idx
                                    ? { ...b, capacity: Number.isFinite(cap) ? cap : null }
                                    : b,
                                ),
                              )
                            }}
                            className="h-9 w-20 rounded-xl border border-black/15 px-2.5 text-xs font-semibold text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
                          />
                          <button
                            type="button"
                            aria-label="Remove group"
                            onClick={() =>
                              setGroupBuckets((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-black/10 text-[#737373] hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        {groupBuckets.length < 6 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setGroupBuckets((prev) => [
                                ...prev,
                                { label: `Group ${prev.length + 1}`, capacity: 15 },
                              ])
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-black/15 px-3 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
                          >
                            <Plus className="h-3 w-3" />
                            Add group
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#737373]">Max 6 groups</span>
                        )}

                        {groupBuckets.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setGroupBuckets([])
                              setShowGroupsEditor(false)
                            }}
                            className="text-[11px] font-medium text-[#737373] underline underline-offset-4 hover:text-[#0A0A0A]"
                          >
                            Back to single group
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Emergency Contact (ICE) toggle */}
                <div className="flex items-center justify-between gap-3 p-3.5">
                  <div className="flex items-center gap-2.5">
                    <ShieldAlert className="h-4 w-4 text-[#525252]" />
                    <div>
                      <p className="text-sm font-medium text-[#0A0A0A]">
                        Require emergency contact
                      </p>
                      <p className="text-[11px] text-[#737373]">
                        Collect ICE name &amp; phone for trail runs, outdoor HIIT &amp; plunges
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={requireEmergencyContact}
                    onClick={() => setRequireEmergencyContact((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      requireEmergencyContact ? 'bg-[#0A0A0A]' : 'bg-black/15'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        requireEmergencyContact ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Cancellation Cutoff row */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                  <div className="flex items-center gap-2.5">
                    <Clock className="h-4 w-4 text-[#525252]" />
                    <div>
                      <p className="text-sm font-medium text-[#0A0A0A]">Cancellation cutoff</p>
                      <p className="text-[11px] text-[#737373]">
                        Lock late paid cancels &amp; display cutoff on event page
                      </p>
                    </div>
                  </div>
                  <div className="inline-flex rounded-full border border-black/10 bg-[#F6F6F5] p-0.5">
                    {[
                      { hrs: null, label: 'Anytime' },
                      { hrs: 6, label: '6h' },
                      { hrs: 12, label: '12h' },
                      { hrs: 24, label: '24h' },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setCancelCutoffHours(opt.hrs)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          cancelCutoffHours === opt.hrs
                            ? 'bg-[#0A0A0A] text-white'
                            : 'text-[#525252] hover:text-[#0A0A0A]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Solo-Friendly toggle */}
                <div className="flex items-center justify-between gap-3 p-3.5">
                  <span className="inline-flex items-center gap-2.5 text-sm font-medium text-[#0A0A0A]">
                    <Sparkles className="h-4 w-4 text-[#525252]" />
                    First-timer / Solo-friendly badge
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={soloFriendly}
                    onClick={() => setSoloFriendly((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      soloFriendly ? 'bg-[#0A0A0A]' : 'bg-black/15'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        soloFriendly ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* List on Live Singapore Map toggle */}
                <div className="flex items-center justify-between gap-3 p-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-4 w-4 items-center justify-center">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          listedOnMap ? 'bg-emerald-500' : 'bg-black/25'
                        }`}
                      />
                    </span>
                    <div>
                      <p className="text-sm font-medium text-[#0A0A0A]">
                        List on Live Singapore Map
                      </p>
                      <p className="text-[11px] text-[#737373]">
                        Free discovery on the SweatBuddies homepage radar
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={listedOnMap}
                    onClick={() => setListedOnMap((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      listedOnMap ? 'bg-emerald-600' : 'bg-black/15'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        listedOnMap ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Liability Waiver row */}
                <div className="p-3.5">
                  <button
                    type="button"
                    onClick={() => setShowWaiverEditor((prev) => !prev)}
                    className="flex w-full items-center justify-between gap-3 text-left"
                  >
                    <span className="inline-flex items-center gap-2.5 text-sm font-medium text-[#0A0A0A]">
                      <ShieldCheck className="h-4 w-4 text-[#525252]" />
                      1-Tap Liability Waiver
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#525252]">
                      Standard SG Outdoor ✓
                      {showWaiverEditor ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </span>
                  </button>
                  {showWaiverEditor && (
                    <textarea
                      rows={4}
                      value={waiverText}
                      onChange={(e) => setWaiverText(e.target.value)}
                      className="mt-3 w-full rounded-xl border border-black/15 bg-[#F6F6F5]/40 p-3 text-xs leading-relaxed text-[#0A0A0A] focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
                    />
                  )}
                </div>

                {/* Optional Club Link */}
                {communities.length > 0 && (
                  <div className="p-3.5">
                    <button
                      type="button"
                      onClick={() => setShowCommunityPicker((prev) => !prev)}
                      className="flex w-full items-center justify-between gap-3 text-left"
                    >
                      <span className="text-sm font-medium text-[#0A0A0A]">
                        Link to existing club
                      </span>
                      <span className="text-xs font-semibold text-[#525252]">
                        {communitySlug
                          ? communities.find((c) => c.slug === communitySlug)?.name ?? communitySlug
                          : 'Standalone'}
                      </span>
                    </button>
                    {showCommunityPicker && (
                      <select
                        value={communitySlug}
                        onChange={(e) => setCommunitySlug(e.target.value)}
                        className="mt-2.5 h-9 w-full rounded-xl border border-black/15 bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                      >
                        <option value="">Standalone (no directory club linked)</option>
                        {communities.map((c) => (
                          <option key={c.slug} value={c.slug}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                {/* Event Status (Edit Mode only) */}
                {mode === 'edit' && (
                  <div className="flex items-center justify-between gap-3 p-3.5">
                    <span className="text-sm font-medium text-[#0A0A0A]">Session status</span>
                    <div className="inline-flex rounded-full border border-black/10 bg-[#F6F6F5] p-0.5">
                      {(['PUBLISHED', 'CANCELLED'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStatus(st)}
                          className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                            status === st
                              ? st === 'CANCELLED'
                                ? 'bg-red-600 text-white'
                                : 'bg-[#0A0A0A] text-white'
                              : 'text-[#525252]'
                          }`}
                        >
                          {st === 'PUBLISHED' ? 'Live' : 'Cancelled'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Primary Publish / Save CTA */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting || autoPublishing}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0A0A0A] px-6 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(10,10,10,0.16)] transition-all hover:bg-[#262626] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting
                  ? mode === 'edit'
                    ? 'Saving changes…'
                    : 'Publishing…'
                  : mode === 'edit'
                    ? 'Save changes'
                    : repeatWeeks > 1
                      ? `Create ${repeatWeeks} Weekly Events`
                      : 'Create Event'}
                <ArrowRight className="h-4 w-4" />
              </button>

              <p className="mt-2.5 text-center text-xs text-[#737373]">
                {host
                  ? `Publishing as ${host.clubName || host.name || host.email} · Instant /e/ link & door roster`
                  : 'No account needed to design — enter your email on the next tap to publish.'}
              </p>
            </div>
          </div>
        </div>
      </form>

      {/* Zero-Wall Inline Publish & Sign-In Modal */}
      {showAuthModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-md rounded-3xl border border-black/10 bg-white p-6 shadow-2xl sm:p-7">
            <button
              type="button"
              onClick={() => setShowAuthModal(false)}
              aria-label="Close"
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#737373] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]"
            >
              <X className="h-4 w-4" />
            </button>

            {authSentEmail ? (
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-xl font-semibold tracking-tight text-[#0A0A0A]">
                  One tap to go live
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#525252]">
                  We saved your draft and sent a 1-tap publish link to{' '}
                  <span className="font-semibold text-[#0A0A0A]">{authSentEmail}</span>. Tap it and
                  your session will publish automatically!
                </p>

                {devLoginUrl && (
                  <div className="mt-4 rounded-xl border border-black/15 bg-[#F6F6F5] p-3.5">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#525252]">
                      Local dev shortcut
                    </p>
                    <a
                      href={devLoginUrl}
                      className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 text-xs font-semibold text-white"
                    >
                      Verify &amp; Publish Now
                      <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setAuthSentEmail(null)
                    setDevLoginUrl(null)
                  }}
                  className="mt-4 text-xs font-semibold text-[#525252] underline underline-offset-4 hover:text-[#0A0A0A]"
                >
                  Use a different email
                </button>
              </div>
            ) : (
              <form onSubmit={handleSendPublishMagicLink} noValidate>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                  Ready to publish
                </p>
                <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-[#0A0A0A]">
                  Where should we send your host roster?
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#525252]">
                  Your draft for <span className="font-semibold text-[#0A0A0A]">{title}</span> is
                  saved. Verify your email once to publish it live and unlock door check-in.
                </p>

                {authError && (
                  <div className="mt-4 rounded-xl border border-black/20 bg-[#F6F6F5] px-3.5 py-2.5 text-xs font-medium text-[#0A0A0A]">
                    {authError}
                  </div>
                )}

                <div className="mt-4 space-y-3">
                  <div>
                    <label htmlFor="publish-email" className="block text-xs font-semibold text-[#0A0A0A]">
                      Email address *
                    </label>
                    <input
                      id="publish-email"
                      type="email"
                      required
                      autoFocus
                      placeholder="you@runclub.sg"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      className="mt-1 h-11 w-full rounded-xl border border-black/15 px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="publish-name" className="block text-xs font-semibold text-[#0A0A0A]">
                        Your name
                      </label>
                      <input
                        id="publish-name"
                        type="text"
                        placeholder="Alex Tan"
                        value={authName}
                        onChange={(e) => setAuthName(e.target.value)}
                        className="mt-1 h-10 w-full rounded-xl border border-black/15 px-3 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="publish-club" className="block text-xs font-semibold text-[#0A0A0A]">
                        Club / Crew name
                      </label>
                      <input
                        id="publish-club"
                        type="text"
                        placeholder="Marina Sunrise Crew"
                        value={authClub}
                        onChange={(e) => setAuthClub(e.target.value)}
                        className="mt-1 h-10 w-full rounded-xl border border-black/15 px-3 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authSending}
                  className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-5 text-sm font-semibold text-white hover:bg-[#262626] disabled:opacity-60"
                >
                  <Mail className="h-4 w-4" />
                  {authSending ? 'Sending magic link…' : 'Send 1-Tap Publish Link'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  )
}
