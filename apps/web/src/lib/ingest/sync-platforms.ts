// Reads Meetup, Eventbrite, Luma and Tessera and keeps /this-week in step with them.
//   - Events from listed communities go live, if the title itself names a fitness activity.
//   - Events from organisers we do not list yet, and unclear ones, go to the admin queue as drafts.
//   - Off-topic events (talks, hackathons, workshops) are never listed, whoever posted them.
//   - An event whose time changes is updated; one that is cancelled or withdrawn is retired.
// Everything here is plain page reading: no AI calls, so a run costs nothing.

import { prisma } from '@/lib/prisma'
import { sgToday } from '@/lib/weekly-sessions'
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

export async function syncPlatformEvents(options: { dryRun?: boolean; now?: Date } = {}): Promise<PlatformReport> {
  const dryRun = options.dryRun === true
  const today = sgToday(options.now ?? new Date())
  const horizon = addDays(today, HORIZON_DAYS)
  const report: PlatformReport = { dryRun, listings: [], live: [], drafts: [], updated: [], confirmed: 0, retired: [], skipped: [], changed: false }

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
  for (const keyword of MEETUP_SEARCHES) await read(searchMeetup(keyword))
  for (const keyword of EVENTBRITE_SEARCHES) await read(searchEventbrite(keyword))
  await read(readLumaSingapore())
  await read(readTessera((slugWords) => categoryOf(slugWords) !== null || matchCommunity(index, { hostKey: null, hostName: null, title: slugWords }) !== null))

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
    handled.add(event.url)

    const communitySlug = community?.slug ?? UNLISTED_SLUG
    const existing: ExistingSession[] = (
      await prisma.directorySession.findMany({ where: { communitySlug }, select: SESSION_SELECT })
    )
      // Unlisted organisers share one slug, so compare an event only with the same organiser's rows.
      .filter((row) => community || row.hostName === event.hostName)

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
              confidence: community && topic === 'fitness' ? 'high' : 'low',
            },
          ],
      cancellations: [],
      existing,
      today,
      extra: community ? {} : { hostName: event.hostName, category },
      reason: community
        ? topic === 'fitness'
          ? `Listed on ${event.source}: ${event.url}`
          : `Listed on ${event.source} by ${community.name}, but the title does not clearly name a fitness session. Check before approving: ${event.url}`
        : `Found on ${event.source} from "${event.hostName}", which is not a listed community. Check it is independent or outdoors before approving.`,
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

  // 5. Off-topic rows published before the topic filter existed, or by an older rule. Retire them.
  const agentRows = await prisma.directorySession.findMany({
    where: { createdBy: 'agent', kind: 'ONE_OFF', status: { in: ['LIVE', 'DRAFT'] }, eventDate: { gte: today } },
    select: { id: true, sourceUrl: true, title: true, eventDate: true },
  })
  const offTopic = agentRows.filter(
    (row) =>
      row.sourceUrl &&
      Object.values(SOURCE_DOMAINS).some((domain) => row.sourceUrl!.includes(domain)) &&
      topicVerdict(row.title) === 'off-topic',
  )
  for (const row of offTopic) report.retired.push(`${row.eventDate} ${row.title} (${row.sourceUrl}): off-topic, not a fitness session`)
  if (!dryRun && offTopic.length > 0) {
    await prisma.directorySession.updateMany({ where: { id: { in: offTopic.map((row) => row.id) } }, data: { status: 'ARCHIVED' } })
    report.changed = true
  }

  return report
}
