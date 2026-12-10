import { fetchPage, ldJson, sgd, sgDateTime, str, type SourceEvent, type SourceListing } from './shared'

type Node = Record<string, unknown>

// Tessera's listing pages load most events in the browser, but its public sitemap lists every
// event page and each page describes itself in structured data. We read the sitemap, pick the
// event addresses that look relevant, and open only those. Their robots.txt allows /e/ pages.
const SITEMAP_URL = 'https://www.yourtessera.com/sitemap.xml'
const MAX_PAGES_PER_RUN = 30

export function tesseraEventUrls(sitemapXml: string): string[] {
  return [...sitemapXml.matchAll(/<loc>(https:\/\/www\.yourtessera\.com\/e\/[^<\s]+)<\/loc>/g)].map((m) => m[1])
}

/** The event described on a Tessera event page, or null if it has none (or is not in Singapore). */
export function parseTesseraEvent(html: string): SourceEvent | null {
  const blocks = ldJson(html).flatMap((block) => {
    const node = block as Node
    return Array.isArray(node['@graph']) ? (node['@graph'] as Node[]) : [node]
  })
  const event = blocks.find((node) => node['@type'] === 'Event')
  if (!event) return null

  const url = str(event.url)
  const title = str(event.name)
  const start = sgDateTime(str(event.startDate))
  if (!url || !title || !start) return null
  if (String(event.eventAttendanceMode ?? '').includes('Online')) return null

  const location = (event.location ?? null) as Node | null
  const address = (location?.address ?? null) as Node | null
  if (address && str(address.addressCountry) !== 'SG') return null

  const organizer = (event.organizer ?? null) as Node | null
  const organizerSlug = str(organizer?.url)?.match(/\/o\/([^/?#]+)/)?.[1] ?? null
  const offers = Array.isArray(event.offers) ? (event.offers as Node[]) : event.offers ? [event.offers as Node] : []
  const prices = offers
    .map((offer) => Number(offer.lowPrice ?? offer.price))
    .filter((price) => Number.isFinite(price))
  const lowest = prices.length ? Math.min(...prices) : null
  const end = sgDateTime(str(event.endDate))

  return {
    source: 'tessera',
    url,
    title,
    eventDate: start.date,
    startTime: start.time,
    endTime: end && end.date === start.date ? end.time : null,
    place: [str(location?.name), str(address?.streetAddress)].filter(Boolean).join(', '),
    priceText: lowest === null ? null : lowest === 0 ? 'Free' : `From ${sgd(lowest)}`,
    hostName: str(organizer?.name),
    hostKey: organizerSlug ? `tessera:${organizerSlug.toLowerCase()}` : null,
    cancelled: String(event.eventStatus ?? '').includes('Cancelled'),
    // One page can cover a run of dates (a weekly series, a month-long pass) without listing them.
    multiDate: Boolean(end && end.date !== start.date),
  }
}

/** Read the Tessera event pages whose address passes `looksRelevant`. */
export async function readTessera(looksRelevant: (slugWords: string) => boolean): Promise<SourceListing> {
  const listing: SourceListing = { source: 'tessera', label: 'yourtessera.com sitemap', events: [], complete: false }
  try {
    const urls = tesseraEventUrls(await fetchPage(SITEMAP_URL)).filter((url) =>
      looksRelevant(decodeURIComponent(url.split('/e/')[1] ?? '').replace(/[-_]+/g, ' ')),
    )
    for (const url of urls.slice(0, MAX_PAGES_PER_RUN)) {
      try {
        const event = parseTesseraEvent(await fetchPage(url))
        if (event) listing.events.push(event)
      } catch {
        // An event page that has been taken down simply drops out.
      }
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
    if (urls.length > MAX_PAGES_PER_RUN) listing.error = `${urls.length} matching pages; read the first ${MAX_PAGES_PER_RUN}`
  } catch (error) {
    listing.error = error instanceof Error ? error.message : String(error)
  }
  return listing
}
