import { fetchPage, ldJson, readListing, sgd, str, walk, type SourceEvent, type SourceListing } from './shared'

type Node = Record<string, unknown>

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

function serverData(html: string): unknown | null {
  const start = html.indexOf('window.__SERVER_DATA__')
  if (start < 0) return null
  const open = html.indexOf('{', start)
  // The assignment ends at "};" followed by a line break; JSON itself never contains a raw newline.
  const close = html.indexOf('};\n', open)
  if (open < 0 || close < 0) return null
  try {
    return JSON.parse(html.slice(open, close + 1))
  } catch {
    return null
  }
}

/** Events on an Eventbrite search page. Null if the layout changed. */
export function parseEventbrite(html: string): SourceEvent[] | null {
  const data = serverData(html)
  if (!data) return null

  const events = new Map<string, SourceEvent>()
  walk(data, (node) => {
    const url = str(node.url)
    const title = str(node.name)
    const date = str(node.start_date)
    if (!url || !title || !date || !DATE.test(date) || !('start_time' in node)) return
    if (node.is_online_event === true) return
    // Local clock times are only safe to copy when the event is set in Singapore time.
    if (str(node.timezone) !== 'Asia/Singapore') return

    const startTime = str(node.start_time)
    const endTime = str(node.end_time)
    const venue = (node.primary_venue ?? null) as Node | null
    const address = (venue?.address ?? null) as Node | null
    const endDate = str(node.end_date)

    events.set(url, {
      source: 'eventbrite',
      url,
      title,
      eventDate: date,
      startTime: startTime && TIME.test(startTime) ? startTime : null,
      endTime: endTime && TIME.test(endTime) && endDate === date ? endTime : null,
      place: [str(venue?.name), str(address?.address_1)].filter(Boolean).join(', '),
      priceText: null, // search results do not carry a price
      hostName: null, // nor the organiser's name
      hostKey: str(node.primary_organizer_id) ? `eventbrite:${node.primary_organizer_id}` : null,
      cancelled: node.is_cancelled === true,
      multiDate: false,
    })
  })
  return [...events.values()]
}

export function searchEventbrite(keyword: string): Promise<SourceListing> {
  const slug = keyword.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')
  return readListing(
    { source: 'eventbrite', label: `eventbrite search "${keyword}"`, complete: false },
    `https://www.eventbrite.sg/d/singapore--singapore/${slug}/`,
    parseEventbrite,
  )
}

/** Organiser and price from an Eventbrite event page. Search results leave both out. */
export function parseEventbriteDetails(html: string): Pick<SourceEvent, 'hostName' | 'hostKey' | 'priceText'> | null {
  const event = ldJson(html).find((block) => /Event$/.test(String((block as Node)['@type'] ?? ''))) as Node | undefined
  if (!event) return null
  const organizer = (event.organizer ?? null) as Node | null
  const organizerId = str(organizer?.url)?.match(/(\d{6,})\/?$/)?.[1] ?? null
  const offers = Array.isArray(event.offers) ? (event.offers as Node[]) : []
  const low = offers.map((offer) => Number(offer.lowPrice ?? offer.price)).filter((price) => Number.isFinite(price))
  const lowest = low.length ? Math.min(...low) : null
  const currency = str(offers[0]?.priceCurrency)
  return {
    hostName: str(organizer?.name),
    hostKey: organizerId ? `eventbrite:${organizerId}` : null,
    priceText: lowest === null ? null : lowest === 0 ? 'Free' : currency === 'SGD' ? `From ${sgd(lowest)}` : null,
  }
}

/** Fill in the organiser for one search result by opening its event page. Returns the event unchanged on failure. */
export async function withEventbriteDetails(event: SourceEvent): Promise<SourceEvent> {
  try {
    const details = parseEventbriteDetails(await fetchPage(event.url))
    return details ? { ...event, ...details, hostKey: details.hostKey ?? event.hostKey } : event
  } catch {
    return event
  }
}
