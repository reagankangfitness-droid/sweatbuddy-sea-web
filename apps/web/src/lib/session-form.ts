import { EVENT_TZ_OFFSET, toSGDateStr } from '@/lib/event-dates'

interface SessionForm {
  title: string
  date: string
  startTime: string
  endTime: string
  locationName: string
  locationUrl: string
  latitude?: number | null
  longitude?: number | null
  routeUrl: string
  capacity: string
  priceDollars: string
  description?: string
  paceOrLevel?: string
  wetWeatherPlan?: string
  waiverText?: string
  coverImage?: string
  category?: string
  communitySlug?: string
  sweatTags?: string[]
  repeatWeeks?: number
  cancelCutoffHours?: number | null
  groupBuckets?: { label: string; capacity: number | null }[]
}

const clockTime = /^([01]\d|2[0-3]):[0-5]\d$/

function webLink(value: string) {
  if (!/^https?:\/\//i.test(value)) return false
  try {
    return Boolean(new URL(value).hostname)
  } catch {
    return false
  }
}

function wholeNumber(value: number, max: number) {
  return Number.isInteger(value) && value >= 1 && value <= max
}

/** Check raw values before the payload drops blank groups or rounds prices. Hosts can edit past sessions. */
export function validateSessionForm(
  draft: SessionForm,
  nowMs = Date.now(),
  mode: 'create' | 'edit' = 'create',
): { field: string; message: string } | null {
  const title = draft.title.trim()
  if (!title) return { field: 'event-title', message: 'Give your session a name.' }
  if (title.length < 3 || title.length > 120) {
    return { field: 'event-title', message: 'Use 3 to 120 characters for your session name.' }
  }

  const date = draft.date.trim()
  const day = new Date(date + 'T00:00:00Z')
  // Date parsing alone normalizes impossible dates such as 31 April.
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(day.getTime()) ||
    day.toISOString().slice(0, 10) !== date
  ) {
    return { field: 'event-date', message: 'Choose a valid session date.' }
  }
  if (mode === 'create' && date < toSGDateStr(new Date(nowMs))) {
    return { field: 'event-date', message: 'Choose today or a later date in Singapore.' }
  }
  const start = draft.startTime.trim()
  const end = draft.endTime.trim()
  if (!clockTime.test(start)) {
    return { field: 'event-start', message: 'Choose a valid start time.' }
  }
  if (mode === 'create' && Date.parse(`${date}T${start}:00${EVENT_TZ_OFFSET}`) <= nowMs) {
    return { field: 'event-start', message: 'Choose a future start time in Singapore.' }
  }
  if (end && (!clockTime.test(end) || end <= start)) {
    return {
      field: 'event-end',
      message: 'Choose an end time after the start on the same day, or leave it blank.',
    }
  }
  if (draft.repeatWeeks != null && !wholeNumber(draft.repeatWeeks, 4)) {
    return { field: 'event-repeat', message: 'Choose between 1 and 4 weekly sessions.' }
  }

  const place = draft.locationName.trim()
  if (!place)
    return { field: 'event-location', message: 'Choose a meeting spot or type the venue name.' }
  if (place.length < 2 || place.length > 160) {
    return {
      field: 'event-location',
      message: 'Enter a meeting spot between 2 and 160 characters.',
    }
  }
  if (
    (draft.latitude != null && !(draft.latitude >= 1.1 && draft.latitude <= 1.5)) ||
    (draft.longitude != null && !(draft.longitude >= 103.5 && draft.longitude <= 104.2))
  ) {
    return { field: 'event-location', message: 'Choose a meeting spot in Singapore.' }
  }
  const locationLink = draft.locationUrl.trim()
  const routeLink = draft.routeUrl.trim()
  if (locationLink && !webLink(locationLink)) {
    return {
      field: 'event-location-url',
      message: 'Use a valid http or https link for the meeting spot.',
    }
  }
  if (routeLink && !webLink(routeLink)) {
    return { field: 'event-route-url', message: 'Use a valid http or https link for the route.' }
  }
  if ((draft.description?.trim().length ?? 0) > 2000) {
    return {
      field: 'event-description',
      message: 'Shorten the description to 2,000 characters or fewer.',
    }
  }

  const price = draft.priceDollars.trim()
  const amount = Number(price)
  if (price && !/^(?:\d+|\d*\.\d{1,2})$/.test(price)) {
    return {
      field: 'event-price',
      message: 'Enter a non-negative price with at most two decimal places.',
    }
  }
  if (amount > 2000 || (amount > 0 && amount < 0.5)) {
    return {
      field: 'event-price',
      message: 'Enter S$0 for free or a price from S$0.50 to S$2,000.',
    }
  }

  // Groups replace the flat capacity. A blank group limit means that group stays open.
  const groups = draft.groupBuckets ?? []
  const capacity = draft.capacity.trim()
  if (
    !groups.length &&
    capacity &&
    (!/^\d+$/.test(capacity) || !wholeNumber(Number(capacity), 5000))
  ) {
    return {
      field: 'event-capacity',
      message: 'Enter 1 to 5,000 spots or leave blank for unlimited spots.',
    }
  }
  const labels = new Set<string>()
  for (const [index, group] of groups.entries()) {
    const field = `event-group-label-${index}`
    const label = group.label.trim().toLowerCase()
    if (index >= 6) return { field, message: 'Use up to 6 groups per session.' }
    if (!label || label.length > 48) {
      return { field, message: 'Give this group a name of up to 48 characters or remove it.' }
    }
    if (labels.has(label)) return { field, message: 'Give each group a different name.' }
    labels.add(label)
    if (group.capacity != null && !wholeNumber(group.capacity, 5000)) {
      return {
        field: `event-group-capacity-${index}`,
        message: 'Enter 1 to 5,000 spots or leave this group open.',
      }
    }
  }
  if ((draft.paceOrLevel?.trim().length ?? 0) > 80) {
    return { field: 'pace-level', message: 'Keep the pace or level to 80 characters or fewer.' }
  }
  if ((draft.wetWeatherPlan?.trim().length ?? 0) > 80) {
    return {
      field: 'event-weather',
      message: 'Keep the wet weather plan to 80 characters or fewer.',
    }
  }
  if ((draft.waiverText?.trim().length ?? 0) > 4000) {
    return { field: 'event-waiver', message: 'Shorten the waiver to 4,000 characters or fewer.' }
  }
  if (draft.cancelCutoffHours != null && !wholeNumber(draft.cancelCutoffHours, 168)) {
    return {
      field: 'event-cutoff',
      message: 'Choose a cancellation cutoff from 1 to 168 hours or allow cancellation anytime.',
    }
  }
  const tags = draft.sweatTags ?? []
  if (tags.length > 8 || tags.some((tag) => !tag.trim() || tag.trim().length > 40)) {
    return { field: 'event-tags', message: 'Choose up to 8 tags with 1 to 40 characters each.' }
  }
  if (draft.category != null && !wholeNumber(draft.category.trim().length, 60)) {
    return { field: 'event-category', message: 'Choose an activity for your session.' }
  }
  if ((draft.communitySlug?.trim().length ?? 0) > 120) {
    return { field: 'event-community', message: 'Choose a listed club or a standalone session.' }
  }
  const cover = draft.coverImage?.trim()
  if (
    cover &&
    (cover.length > 500 ||
      !(
        (cover.startsWith('/images/') && !cover.includes('..')) ||
        cover.startsWith('poster:') ||
        webLink(cover)
      ))
  ) {
    return {
      field: 'event-cover-url',
      message: 'Choose a cover or enter a valid image link of up to 500 characters.',
    }
  }
  return null
}
