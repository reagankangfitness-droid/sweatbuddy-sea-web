// Two questions about an event found on a ticketing platform:
//   1. Which of the four directory categories is it, if any?
//   2. Does it belong to a community that is already listed?

import { lumaCalendarFromUrl } from './sources/luma'
import { meetupGroupFromUrl } from './sources/meetup'

const CATEGORY_PATTERNS: [string, RegExp][] = [
  ['racquet-sports', /\b(padel|pickle\s?ball|pickle|tennis|squash|racquet|racket)\b/i],
  ['pilates', /\bpilates\b/i],
  ['running', /\b(run|runs|running|runners?|jog|jogging|parkrun|5k|10k|trail run)\b/i],
  ['social-fitness', /\b(bootcamp|boot camp|hiit|workout|work out|fitness|hyrox|calisthenics|sweat|cold plunge|ice bath)\b/i],
]

/** The directory category an event title falls under, or null if it is not one of the four. */
export function categoryOf(text: string): string | null {
  for (const [category, pattern] of CATEGORY_PATTERNS) if (pattern.test(text)) return category
  return null
}

export interface ListedCommunity {
  slug: string
  name: string
  category: string
  links: (string | null | undefined)[]
}

const FILLER = new Set(['sg', 'singapore', 'the', 'club', 'community', 'official'])

/** "Founders Running Club :: Singapore" -> "founders running" */
export function nameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((word) => word && !FILLER.has(word))
    .join(' ')
}

export interface CommunityIndex {
  byHostKey: Map<string, ListedCommunity>
  byName: { key: string; community: ListedCommunity }[]
}

export function indexCommunities(communities: ListedCommunity[]): CommunityIndex {
  const byHostKey = new Map<string, ListedCommunity>()
  const byName: CommunityIndex['byName'] = []
  for (const community of communities) {
    for (const link of community.links) {
      if (!link) continue
      const meetup = meetupGroupFromUrl(link)
      if (meetup && /meetup\.com/.test(link)) byHostKey.set(`meetup:${meetup.toLowerCase()}`, community)
      const luma = lumaCalendarFromUrl(link)
      if (luma) byHostKey.set(`luma:${luma.toLowerCase()}`, community)
      const tessera = link.match(/yourtessera\.com\/o\/([^/?#]+)/)
      if (tessera) byHostKey.set(`tessera:${tessera[1].toLowerCase()}`, community)
      const eventbrite = link.match(/eventbrite\.[a-z.]+\/o\/[^/?#]*?(\d{6,})/)
      if (eventbrite) byHostKey.set(`eventbrite:${eventbrite[1]}`, community)
    }
    const key = nameKey(community.name)
    // One-word names ("Rally", "Flow") are too easy to match by accident.
    if (key.split(' ').length >= 2 && key.length >= 8) byName.push({ key, community })
  }
  return { byHostKey, byName }
}

/** The listed community an event belongs to, by its organiser page first and its name second. */
export function matchCommunity(
  index: CommunityIndex,
  event: { hostKey: string | null; hostName: string | null; title: string },
): ListedCommunity | null {
  if (event.hostKey) {
    const direct = index.byHostKey.get(event.hostKey)
    if (direct) return direct
  }
  const host = event.hostName ? nameKey(event.hostName) : ''
  const title = ` ${nameKey(event.title)} `
  for (const { key, community } of index.byName) {
    if (host && (host === key || host.startsWith(`${key} `) || key.startsWith(`${host} `))) return community
    // Platforms that hide the organiser's name: the community's full name must appear in the title.
    if (!host && title.includes(` ${key} `)) return community
  }
  return null
}
