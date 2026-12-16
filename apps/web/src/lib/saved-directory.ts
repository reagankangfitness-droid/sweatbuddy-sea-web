import { getRegionLabel } from './directory-constants'
import type { DirectoryCommunity } from './directory'
import type { LiveMapEvent } from './live-map'
import { hasHostedEventEnded } from './hosted-event-time'

// Bookmarks stay in the browser. Send it only the listing fields that Saved
// uses, excluding long profile descriptions, social links and attendance data.
const clubFields = [
  'slug',
  'name',
  'category',
  'region',
  'usualArea',
  'coverImage',
  'priceType',
  'primaryJoinUrl',
] as const
const sessionFields = [
  'id',
  'title',
  'clubName',
  'clubSlug',
  'category',
  'date',
  'timeLabel',
  'startsAtIso',
  'endsAtIso',
  'coverImage',
  'hostedEventSlug',
  'externalUrl',
  'joinPlatform',
  'place',
  'note',
  'priceCents',
  'isFull',
  'spotsLeft',
  'groupCount',
] as const
export type SavedClub = Pick<DirectoryCommunity, (typeof clubFields)[number]>
export type SavedEvent = Pick<LiveMapEvent, (typeof sessionFields)[number]>

function select<T, K extends keyof T>(row: T, fields: readonly K[]) {
  return Object.fromEntries(fields.map((key) => [key, row[key]])) as Pick<T, K>
}

export function savedListings(communities: DirectoryCommunity[], events: LiveMapEvent[]) {
  return {
    communities: communities.map((club) => select(club, clubFields)),
    events: events.filter((event) => event.clubSlug).map((event) => select(event, sessionFields)),
  }
}

export type SavedSession = { club: SavedClub; event: SavedEvent }

// Match the published club slug only. A similar host name does not establish a link.
export function savedDirectory(
  communities: SavedClub[],
  events: SavedEvent[],
  savedSlugs: string[],
  now: number,
) {
  const bySlug = new Map(communities.map((club) => [club.slug, club]))
  const saved = new Set(savedSlugs)
  const clubs = [...saved].flatMap((slug) => bySlug.get(slug) ?? [])
  const clock = new Date(now)
  const upcoming: SavedSession[] = []
  const seen = new Set<string>()
  for (const event of events) {
    const club = event.clubSlug ? bySlug.get(event.clubSlug) : undefined
    if (!club || seen.has(event.id) || !Number.isFinite(Date.parse(event.startsAtIso))) continue
    if (hasHostedEventEnded({ startsAt: event.startsAtIso, endsAt: event.endsAtIso }, clock))
      continue
    seen.add(event.id)
    upcoming.push({ club, event })
  }
  upcoming.sort((a, b) => Date.parse(a.event.startsAtIso) - Date.parse(b.event.startsAtIso))
  const next = new Map<string, SavedEvent>()
  const days = new Map<string, SavedSession[]>()
  let sessionCount = 0
  for (const session of upcoming) {
    const { club, event } = session
    if (!next.has(club.slug)) next.set(club.slug, event)
    if (!saved.has(club.slug)) continue
    if (!days.has(event.date)) days.set(event.date, [])
    days.get(event.date)!.push(session)
    sessionCount++
  }
  return { clubs, next, days, sessionCount, unavailable: saved.size - clubs.length }
}

// Offer different activities first, prioritising clubs with a photo and a real listing.
export function clubSuggestions(communities: SavedClub[], next: Map<string, SavedEvent>) {
  function start(slug: string) {
    const event = next.get(slug)
    return event ? Date.parse(event.startsAtIso) : Number.MAX_SAFE_INTEGER
  }
  const candidates = [...communities].sort(
    (a, b) =>
      Number(!!b.coverImage) - Number(!!a.coverImage) ||
      start(a.slug) - start(b.slug) ||
      a.name.localeCompare(b.name),
  )
  const categories = new Set<string>()
  const suggestions = candidates.filter((club) => {
    if (categories.has(club.category)) return false
    categories.add(club.category)
    return true
  })
  return [...new Set([...suggestions, ...candidates])].slice(0, 3)
}

// Some directory entries include day-by-day details in the area field.
// Keep the full description on the club page and use the short region if needed.
export function clubArea(club: SavedClub) {
  const area = club.usualArea.trim()
  if (area && area.length <= 32) return area
  const short = area.replace(/\s*\([^()]*\)/g, '').trim()
  if (short && short.length <= 32 && !/^(?:rotating|rotating venues)$/i.test(short)) return short
  return getRegionLabel(club.region)
}
