'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import * as Dialog from '@radix-ui/react-dialog'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  CloudOff,
  Link2,
  Mail,
  MapPin,
  Repeat,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { DIRECTORY_CATEGORIES } from '@/lib/directory-constants'
import { DEFAULT_WAIVER_TEXT, formatSgd, type EventGroupBucket } from '@/lib/hosted-events'
import { resolveSgVenueCoordinates } from '@/lib/live-map'
import { getDefaultCoverForCategory, SG_POPULAR_SPOTS, type SgPopularSpot } from '@/lib/sg-spots'
import { validateSessionForm } from '@/lib/session-form'
import { formatSessionTime } from '@/lib/weekly-sessions'
import { toSGDateStr } from '@/lib/event-dates'
import { SessionCover } from './SessionCover'
import { SessionOptions } from './SessionOptions'
import { SessionReview, sessionCapacityLabel } from './SessionReview'

const inputStyle =
  'scroll-mb-24 min-w-0 w-full h-12 rounded-xl border border-black/15 bg-white px-3.5 text-base text-[#131410] shadow-[0_1px_1px_#00000003] outline-none transition-colors placeholder:text-[#74756f] focus:border-black focus:ring-1 focus:ring-black aria-invalid:border-red-700 aria-invalid:ring-red-700 sm:text-[15px]'

const labelStyle =
  'mb-1.5 flex items-baseline justify-between gap-1 text-[13px] font-semibold tracking-[-0.01em] text-[#262722]'
const primaryStyle =
  'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full bg-[#F4EB7A] px-5 text-[15px] font-semibold tracking-[-0.015em] text-black transition-colors hover:bg-[#EDE264] disabled:cursor-wait disabled:opacity-60'

function coverDate(date: string, start: string, end: string) {
  const day = new Date(date + 'T00:00:00+08:00')
  const dateLabel = Number.isFinite(day.getTime())
    ? new Intl.DateTimeFormat('en-SG', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: 'Asia/Singapore',
      }).format(day)
    : ''
  return [dateLabel, start && formatSessionTime(start, end)].filter(Boolean).join(' · ')
}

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
  templateId?: string
  autoPublish?: boolean
  publishId?: string
  /** Only present for a signed-in organiser starting from setup. */
  setup?: { clubSlug: string; claimPending: boolean }
  /** Ignore and clear any locally saved draft (used by "Start fresh"). */
  freshStart?: boolean
  /** A specific repeat is isolated from the default most-recent-session prefill. */
  prefillFrom?: { title: string; repeatId?: string }
}

export interface SavedDraftPayload {
  /** Local reference for the exact session reviewed before requesting a publish link. */
  publishId?: string
  /** Only used in local storage to distinguish a resumed template from a new one. */
  templateId?: string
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
  templateId,
  autoPublish = false,
  publishId,
  freshStart = false,
  setup,
  prefillFrom,
}: LumaEventComposerProps) {
  const router = useRouter()
  const repeatId = prefillFrom?.repeatId
  // Keep an unrelated draft intact, including when a first session is published.
  // Separate pending and approved drafts so a reload never silently switches affiliation.
  const draftStorageKey = repeatId
    ? `${DRAFT_STORAGE_KEY}:repeat:${JSON.stringify([host?.id, repeatId, initialValues.communitySlug])}`
    : setup && host
      ? `${DRAFT_STORAGE_KEY}:setup:${JSON.stringify([host.id, setup.clubSlug, initialValues.communitySlug, templateId])}`
      : DRAFT_STORAGE_KEY
  const [draftState, setDraftState] = useState<
    { status: 'ready'; restored?: boolean } | { status: 'conflict'; title: string } | null
  >(null)

  const [draft, setDraft] = useState<SavedDraftPayload>(() => ({
    templateId,
    title: initialValues.title,
    description: initialValues.description,
    category: initialValues.category,
    communitySlug: initialValues.communitySlug,
    date: initialValues.date,
    startTime: initialValues.startTime,
    endTime: initialValues.endTime,
    locationName: initialValues.locationName,
    locationUrl: initialValues.locationUrl,
    routeUrl: initialValues.routeUrl ?? '',
    latitude: initialValues.latitude,
    longitude: initialValues.longitude,
    coverImage: initialValues.coverImage || getDefaultCoverForCategory(initialValues.category),
    listedOnMap: initialValues.listedOnMap,
    sweatTags: initialValues.sweatTags,
    paceOrLevel: initialValues.paceOrLevel,
    wetWeatherPlan: initialValues.wetWeatherPlan,
    soloFriendly: initialValues.soloFriendly,
    requireEmergencyContact: initialValues.requireEmergencyContact ?? false,
    cancelCutoffHours: initialValues.cancelCutoffHours ?? null,
    groupBuckets: initialValues.groupBuckets ?? [],
    repeatWeeks: 1,
    capacity: initialValues.capacity,
    priceDollars: initialValues.priceDollars,
    waiverText: initialValues.waiverText || DEFAULT_WAIVER_TEXT,
  }))
  const [status, setStatus] = useState(initialValues.status ?? 'PUBLISHED')
  const [customCoverPicked, setCustomCoverPicked] = useState(
    Boolean(
      initialValues.coverImage &&
      initialValues.coverImage !== getDefaultCoverForCategory(initialValues.category) &&
      !templateId,
    ),
  )
  const [reviewing, setReviewing] = useState(false)
  const [saveState, setSaveState] = useState<'empty' | 'saved' | 'unavailable'>('empty')
  const [invalid, setInvalid] = useState<ReturnType<typeof validateSessionForm>>(null)
  const [uploadingCover, setUploadingCover] = useState(false)
  const [showSpotList, setShowSpotList] = useState(false)
  const [suggestAbove, setSuggestAbove] = useState(false)
  const [spotIndex, setSpotIndex] = useState(-1)
  const [showLinks, setShowLinks] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const emailButtonRef = useRef<HTMLButtonElement>(null)
  const errorRef = useRef<HTMLDivElement>(null)
  const {
    title,
    category,
    date,
    startTime,
    endTime,
    locationName,
    locationUrl,
    routeUrl,
    coverImage,
    listedOnMap,
    repeatWeeks,
    groupBuckets,
    capacity,
    priceDollars,
  } = draft
  const q = locationName.trim().toLowerCase()
  const filteredSpots = SG_POPULAR_SPOTS.filter(
    (spot) =>
      !q || [spot.name, spot.area, spot.mrt].some((label) => label.toLowerCase().includes(q)),
  ).slice(0, 8)
  const spotListVisible = showSpotList && filteredSpots.length > 0
  const capacityLabel = sessionCapacityLabel(capacity, groupBuckets)
  const priceLabel = formatSgd(Math.round(Number(priceDollars) * 100))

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
  const hydratedDraftRef = useRef(false)

  function update(changes: Partial<SavedDraftPayload>) {
    setDraft((current) => ({ ...current, ...changes, publishId: undefined }))
    setAuthSentEmail(null)
    setDevLoginUrl(null)
    setInvalid(null)
    setError(null)
  }

  function selectSpot(spot: SgPopularSpot) {
    update({
      locationName: spot.name,
      locationUrl: spot.googleMapsUrl,
      latitude: spot.latitude,
      longitude: spot.longitude,
    })
    setShowSpotList(false)
    setSpotIndex(-1)
  }

  function field(id: string) {
    return {
      id,
      'aria-invalid': invalid?.field === id || undefined,
      'aria-describedby': invalid?.field === id ? 'session-error' : undefined,
    }
  }

  function fieldError(...ids: string[]) {
    return invalid && ids.includes(invalid.field) ? (
      <p id="session-error" role="alert" className="mt-1.5 text-sm font-medium text-red-800">
        {invalid.message}
      </p>
    ) : null
  }

  function showIssue(issue: NonNullable<ReturnType<typeof validateSessionForm>>) {
    setReviewing(false)
    setInvalid(issue)
    if (['event-location-url', 'event-route-url'].includes(issue.field)) setShowLinks(true)
  }

  useEffect(() => {
    if (!invalid && !error) return
    const timer = window.setTimeout(() => {
      const target = invalid
        ? (document.getElementById(invalid.field) ?? document.getElementById('event-cover'))
        : errorRef.current
      target?.focus({ preventScroll: true })
      target?.scrollIntoView?.({ block: 'center' })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [invalid, error])

  function switchStep(review: boolean) {
    setError(null)
    setInvalid(null)
    setReviewing(review)
    setShowSpotList(false)
    headingRef.current?.focus({ preventScroll: true })
    document.documentElement.scrollTop = 0
  }

  const buildPayload = useCallback(
    (v: SavedDraftPayload) => {
      const cleanBuckets = v.groupBuckets.map(({ label, capacity }) => ({
        label: label.trim(),
        capacity,
      }))
      // The edit endpoint keeps existing optional values when the key is missing.
      const optionalText = (value: string) => value.trim() || (mode === 'edit' ? '' : undefined)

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
        routeUrl: optionalText(v.routeUrl),
        latitude: coords.latitude,
        longitude: coords.longitude,
        coverImage: v.coverImage || getDefaultCoverForCategory(v.category),
        listedOnMap: v.listedOnMap,
        sweatTags: v.sweatTags,
        paceOrLevel: optionalText(v.paceOrLevel),
        wetWeatherPlan: optionalText(v.wetWeatherPlan),
        soloFriendly: v.soloFriendly,
        requireEmergencyContact: v.requireEmergencyContact,
        cancelCutoffHours: v.cancelCutoffHours,
        groupBuckets: cleanBuckets,
        ...(mode === 'create' ? { repeatWeeks: v.repeatWeeks } : { status }),
        capacity: cleanBuckets.length ? null : numericCapacity,
        priceDollars: numericPrice,
        waiverText: v.waiverText.trim() || DEFAULT_WAIVER_TEXT,
      }
    },
    [mode, status],
  )

  const submitToApi = useCallback(
    async (session: SavedDraftPayload) => {
      const payload = buildPayload(session)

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
          try {
            window.localStorage.removeItem(draftStorageKey)
          } catch {
            // The server already accepted the session. Never retry a successful publish.
          }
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
    [buildPayload, draftStorageKey, initialValues.id, mode, router],
  )
  // Restore before autosaving so a new template cannot overwrite a different draft.
  useEffect(() => {
    if (mode !== 'create' || hydratedDraftRef.current) return
    hydratedDraftRef.current = true
    setDraftState({ status: 'ready' })
    try {
      if (freshStart) {
        window.localStorage.removeItem(draftStorageKey)
        // Refreshing after a fresh start should restore the new draft.
        if (window.location.search.includes('fresh=1'))
          window.history.replaceState(null, '', '/host/new')
        return
      }
      const raw = window.localStorage.getItem(draftStorageKey)
      if (!raw) {
        if (autoPublish && host)
          setError(
            'Your draft is saved in the browser you used to create it. Open your email link there to publish.',
          )
        return
      }
      const stored = JSON.parse(raw) as Partial<SavedDraftPayload>
      if (!stored?.title?.trim() && !stored?.locationName?.trim() && !stored?.description?.trim())
        return
      if (templateId && stored.templateId !== templateId) {
        setDraftState({
          status: 'conflict',
          title: stored.title?.trim() || stored.locationName?.trim() || 'Untitled session',
        })
        return
      }

      // Keep explicit empty strings when a returning host cleared a prefilled field.
      const restored = { ...draft, ...stored }
      setDraft(restored)
      setDraftState({ status: 'ready', restored: true })
      setCustomCoverPicked(restored.coverImage !== getDefaultCoverForCategory(restored.category))
      if (autoPublish && host) {
        // A new draft or an edit after review must never publish through an older email link.
        if (stored.publishId !== publishId) {
          setError(
            'Your draft has changed since you requested this link. Review the current details before publishing.',
          )
          return
        }
        const issue = validateSessionForm(restored)
        if (issue) {
          showIssue(issue)
          return
        }
        setAutoPublishing(true)
        void submitToApi(restored).finally(() => setAutoPublishing(false))
      }
    } catch {
      // A corrupt or unavailable draft should never prevent the host from starting.
      setSaveState('unavailable')
    }
  }, [
    autoPublish,
    draft,
    draftStorageKey,
    freshStart,
    host,
    mode,
    publishId,
    submitToApi,
    templateId,
  ])

  useEffect(() => {
    if (mode !== 'create' || draftState?.status !== 'ready') return
    try {
      if (!draft.title.trim() && !draft.locationName.trim() && !draft.description.trim()) {
        window.localStorage.removeItem(draftStorageKey)
        setSaveState('empty')
        return
      }
      window.localStorage.setItem(draftStorageKey, JSON.stringify(draft))
      setSaveState('saved')
    } catch {
      setSaveState('unavailable')
    }
  }, [draft, draftState, draftStorageKey, mode])

  const setupClub =
    (setup || repeatId) && communities.find((club) => club.slug === draft.communitySlug)
  const unavailableClub = (setup || repeatId) && draft.communitySlug && !setupClub

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (reviewing || submitting || uploadingCover) return
    setError(null)
    const issue = validateSessionForm(draft, Date.now(), mode)
    if (issue) {
      showIssue(issue)
      return
    }
    if (unavailableClub) {
      showIssue({
        field: 'event-community',
        message: 'Choose an approved club or select Standalone session to continue.',
      })
      return
    }
    if (mode === 'edit') void submitToApi(draft)
    else switchStep(true)
  }

  function confirmPublish() {
    if (submitting || !reviewing) return
    const issue = validateSessionForm(draft)
    if (issue) {
      showIssue(issue)
      return
    }
    if (host) {
      void submitToApi(draft)
      return
    }
    // The email link needs this exact draft on the same device and browser.
    try {
      window.localStorage.setItem(draftStorageKey, JSON.stringify(draft))
      setSaveState('saved')
      setError(null)
      setShowAuthModal(true)
    } catch {
      setSaveState('unavailable')
      setError(
        'Allow this browser to save your draft before continuing with email. Your details are still here.',
      )
    }
  }

  async function handleSendPublishMagicLink(e: React.FormEvent) {
    e.preventDefault()
    setAuthError(null)
    if (!authEmail.trim()) {
      setAuthError('Enter your email to publish and manage your roster.')
      return
    }

    const issue = validateSessionForm(draft)
    if (issue) {
      setShowAuthModal(false)
      showIssue(issue)
      return
    }
    const reviewId = crypto.randomUUID()
    const reviewed = { ...draft, publishId: reviewId }
    try {
      window.localStorage.setItem(draftStorageKey, JSON.stringify(reviewed))
      setDraft(reviewed)
    } catch {
      setAuthError('This browser could not save your session. Allow local storage and try again.')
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
          next: `/host/new?autopublish=1&draft=${reviewId}`,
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

  if (draftState?.status === 'conflict') {
    return (
      <section
        aria-labelledby="saved-draft-heading"
        className="mx-auto max-w-lg rounded-3xl border border-black/10 bg-white p-6 sm:p-8"
      >
        <h1 id="saved-draft-heading" className="text-2xl font-semibold tracking-tight">
          You have a saved draft
        </h1>
        <p className="mt-3 break-words text-sm leading-relaxed text-[#525252]">
          Resume <strong>“{draftState.title}”</strong> or replace it with the template{' '}
          <strong>“{initialValues.title}”</strong>. Replacing it will discard your saved changes.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => router.replace('/host/new')}
            className="min-h-11 rounded-full bg-[#F4EB7A] px-5 text-sm font-semibold hover:bg-[#EBE063]"
          >
            Resume draft
          </button>
          <button
            type="button"
            onClick={() => setDraftState({ status: 'ready' })}
            className="min-h-11 rounded-full border border-black/20 px-5 text-sm font-medium hover:bg-black/5"
          >
            Replace draft
          </button>
        </div>
      </section>
    )
  }

  const isCreate = mode === 'create'
  const busy = submitting || uploadingCover || autoPublishing || (isCreate && !draftState)
  const publishLabel = repeatWeeks === 1 ? 'Publish session' : `Publish ${repeatWeeks} sessions`
  const coverError = fieldError('event-cover-url')
  const submitError = error && (
    <div
      ref={errorRef}
      tabIndex={-1}
      role="alert"
      className="mb-3 rounded-xl border border-red-700/20 bg-red-50 px-3.5 py-3 text-sm text-red-900"
    >
      {error}
    </div>
  )

  return (
    <>
      {setup && (
        <p
          role="status"
          className="mb-3 flex items-center gap-2 text-[13px] leading-snug text-[#52534D] [overflow-wrap:anywhere] sm:mb-4 sm:text-sm"
        >
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#F4EB7A] text-black">
            {draft.communitySlug ? (
              <Link2 className="size-4" aria-hidden />
            ) : (
              <Check className="size-4" aria-hidden />
            )}
          </span>
          {setupClub ? (
            <span>
              Linked to <strong className="font-semibold text-[#11120F]">{setupClub.name}</strong>
            </span>
          ) : unavailableClub ? (
            <span>The club saved in this draft is no longer available.</span>
          ) : (
            <span>
              <strong className="font-semibold text-[#11120F]">Standalone session</strong>
              {setup.claimPending
                ? ' · Your club claim is under review.'
                : setup.clubSlug && !initialValues.communitySlug
                  ? ' · Club linking needs an approved claim.'
                  : null}
            </span>
          )}
        </p>
      )}
      {autoPublishing && (
        <p role="status" className="mb-5 rounded-xl bg-[#F4EB7A]/40 px-4 py-3 text-sm font-medium">
          Signed in. Publishing your session…
        </p>
      )}

      {isCreate && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 sm:mb-6 lg:mb-7">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-[clamp(25px,7vw,32px)] font-semibold leading-[1.12] tracking-[-0.055em] outline-none sm:text-[38px] lg:text-[44px]"
          >
            {reviewing
              ? 'Review your session'
              : repeatId
                ? 'Plan another session'
                : 'Create a session'}
          </h1>
          {reviewing ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => switchStep(false)}
              className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium tracking-tight underline-offset-4 hover:underline"
            >
              <ArrowLeft className="size-4" aria-hidden /> Edit details
            </button>
          ) : (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#60615B] sm:text-sm"
            >
              {saveState === 'saved' ? (
                <>
                  <Check className="size-4" aria-hidden />
                  <span>
                    Draft saved<span className="hidden sm:inline"> on this device</span>
                  </span>
                </>
              ) : saveState === 'unavailable' ? (
                <>
                  <CloudOff className="size-4" aria-hidden /> Draft not saved
                </>
              ) : null}
            </span>
          )}
        </div>
      )}

      {reviewing ? (
        <>
          <SessionReview session={draft} hostName={host?.clubName || host?.name || undefined} />
          <div className="mt-6 border-t border-black/15 pt-5 lg:mt-8">
            {submitError}
            <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-md text-sm leading-relaxed text-[#585953]">
                {!host
                  ? 'Your session goes live when you open the link in your email.'
                  : listedOnMap
                    ? 'Once published, anyone can find this session on the map.'
                    : 'Only guests with your link can find this session.'}
              </p>
              <button
                type="button"
                ref={emailButtonRef}
                onClick={confirmPublish}
                disabled={busy}
                className={`${primaryStyle} shrink-0 sm:px-7`}
              >
                {submitting ? 'Publishing…' : host ? publishLabel : 'Continue with email'}
                <ArrowRight className="size-[18px]" aria-hidden />
              </button>
            </div>
          </div>
        </>
      ) : (
        <form onSubmit={handleFormSubmit} noValidate>
          {isCreate && repeatId && (
            <div className="mb-5 flex items-start gap-2.5 text-[14px] leading-snug text-[#52534D] [overflow-wrap:anywhere] sm:items-center">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#F4EB7A] text-black">
                <Repeat className="size-4" aria-hidden />
              </span>
              <p>
                {draftState?.status === 'ready' && draftState.restored
                  ? 'Your saved draft'
                  : 'New draft'}{' '}
                from <strong className="font-semibold text-[#11120F]">{prefillFrom?.title}</strong>.
                Edit any detail before you publish.
              </p>
            </div>
          )}
          {isCreate &&
            !repeatId &&
            prefillFrom &&
            draftState?.status === 'ready' &&
            !draftState.restored && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/10 bg-white px-4 py-3 text-sm">
                <span>
                  Based on your last session, <strong>“{prefillFrom.title}”</strong>.
                </span>
                <button
                  type="button"
                  onClick={() => router.push('/host/new?fresh=1')}
                  className="font-medium underline underline-offset-4"
                >
                  Start fresh
                </button>
              </div>
            )}
          <div className="grid items-start gap-5 sm:gap-6 lg:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)] lg:gap-x-12 lg:gap-y-5">
            <div className="min-w-0">
              <SessionCover
                coverImage={coverImage}
                title={title}
                category={category}
                dateLabel={coverDate(date, startTime, endTime)}
                priceLabel={priceLabel}
                capacityLabel={capacityLabel}
                locationName={locationName}
                hasHost={Boolean(host)}
                onCoverChange={(src) => {
                  setCustomCoverPicked(true)
                  update({ coverImage: src })
                }}
                onUploadingChange={setUploadingCover}
              />
              {coverError}
            </div>

            <div className="min-w-0 space-y-4">
              <div>
                <label className={labelStyle} htmlFor="event-title">
                  Session name
                </label>
                <input
                  {...field('event-title')}
                  type="text"
                  required
                  maxLength={120}
                  autoComplete="off"
                  placeholder="e.g. Easy Saturday run"
                  value={title}
                  onChange={(e) => update({ title: e.target.value })}
                  className={`${inputStyle} font-medium`}
                />
                {fieldError('event-title')}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <div className="min-w-0">
                  <label htmlFor="event-category" className={labelStyle}>
                    Activity
                  </label>
                  <select
                    {...field('event-category')}
                    value={category}
                    className={`${inputStyle} max-[374px]:px-2 max-[374px]:text-sm`}
                    onChange={(e) => {
                      const category = e.target.value
                      update({
                        category,
                        ...(!customCoverPicked && {
                          coverImage: getDefaultCoverForCategory(category),
                        }),
                      })
                    }}
                  >
                    {!DIRECTORY_CATEGORIES.some((c) => c.slug === category) && (
                      <option value={category}>{category || 'Choose activity'}</option>
                    )}
                    {DIRECTORY_CATEGORIES.map((cat) => (
                      <option key={cat.slug} value={cat.slug}>
                        {cat.shortLabel}
                      </option>
                    ))}
                  </select>
                  {fieldError('event-category')}
                </div>
                <div className="min-w-0">
                  <label htmlFor="event-visibility" className={labelStyle}>
                    Visibility
                  </label>
                  <select
                    id="event-visibility"
                    value={listedOnMap ? 'public' : 'link'}
                    className={`${inputStyle} max-[374px]:px-2 max-[374px]:text-sm`}
                    onChange={(e) => update({ listedOnMap: e.target.value === 'public' })}
                  >
                    <option value="public">Public on map</option>
                    <option value="link">Link only</option>
                  </select>
                </div>
              </div>

              <div className="min-w-0">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2">
                  <label
                    htmlFor="event-date"
                    className="text-[13px] font-semibold tracking-[-0.01em] text-[#262722]"
                  >
                    Date &amp; time <span className="font-normal text-[#62635e]">(SGT)</span>
                  </label>
                  {isCreate && (
                    <div className="relative flex items-center gap-1.5">
                      <Repeat
                        className="pointer-events-none absolute left-0 size-3.5"
                        aria-hidden
                      />
                      <select
                        {...field('event-repeat')}
                        aria-label="Repeat"
                        className="min-h-8 cursor-pointer appearance-none rounded-lg bg-transparent px-[21px] text-[13px] font-medium hover:bg-black/5"
                        value={repeatWeeks}
                        onChange={(e) => update({ repeatWeeks: Number(e.target.value) })}
                      >
                        <option value={1}>Doesn’t repeat</option>
                        {[2, 3, 4].map((n) => (
                          <option key={n} value={n}>
                            Weekly × {n}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="pointer-events-none absolute right-0 size-3.5"
                        aria-hidden
                      />
                    </div>
                  )}
                </div>
                <div className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-[1.2fr_1fr_1fr] sm:gap-3">
                  <div className="col-span-2 min-w-0 sm:col-span-1">
                    <label
                      htmlFor="event-date"
                      className="mb-1 hidden text-xs font-medium text-[#60615B] sm:block"
                    >
                      Date
                    </label>
                    <input
                      {...field('event-date')}
                      type="date"
                      required
                      min={isCreate ? toSGDateStr(new Date()) : undefined}
                      value={date}
                      className={`${inputStyle} appearance-none text-left [color-scheme:light]`}
                      onChange={(e) => update({ date: e.target.value })}
                    />
                  </div>
                  <div className="min-w-0">
                    <label
                      className="mb-1 block text-xs font-medium text-[#60615B]"
                      htmlFor="event-start"
                    >
                      Start
                    </label>
                    <input
                      {...field('event-start')}
                      type="time"
                      aria-label="Start time"
                      required
                      value={startTime}
                      className={`${inputStyle} appearance-none text-left [color-scheme:light]`}
                      onChange={(e) => update({ startTime: e.target.value })}
                    />
                  </div>
                  <div className="min-w-0">
                    <label
                      className="mb-1 block text-xs font-medium text-[#60615B]"
                      htmlFor="event-end"
                    >
                      End (optional)
                    </label>
                    <input
                      {...field('event-end')}
                      type="time"
                      aria-label="End time (optional)"
                      value={endTime}
                      className={`${inputStyle} appearance-none text-left [color-scheme:light]`}
                      onChange={(e) => update({ endTime: e.target.value })}
                    />
                  </div>
                </div>
                {fieldError('event-date', 'event-start', 'event-end', 'event-repeat')}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="event-location"
                    className="text-[13px] font-semibold tracking-[-0.01em] text-[#262722]"
                  >
                    Meeting spot
                  </label>
                  <button
                    type="button"
                    className="inline-flex min-h-7 items-center gap-1 text-[13px] font-medium text-[#51524d] underline-offset-4 hover:underline"
                    aria-expanded={showLinks}
                    onClick={() => setShowLinks(!showLinks)}
                  >
                    <Link2 className="size-[15px]" aria-hidden /> Map &amp; route{' '}
                    {Boolean(locationUrl || routeUrl) && (
                      <Check className="size-3.5" aria-label="Added" />
                    )}
                  </button>
                </div>
                <div
                  className="relative"
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget)) setShowSpotList(false)
                  }}
                >
                  <MapPin
                    className="pointer-events-none absolute left-3.5 top-[15px] size-[18px] text-[#60615B]"
                    aria-hidden
                  />
                  <input
                    {...field('event-location')}
                    type="text"
                    required
                    maxLength={160}
                    autoComplete="off"
                    role="combobox"
                    placeholder="Venue, area or MRT station"
                    value={locationName}
                    aria-expanded={spotListVisible}
                    aria-autocomplete="list"
                    aria-controls={spotListVisible ? 'spot-suggestions' : undefined}
                    aria-activedescendant={
                      spotListVisible && spotIndex >= 0 ? `spot-${spotIndex}` : undefined
                    }
                    onFocus={(e) => {
                      const anchor = e.currentTarget.getBoundingClientRect()
                      setSuggestAbove(anchor.bottom + 310 > window.innerHeight && anchor.top > 250)
                      setShowSpotList(true)
                      setSpotIndex(-1)
                    }}
                    onClick={() => setShowSpotList(true)}
                    onChange={(e) => {
                      update({
                        locationName: e.target.value,
                        locationUrl: '',
                        latitude: null,
                        longitude: null,
                      })
                      setShowSpotList(true)
                      setSpotIndex(-1)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setShowSpotList(false)
                        setSpotIndex(-1)
                      }
                      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && filteredSpots.length) {
                        e.preventDefault()
                        const n = filteredSpots.length
                        const next =
                          e.key === 'ArrowDown'
                            ? (spotIndex + 1) % n
                            : spotIndex <= 0
                              ? n - 1
                              : spotIndex - 1
                        setShowSpotList(true)
                        setSpotIndex(next)
                        document
                          .getElementById(`spot-${next}`)
                          ?.scrollIntoView?.({ block: 'nearest' })
                      }
                      if (e.key === 'Enter' && spotListVisible) {
                        e.preventDefault()
                        if (filteredSpots[spotIndex]) selectSpot(filteredSpots[spotIndex])
                        else setShowSpotList(false)
                      }
                    }}
                    className={`${inputStyle} pl-10 ${spotListVisible ? 'pr-16' : ''}`}
                  />
                  {spotListVisible && (
                    <>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setShowSpotList(false)}
                        className="absolute right-1 top-1 h-10 px-2.5 text-[13px] font-semibold"
                      >
                        Done
                      </button>
                      <ul
                        id="spot-suggestions"
                        role="listbox"
                        aria-label="Suggested meeting spots"
                        className={`absolute inset-x-0 z-20 max-h-56 overflow-y-auto overscroll-contain rounded-2xl border border-black/10 bg-white p-1.5 shadow-xl ${suggestAbove ? 'bottom-full mb-1.5' : 'top-full mt-1.5'}`}
                      >
                        {filteredSpots.map((spot, i) => (
                          <li
                            key={spot.id}
                            role="option"
                            aria-selected={i === spotIndex}
                            id={`spot-${i}`}
                            className="cursor-pointer rounded-xl px-3 py-2.5 text-sm hover:bg-[#F6F6F0] aria-selected:bg-[#F6F6F0]"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => selectSpot(spot)}
                          >
                            <p className="font-medium">{spot.name}</p>
                            <p className="mt-0.5 text-xs text-[#60615B]">
                              {spot.area} · {spot.mrt}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
                {fieldError('event-location')}
                {showLinks && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="event-location-url" className={labelStyle}>
                        Map link (optional)
                      </label>
                      <input
                        {...field('event-location-url')}
                        type="url"
                        placeholder="https://"
                        className={inputStyle}
                        value={locationUrl}
                        onChange={(e) => update({ locationUrl: e.target.value })}
                      />
                      {fieldError('event-location-url')}
                    </div>
                    <div>
                      <label htmlFor="event-route-url" className={labelStyle}>
                        Route link (optional)
                      </label>
                      <input
                        {...field('event-route-url')}
                        type="url"
                        placeholder="https://"
                        className={inputStyle}
                        value={routeUrl}
                        onChange={(e) => update({ routeUrl: e.target.value })}
                      />
                      {fieldError('event-route-url')}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <div className="min-w-0">
                  <label className={labelStyle} htmlFor="event-price">
                    Price per person
                  </label>
                  <div className="relative">
                    <span
                      aria-hidden
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[15px] text-[#52544E]"
                    >
                      S$
                    </span>
                    <input
                      {...field('event-price')}
                      type="text"
                      inputMode="decimal"
                      placeholder="0"
                      value={priceDollars}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => update({ priceDollars: e.target.value })}
                      className={`${inputStyle} pl-10`}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-[#60615B]">Set to 0 for free</p>
                  {fieldError('event-price')}
                </div>
                <div className="min-w-0">
                  {groupBuckets.length > 0 ? (
                    <>
                      <span className={labelStyle}>Group capacity</span>
                      <button
                        type="button"
                        className={`${inputStyle} text-left`}
                        onClick={() => {
                          const section = document.getElementById('session-groups')
                          if (section?.getAttribute('aria-expanded') === 'false') section.click()
                          requestAnimationFrame(() =>
                            document.getElementById('event-group-label-0')?.focus(),
                          )
                        }}
                      >
                        {capacityLabel}
                      </button>
                      <p className="mt-1.5 text-xs text-[#60615B]">
                        Edit {groupBuckets.length} {groupBuckets.length === 1 ? 'group' : 'groups'}
                      </p>
                    </>
                  ) : (
                    <>
                      <label className={labelStyle} htmlFor="event-capacity">
                        Spots
                      </label>
                      <input
                        {...field('event-capacity')}
                        type="text"
                        inputMode="numeric"
                        placeholder="Unlimited"
                        value={capacity}
                        onChange={(e) => update({ capacity: e.target.value })}
                        className={inputStyle}
                      />
                      <p className="mt-1.5 text-xs text-[#60615B]">Blank for unlimited</p>
                      {fieldError('event-capacity')}
                    </>
                  )}
                </div>
              </div>
              {mode === 'edit' && (
                <div>
                  <label htmlFor="session-status" className={labelStyle}>
                    Session status
                  </label>
                  <select
                    id="session-status"
                    className={inputStyle}
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value === 'CANCELLED' ? 'CANCELLED' : 'PUBLISHED')
                    }
                  >
                    <option value="PUBLISHED">Live</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                </div>
              )}
            </div>
            <div className="min-w-0">
              <SessionOptions
                draft={draft}
                communities={communities}
                onChange={update}
                issue={invalid}
              />
            </div>
            <div
              className={
                isCreate
                  ? 'sticky bottom-0 z-10 -mx-[5vw] border-t border-black/10 bg-[#FAF9F6] px-[5vw] pb-[max(12px,env(safe-area-inset-bottom))] pt-3 sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:border-0 lg:px-0 lg:py-0'
                  : ''
              }
            >
              {submitError}
              <button type="submit" disabled={busy} className={`${primaryStyle} w-full`}>
                {uploadingCover
                  ? 'Uploading cover…'
                  : isCreate
                    ? 'Review session'
                    : submitting
                      ? 'Saving…'
                      : 'Save changes'}
                <ArrowRight className="size-[18px]" aria-hidden />
              </button>
              {isCreate && (
                <p className="mt-3 hidden text-center text-[13px] text-[#60615B] lg:block">
                  Preview the guest page before publishing.
                </p>
              )}
            </div>
          </div>
        </form>
      )}

      <Dialog.Root
        open={showAuthModal}
        onOpenChange={(open) => {
          if (!authSending) setShowAuthModal(open)
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm" />
          <Dialog.Content
            onCloseAutoFocus={(e) => {
              e.preventDefault()
              emailButtonRef.current?.focus()
            }}
            onOpenAutoFocus={(e) => {
              const input = document.getElementById('publish-email')
              if (input) {
                e.preventDefault()
                input.focus()
              }
            }}
            className="fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl bg-[#FAF9F6] p-6 text-[#0A0A0A] shadow-2xl sm:p-7"
          >
            <Dialog.Close
              aria-label="Close"
              className="absolute right-3 top-3 flex size-11 items-center justify-center rounded-full hover:bg-black/5"
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
            {authSentEmail ? (
              <>
                <CheckCircle2 className="size-8" aria-hidden />
                <Dialog.Title className="mt-4 text-2xl font-semibold tracking-tight">
                  Check your email
                </Dialog.Title>
                <Dialog.Description className="mt-2 text-sm leading-relaxed text-[#525252] [overflow-wrap:anywhere]">
                  We sent a link to <strong>{authSentEmail}</strong>. Open it in this browser on
                  this device to publish{' '}
                  {repeatWeeks === 1 ? 'your session' : `all ${repeatWeeks} sessions`}.
                </Dialog.Description>
                {devLoginUrl && (
                  <a href={devLoginUrl} className="mt-4 block text-sm font-medium underline">
                    Open local sign-in link
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setAuthSentEmail(null)
                    setDevLoginUrl(null)
                  }}
                  className="mt-5 text-sm font-medium underline underline-offset-4"
                >
                  Use another email
                </button>
              </>
            ) : (
              <form onSubmit={handleSendPublishMagicLink}>
                <Dialog.Title className="pr-7 text-2xl font-semibold tracking-[-0.04em]">
                  Publish by email
                </Dialog.Title>
                <Dialog.Description className="mt-2 text-sm leading-relaxed text-[#525252]">
                  We’ll send you a sign-in link. Open it in this browser on this device to publish{' '}
                  {repeatWeeks === 1 ? 'your session' : `all ${repeatWeeks} sessions`} and manage
                  sign-ups.
                </Dialog.Description>
                {authError && (
                  <div role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-900">
                    {authError}
                  </div>
                )}
                <div className="mt-5">
                  <label htmlFor="publish-email" className={labelStyle}>
                    Email address
                  </label>
                  <input
                    id="publish-email"
                    maxLength={160}
                    type="email"
                    autoComplete="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={inputStyle}
                  />
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="publish-name" className={labelStyle}>
                      Name (optional)
                    </label>
                    <input
                      id="publish-name"
                      maxLength={100}
                      autoComplete="name"
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      className={inputStyle}
                    />
                  </div>
                  <div>
                    <label htmlFor="publish-club" className={labelStyle}>
                      Club (optional)
                    </label>
                    <input
                      id="publish-club"
                      maxLength={120}
                      autoComplete="organization"
                      value={authClub}
                      onChange={(e) => setAuthClub(e.target.value)}
                      className={inputStyle}
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={authSending}
                  className={`${primaryStyle} mt-6 w-full`}
                >
                  <Mail className="size-4" aria-hidden />{' '}
                  {authSending ? 'Sending…' : 'Send publish link'}
                </button>
              </form>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  )
}
