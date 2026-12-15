// Reads Meetup, Eventbrite, Luma and Tessera and keeps /this-week in step with them.
//   - Events from listed communities go live, if the title itself names a fitness activity.
//   - Events from organisers the admin has trusted are treated the same way.
//   - Other organisers must pass the curation bar; then one draft per organiser waits for approval.
//   - Blocked organisers, and events outside the bar, are never drafted.
//   - Off-topic events (talks, hackathons, workshops) are never listed, whoever posted them.
//   - Listed and trusted organisers' own pages are read every night; the discovery searches
//     that turn up new organisers run once a week.
//   - An event whose time changes is updated; one that is cancelled or withdrawn is retired.
// Everything here is plain page reading: no AI calls, so a run costs nothing.

import { prisma } from '@/lib/prisma'
import { sgToday } from '@/lib/weekly-sessions'
import { curationBar, hostRuleKey } from './curation-bar'
import { categoryOf, indexCommunities, matchCommunity, type ListedCommunity } from './match'
import { planPublish, UNLISTED_SLUG, type ExistingSession } from './publish-plan'
import { searchEventbrite, withEventbriteDetails } from './sources/eventbrite'
import { readLumaCalendar, readLumaSingapore } from './sources/luma'
import { readMeetupGroup, searchMeetup } from './sources/meetup'
import type { SourceEvent, SourceListing } from './sources/shared'
import { readTessera } from './sources/tessera'
import { topicVerdict } from './topic-filter'

const MEETUP_SEARCHES = ['running', 'pickleball', 'padel', 'pilates', 'bootcamp']
const EVENTBRITE_SEARCHES = ['run club', 'pickleball', 'padel', 'pilates', 'outdoor fitness']
// Only list what is coming up soon; far-off dates change too often to be worth showing.
const HORIZON_DAYS = 45
const MAX_EVENTBRITE_LOOKUPS = 25

const SOURCE_DOMAINS: Record<string, string> = {
  meetup: 'meetup.com/',
  eventbrite: 'eventbrite.',
  luma: 'luma.com/',
  tessera: 'yourtessera.com/',
}

export interface PlatformReport {
  dryRun: boolean
  /** Whether this run also searched the platforms for organisers we do not know yet. */
  discovery: boolean
  listings: { label: string; found: number; error?: string }[]
  live: string[]
  drafts: string[]
  updated: string[]
  /** Events already listed that are still on their platform, unchanged. */
  confirmed: number
  retired: string[]
  skipped: string[]
  changed: boolean
}

const SESSION_SELECT = {
  id: true,
  communitySlug: true,
  kind: true,
  status: true,
  weekday: true,
  eventDate: true,
  startTime: true,
  targetId: true,
  sourceUrl: true,
  createdBy: true,
  hostName: true,
} as const

const pause = () => new Promise((resolve) => setTimeout(resolve, 300))

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
}

interface HostRule {
  verdict: string
  feedKey: string | null
}

/** The admin's trusted / blocked organisers, keyed by lower-cased name. Empty if the table is not there yet. */
async function loadHostRules(): Promise<Map<string, HostRule>> {
  try {
    const rows = await prisma.ingestHostRule.findMany({ select: { hostKey: true, verdict: true, feedKey: true } })
    return new Map(rows.map((row) => [row.hostKey, { verdict: row.verdict, feedKey: row.feedKey }]))
  } catch {
    return new Map()
  }
}

/** Discovery searches run on Monday, Singapore time, unless a run asks for them. */
function isDiscoveryDay(now: Date): boolean {
  return new Date(now.getTime() + 8 * 60 * 60 * 1000).getUTCDay() === 1
}

export async function syncPlatformEvents(
  options: { dryRun?: boolean; now?: Date; discovery?: boolean } = {},
): Promise<PlatformReport> {
  const dryRun = options.dryRun === true
  const now = options.now ?? new Date()
  const today = sgToday(now)
  const horizon = addDays(today, HORIZON_DAYS)
  const discovery = options.discovery ?? isDiscoveryDay(now)
  const hostRules = await loadHostRules()
  const report: PlatformReport = { dryRun, discovery, listings: [], live: [], drafts: [], updated: [], confirmed: 0, retired: [], skipped: [], changed: false }

  const rows = await prisma.community.findMany({
    where: { isActive: true, moderationStatus: 'LIVE' },
    select: { slug: true, name: true, category: true, communityLink: true, websiteUrl: true, sourceUrl: true, telegramUrl: true },
  })
  const communities: ListedCommunity[] = rows.map((row) => ({
    slug: row.slug,
    name: row.name,
    category: row.category,
    links: [row.communityLink, row.websiteUrl, row.sourceUrl, row.telegramUrl],
  }))
  const index = indexCommunities(communities)

  // 1. Read. Organiser pages of listed communities first, then the discovery searches.
  const listings: SourceListing[] = []
  const read = async (job: Promise<SourceListing>) => {
    listings.push(await job)
    await pause()
  }
  for (const hostKey of index.byHostKey.keys()) {
    const [source, slug] = hostKey.split(':')
    if (source === 'meetup') await read(readMeetupGroup(slug))
    if (source === 'luma') await read(readLumaCalendar(slug))
  }
  // Trusted organisers whose own page can be read (Meetup groups).
  for (const rule of hostRules.values()) {
    if (rule.verdict !== 'TRUSTED' || !rule.feedKey || index.byHostKey.has(rule.feedKey)) continue
    const [source, slug] = rule.feedKey.split(':')
    if (source === 'meetup' && slug) await read(readMeetupGroup(slug))
  }
  if (discovery) {
    for (const keyword of MEETUP_SEARCHES) await read(searchMeetup(keyword))
    for (const keyword of EVENTBRITE_SEARCHES) await read(searchEventbrite(keyword))
    await read(readLumaSingapore())
    await read(readTessera((slugWords) => categoryOf(slugWords) !== null || matchCommunity(index, { hostKey: null, hostName: null, title: slugWords }) !== null))
  }

  // 2. Merge. The same event can turn up on its organiser page and in a search.
  const events = new Map<string, SourceEvent>()
  for (const listing of listings) {
    report.listings.push({ label: listing.label, found: listing.events.length, ...(listing.error ? { error: listing.error } : {}) })
    for (const event of listing.events) if (!events.has(event.url)) events.set(event.url, event)
  }

  // Eventbrite search results hide the organiser. Open the event page for the few that are in
  // scope, so they can be matched to a listed community or shown to the admin with a name.
  let lookups = 0
  for (const [url, event] of events) {
    if (event.source !== 'eventbrite' || event.hostName || lookups >= MAX_EVENTBRITE_LOOKUPS) continue
    if (event.eventDate < today || event.eventDate > horizon) continue
    if (!categoryOf(event.title) && !matchCommunity(index, event)) continue
    lookups += 1
    events.set(url, await withEventbriteDetails(event))
    await pause()
  }

  // 3. Publish.
  const handled = new Set<string>()
  // Unknown organisers get one draft each, not one per event: approve the organiser, not a stream.
  const draftedHosts = new Set<string>()
  for (const event of events.values()) {
    if (event.eventDate < today || event.eventDate > horizon) continue
    const community = matchCommunity(index, event)
    const category = community?.category ?? categoryOf(event.title)
    if (!community && !category) continue // not one of the four categories
    const who = community?.name ?? event.hostName ?? event.source
    const line = `${event.eventDate} ${event.startTime ?? '--:--'} ${event.title} · ${who} (${event.url})`

    // A listed community's page is not proof the event is a session: the title has to say so.
    const topic = topicVerdict(event.title)
    if (topic === 'off-topic') {
      report.skipped.push(`${line}: off-topic, not a fitness session`)
      continue
    }

    if (event.multiDate) {
      report.skipped.push(`${line}: runs over several dates and the page does not list them`)
      continue
    }
    if (!community && !event.hostName) {
      // Eventbrite search results hide the organiser; an unnamed host cannot be shown or reviewed sensibly.
      report.skipped.push(`${line}: organiser name not available`)
      continue
    }

    // Organisers that are not listed communities: the admin's standing decision, then the bar.
    let trusted = false
    let caution: string | undefined
    if (!community && event.hostName) {
      const rule = hostRules.get(hostRuleKey(event.hostName))
      if (rule?.verdict === 'BLOCKED') {
        report.skipped.push(`${line}: organiser is blocked`)
        continue
      }
      trusted = rule?.verdict === 'TRUSTED'
      if (!trusted) {
        const bar = curationBar({ title: event.title, hostName: event.hostName, priceText: event.priceText })
        if (!bar.ok) {
          report.skipped.push(`${line}: outside the curation bar (${bar.rule})`)
          continue
        }
        caution = bar.caution
      }
    }

    const communitySlug = community?.slug ?? UNLISTED_SLUG
    const existing: ExistingSession[] = (
      await prisma.directorySession.findMany({ where: { communitySlug }, select: SESSION_SELECT })
    )
      // Unlisted organisers share one slug, so compare an event only with the same organiser's rows.
      .filter((row) => community || row.hostName === event.hostName)

    if (!community && !trusted && event.hostName) {
      const hostKey = hostRuleKey(event.hostName)
      const alreadyOurs = existing.some((row) => row.sourceUrl === event.url)
      const waiting = draftedHosts.has(hostKey) || existing.some((row) => row.status === 'DRAFT' && row.createdBy === 'agent')
      if (!alreadyOurs && waiting) {
        report.skipped.push(`${line}: this organiser already has a draft waiting for review`)
        continue
      }
      draftedHosts.add(hostKey)
    }
    handled.add(event.url)
    const publishNow = Boolean(community || trusted) && topic === 'fitness'

    const plan = planPublish({
      communitySlug,
      postUrl: event.url,
      events: event.cancelled
        ? []
        : [
            {
              title: event.title,
              eventDate: event.eventDate,
              startTime: event.startTime,
              endTime: event.endTime,
              place: event.place,
              note: event.priceText,
              signupUrl: null,
              // Listed communities publish straight away when the title is plainly a session;
              // everything else waits for approval.
              confidence: publishNow ? 'high' : 'low',
            },
          ],
      cancellations: [],
      existing,
      today,
      extra: community ? {} : { hostName: event.hostName, category },
      reason: publishNow
        ? `Listed on ${event.source}${community ? '' : ` by trusted organiser "${event.hostName}"`}: ${event.url}`
        : community || trusted
          ? `Listed on ${event.source} by ${community?.name ?? event.hostName}, but the title does not clearly name a fitness session. Check before approving: ${event.url}`
          : `Found on ${event.source} from "${event.hostName}", which is not a listed community. Bar: a named crew, repeatable, open to a stranger showing up alone, the activity is the point.${caution ? ` ${caution}` : ''} "Approve + trust host" publishes this organiser's later sessions without review; "Reject + block host" stops them appearing here.`,
    })

    for (const draft of plan.create) (draft.status === 'LIVE' ? report.live : report.drafts).push(line)
    for (const change of plan.update) {
      const before = existing.find((row) => row.id === change.id)
      const moved = before?.eventDate !== change.data.eventDate || before?.startTime !== change.data.startTime
      if (moved) report.updated.push(`${line}: was ${before?.eventDate} ${before?.startTime}`)
      else report.confirmed += 1
    }
    for (let i = 0; i < plan.archive.length; i++) report.retired.push(`${line}: cancelled on ${event.source}`)
    for (const reason of plan.skipped) report.skipped.push(`${line}: ${reason.replace(/^".*?" on \S+ ?/, '')}`)

    const wrote = plan.create.length + plan.archive.length
    if (dryRun || wrote + plan.update.length === 0) continue
    const confirmedAt = new Date()
    await prisma.$transaction([
      ...plan.create.map((draft) =>
        prisma.directorySession.create({ data: { ...draft, createdBy: 'agent', confirmedAt: draft.status === 'LIVE' ? confirmedAt : null } }),
      ),
      ...plan.update.map((change) =>
        prisma.directorySession.update({
          where: { id: change.id },
          data: { ...change.data, confirmedAt: change.data.status === 'LIVE' ? confirmedAt : null },
        }),
      ),
      prisma.directorySession.updateMany({ where: { id: { in: plan.archive } }, data: { status: 'ARCHIVED' } }),
    ])
    report.changed = true
  }

  // 4. Withdrawn events. Only where we read an organiser's full upcoming list without error:
  //    a row we published from that organiser that is no longer on the list was taken down.
  for (const listing of listings) {
    if (!listing.complete || listing.error || !listing.hostKey) continue
    const community = index.byHostKey.get(listing.hostKey)
    if (!community) continue
    const stillListed = new Set(listing.events.map((event) => event.url))
    const published = await prisma.directorySession.findMany({
      where: {
        communitySlug: community.slug,
        createdBy: 'agent',
        kind: 'ONE_OFF',
        status: { in: ['LIVE', 'DRAFT'] },
        eventDate: { gte: today },
        sourceUrl: { contains: SOURCE_DOMAINS[listing.source] },
      },
      select: { id: true, sourceUrl: true, title: true, eventDate: true },
    })
    const gone = published.filter((row) => row.sourceUrl && !stillListed.has(row.sourceUrl) && !handled.has(row.sourceUrl))
    for (const row of gone) report.retired.push(`${row.eventDate} ${row.title} · ${community.name} (${row.sourceUrl}): no longer on ${listing.source}`)
    if (dryRun || gone.length === 0) continue
    await prisma.directorySession.updateMany({ where: { id: { in: gone.map((row) => row.id) } }, data: { status: 'ARCHIVED' } })
    report.changed = true
  }

  // 5. Rows from before a rule existed. Off-topic rows are retired whatever their status;
  //    drafts from blocked organisers or outside the curation bar leave the review queue.
  //    Sessions the admin approved are never touched by the bar.
  const agentRows = await prisma.directorySession.findMany({
    where: { createdBy: 'agent', kind: 'ONE_OFF', status: { in: ['LIVE', 'DRAFT'] }, eventDate: { gte: today } },
    select: { id: true, sourceUrl: true, title: true, eventDate: true, status: true, communitySlug: true, hostName: true, note: true },
  })
  const stale: { id: string; line: string }[] = []
  for (const row of agentRows) {
    if (!row.sourceUrl || !Object.values(SOURCE_DOMAINS).some((domain) => row.sourceUrl!.includes(domain))) continue
    const line = `${row.eventDate} ${row.title} (${row.sourceUrl})`
    if (topicVerdict(row.title) === 'off-topic') {
      stale.push({ id: row.id, line: `${line}: off-topic, not a fitness session` })
      continue
    }
    if (row.status !== 'DRAFT' || row.communitySlug !== UNLISTED_SLUG || !row.hostName) continue
    const rule = hostRules.get(hostRuleKey(row.hostName))
    if (rule?.verdict === 'BLOCKED') {
      stale.push({ id: row.id, line: `${line}: organiser is blocked` })
      continue
    }
    if (rule?.verdict === 'TRUSTED') continue
    // The note holds the price when the platform gave one ("Free", "From S$5").
    const bar = curationBar({ title: row.title, hostName: row.hostName, priceText: row.note })
    if (!bar.ok) stale.push({ id: row.id, line: `${line}: outside the curation bar (${bar.rule})` })
  }
  for (const row of stale) report.retired.push(row.line)
  if (!dryRun && stale.length > 0) {
    await prisma.directorySession.updateMany({ where: { id: { in: stale.map((row) => row.id) } }, data: { status: 'ARCHIVED' } })
    report.changed = true
  }

  return report
}
