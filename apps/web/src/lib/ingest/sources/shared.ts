// Shared shapes and helpers for the ticketing-platform readers (Meetup, Eventbrite, Luma, Tessera).
// These platforms publish structured event data in their public pages, so no AI is involved.

export type SourceName = 'meetup' | 'eventbrite' | 'luma' | 'tessera'

export interface SourceEvent {
  source: SourceName
  url: string // the event's own page; also its identity
  title: string
  eventDate: string // YYYY-MM-DD, Singapore
  startTime: string | null // HH:MM, Singapore
  endTime: string | null
  place: string
  priceText: string | null // "Free", "From S$5"
  hostName: string | null
  hostKey: string | null // "meetup:fitfamsingapore", used to match a listed community
  cancelled: boolean
  /** Runs over several dates and the listing does not say which; cannot be placed on one day. */
  multiDate: boolean
}

/** A reader's result for one page. `complete` means the page lists every upcoming event of one host. */
export interface SourceListing {
  source: SourceName
  label: string
  events: SourceEvent[]
  complete: boolean
  hostKey?: string
  error?: string
}

const SG_OFFSET_MS = 8 * 60 * 60 * 1000

/** An instant (ISO string with offset or Z) as Singapore calendar date and clock time. */
export function sgDateTime(iso: string | null | undefined): { date: string; time: string } | null {
  if (!iso) return null
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return null
  const sg = new Date(ms + SG_OFFSET_MS).toISOString()
  return { date: sg.slice(0, 10), time: sg.slice(11, 16) }
}

export function walk(value: unknown, visit: (node: Record<string, unknown>) => void, depth = 0): void {
  if (depth > 40 || value === null || typeof value !== 'object') return
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit, depth + 1)
    return
  }
  const node = value as Record<string, unknown>
  visit(node)
  for (const child of Object.values(node)) walk(child, visit, depth + 1)
}

export function nextData(html: string): unknown | null {
  const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
  if (!match) return null
  try {
    return JSON.parse(match[1])
  } catch {
    return null
  }
}

export function ldJson(html: string): unknown[] {
  const blocks: unknown[] = []
  for (const match of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      blocks.push(JSON.parse(match[1]))
    } catch {
      // A malformed block is skipped; the others may still be fine.
    }
  }
  return blocks
}

export const str = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null)

export function sgd(amount: number): string {
  return Number.isInteger(amount) ? `S$${amount}` : `S$${amount.toFixed(2)}`
}

const USER_AGENT = 'Mozilla/5.0 (compatible; event-listing-reader)'

export async function fetchPage(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml,application/xml' },
    redirect: 'follow',
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  })
  if (!response.ok) throw new Error(`${new URL(url).hostname} returned ${response.status}`)
  return response.text()
}

/** Run a reader and turn any failure into an error on the listing, so one bad page never stops the run. */
export async function readListing(
  base: Omit<SourceListing, 'events' | 'error'>,
  url: string,
  parse: (html: string) => SourceEvent[] | null,
): Promise<SourceListing> {
  try {
    const events = parse(await fetchPage(url))
    if (events === null) return { ...base, events: [], complete: false, error: 'Page layout not recognised' }
    return { ...base, events }
  } catch (error) {
    return { ...base, events: [], complete: false, error: error instanceof Error ? error.message : String(error) }
  }
}
