import { nextData, readListing, sgd, sgDateTime, str, walk, type SourceEvent, type SourceListing } from './shared'

type Node = Record<string, unknown>

/**
 * "https://luma.com/singaporesosh" -> "singaporesosh". Personal profile links (luma.com/user/...)
 * return null: those pages do not include the person's events, so there is nothing to read.
 */
export function lumaCalendarFromUrl(url: string | null | undefined): string | null {
  const match = (url ?? '').match(/(?:lu\.ma|luma\.com)\/([A-Za-z0-9_.-]+)\/?(?:[?#].*)?$/)
  if (!match) return null
  const slug = match[1]
  return NOT_A_CALENDAR.has(slug.toLowerCase()) ? null : slug
}

// Luma's own pages, and its city pages, which list every organiser's events in that city.
// A community whose link is "lu.ma/singapore" must never be credited with all of them.
const NOT_A_CALENDAR = new Set([
  'user', 'discover', 'home', 'signin', 'create', 'explore', 'pricing', 'calendar', 'event', 'events',
  'singapore', 'sg', 'kuala-lumpur', 'bangkok', 'jakarta', 'hong-kong', 'tokyo', 'sydney', 'london', 'nyc', 'sf',
])

/** Events embedded in a Luma calendar page or city page. Null if the layout changed. */
export function parseLuma(html: string): SourceEvent[] | null {
  const data = nextData(html)
  if (!data) return null

  let pageCalendar: Node | null = null
  walk(data, (node) => {
    if (!pageCalendar && node.calendar && typeof node.calendar === 'object' && 'upcoming_event_count' in node) {
      pageCalendar = node.calendar as Node
    }
  })

  const events = new Map<string, SourceEvent>()
  walk(data, (wrapper) => {
    const event = wrapper.event as Node | undefined
    if (!event || typeof event !== 'object' || !('start_at' in event)) return
    const slug = str(event.url)
    const title = str(event.name)
    const start = sgDateTime(str(event.start_at))
    if (!slug || !title || !start) return
    if (event.location_type !== 'offline' || event.visibility === 'private') return

    const geo = (event.geo_address_info ?? null) as Node | null
    const inSingapore = geo ? geo.country_code === 'SG' : event.timezone === 'Asia/Singapore'
    if (!inSingapore) return

    const calendar = ((wrapper.calendar as Node | undefined) ?? pageCalendar) as Node | null
    const hosts = Array.isArray(wrapper.hosts) ? (wrapper.hosts as Node[]) : []
    // Events created without a calendar sit on a placeholder one called "Personal".
    const calendarName = str(calendar?.name)
    const hostName = calendarName && calendarName !== 'Personal' ? calendarName : str(hosts[0]?.name)
    const calendarSlug = str(calendar?.slug)

    const ticket = (wrapper.ticket_info ?? null) as Node | null
    const price = (ticket?.price ?? null) as Node | null
    const cents = typeof price?.cents === 'number' ? price.cents : null
    const end = sgDateTime(str(event.end_at))
    const url = `https://luma.com/${slug}`

    events.set(url, {
      source: 'luma',
      url,
      title,
      eventDate: start.date,
      startTime: start.time,
      endTime: end && end.date === start.date ? end.time : null,
      place: str(geo?.address) ?? str(geo?.short_address) ?? '',
      priceText: ticket?.is_free === true ? 'Free' : cents !== null && price?.currency === 'sgd' ? `From ${sgd(cents / 100)}` : null,
      hostName,
      hostKey: calendarSlug ? `luma:${calendarSlug.toLowerCase()}` : null,
      cancelled: false,
      multiDate: false,
    })
  })
  return [...events.values()]
}

export function readLumaCalendar(calendarSlug: string): Promise<SourceListing> {
  const hostKey = `luma:${calendarSlug.toLowerCase()}`
  return readListing(
    { source: 'luma', label: `luma.com/${calendarSlug}`, complete: true, hostKey },
    `https://luma.com/${calendarSlug}`,
    // The page can also carry other organisers' events (a city page, "similar events"); keep only
    // this calendar's. Events with no calendar of their own are the page owner's.
    (html) =>
      parseLuma(html)
        ?.filter((event) => event.hostKey === null || event.hostKey === hostKey)
        .map((event) => ({ ...event, hostKey })) ?? null,
  )
}

export function readLumaSingapore(): Promise<SourceListing> {
  return readListing({ source: 'luma', label: 'luma.com/singapore', complete: false }, 'https://luma.com/singapore', parseLuma)
}
