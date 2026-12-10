import { nextData, readListing, sgDateTime, str, walk, type SourceEvent, type SourceListing } from './shared'

type Node = Record<string, unknown>

/** "https://www.meetup.com/fitfamsingapore/events/" -> "fitfamsingapore" */
export function meetupGroupFromUrl(url: string | null | undefined): string | null {
  const match = (url ?? '').match(/meetup\.com\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?([A-Za-z0-9_-]+)/)
  if (!match) return null
  const name = match[1]
  return ['find', 'topics', 'cities', 'apps', 'about', 'lp', 'login'].includes(name.toLowerCase()) ? null : name
}

/** Events embedded in any Meetup page (a group's events page, or a search page). Null if the layout changed. */
export function parseMeetup(html: string): SourceEvent[] | null {
  const data = nextData(html)
  if (!data) return null

  // Meetup stores related records by reference ("Group:123"); collect them first.
  const records = new Map<string, Node>()
  walk(data, (node) => {
    if (typeof node.__typename === 'string' && (typeof node.id === 'string' || typeof node.id === 'number')) {
      const key = `${node.__typename}:${node.id}`
      records.set(key, { ...(records.get(key) ?? {}), ...node })
    }
  })
  const resolve = (value: unknown): Node | null => {
    if (!value || typeof value !== 'object') return null
    const ref = (value as Node).__ref
    return typeof ref === 'string' ? (records.get(ref) ?? null) : (value as Node)
  }

  const events = new Map<string, SourceEvent>()
  for (const [key, node] of records) {
    if (!key.startsWith('Event:')) continue
    const url = str(node.eventUrl)
    const title = str(node.title)
    const start = sgDateTime(str(node.dateTime))
    if (!url || !title || !start) continue
    if (node.isOnline === true || node.eventType === 'ONLINE') continue

    const group = resolve(node.group)
    const venue = resolve(node.venue)
    const groupSlug = str(group?.urlname) ?? meetupGroupFromUrl(url)
    const fee = resolve(node.feeSettings)
    const amount = typeof fee?.amount === 'number' ? fee.amount : null
    const end = sgDateTime(str(node.endTime))

    events.set(url, {
      source: 'meetup',
      url,
      title,
      eventDate: start.date,
      startTime: start.time,
      endTime: end && end.date === start.date ? end.time : null,
      place: [str(venue?.name), str(venue?.address)].filter(Boolean).join(', '),
      priceText: amount === null ? null : amount > 0 ? `${str(fee?.currency) ?? ''} ${amount}`.trim() : 'Free',
      hostName: str(group?.name),
      hostKey: groupSlug ? `meetup:${groupSlug.toLowerCase()}` : null,
      cancelled: node.status === 'CANCELLED' || node.status === 'CANCELLED_PERM',
      multiDate: false,
    })
  }
  return [...events.values()]
}

export function readMeetupGroup(groupSlug: string): Promise<SourceListing> {
  const hostKey = `meetup:${groupSlug.toLowerCase()}`
  return readListing(
    { source: 'meetup', label: `meetup.com/${groupSlug}`, complete: true, hostKey },
    `https://www.meetup.com/${groupSlug}/events/`,
    // A group page can also carry "similar events" from other groups; keep only this group's.
    (html) => parseMeetup(html)?.filter((event) => event.hostKey === hostKey) ?? null,
  )
}

export function searchMeetup(keyword: string): Promise<SourceListing> {
  return readListing(
    { source: 'meetup', label: `meetup search "${keyword}"`, complete: false },
    `https://www.meetup.com/find/?keywords=${encodeURIComponent(keyword)}&location=sg--Singapore&source=EVENTS`,
    parseMeetup,
  )
}
