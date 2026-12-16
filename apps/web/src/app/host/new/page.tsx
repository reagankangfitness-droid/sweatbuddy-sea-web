import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getCommunityBySlug } from '@/lib/directory'
import { getCurrentHost } from '@/lib/host-auth'
import { getOwnedCommunityOptions } from '@/lib/community-ownership'
import {
  DEFAULT_WAIVER_TEXT,
  extractSgDateAndTimes,
  parseEventGroupBuckets,
} from '@/lib/hosted-events'
import { getDefaultCoverForCategory } from '@/lib/sg-spots'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { LumaEventComposer } from '@/components/host/LumaEventComposer'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Create Session',
  description:
    'Design and publish a fitness session with 1-tap waivers, instant checkout, and automatic Live Map listing.',
  alternates: {
    canonical: '/host/new',
  },
}

function sgDateString(date: Date): string {
  return extractSgDateAndTimes(date).date
}

function getDefaultSgDate(): string {
  return sgDateString(new Date(Date.now() + 24 * 60 * 60 * 1000))
}

// Same weekday as the previous session, always at least a week later and never in the past.
function nextSameWeekdayDate(lastStartsAt: Date): string {
  const earliest = getDefaultSgDate()
  let cursor = lastStartsAt.getTime() + 7 * 24 * 60 * 60 * 1000
  for (let i = 0; i < 260 && sgDateString(new Date(cursor)) < earliest; i += 1) {
    cursor += 7 * 24 * 60 * 60 * 1000
  }
  return sgDateString(new Date(cursor))
}

interface PageProps {
  searchParams: Promise<{
    autopublish?: string
    vibe?: string
    category?: string
    club?: string
    fresh?: string
  }>
}

const VIBE_PRESETS: Record<
  string,
  {
    category: string
    title: string
    startTime: string
    endTime: string
    paceOrLevel?: string
    sweatTags: string[]
    capacity: string
  }
> = {
  run: {
    category: 'running',
    title: 'Easy social run + coffee',
    startTime: '07:30',
    endTime: '09:00',
    paceOrLevel: 'All paces · No-drop',
    sweatTags: ['Coffee after'],
    capacity: '30',
  },
  racquet: {
    category: 'racquet-sports',
    title: 'Social racquet mixer',
    startTime: '19:00',
    endTime: '21:00',
    paceOrLevel: 'Beginner – Intermediate',
    sweatTags: ['Rackets provided'],
    capacity: '12',
  },
  pilates: {
    category: 'pilates',
    title: 'Sunrise mat Pilates',
    startTime: '08:00',
    endTime: '09:00',
    paceOrLevel: 'All levels',
    sweatTags: ['BYO mat'],
    capacity: '20',
  },
  plunge: {
    category: 'social-fitness',
    title: 'Cold plunge & sauna social',
    startTime: '07:00',
    endTime: '08:30',
    paceOrLevel: 'All levels',
    sweatTags: ['Cold plunge', 'Water refill'],
    capacity: '16',
  },
  sweat: {
    category: 'social-fitness',
    title: 'Saturday social sweat',
    startTime: '08:00',
    endTime: '09:30',
    paceOrLevel: 'All levels',
    sweatTags: ['Coffee after'],
    capacity: '25',
  },
}

export default async function HostNewEventPage({ searchParams }: PageProps) {
  const [host, query] = await Promise.all([getCurrentHost(), searchParams])
  const communities = await getOwnedCommunityOptions(host).catch(() => [])

  const linkedClub =
    query.club && communities.some((community) => community.slug === query.club)
      ? await getCommunityBySlug(query.club).catch(() => null)
      : null
  const preset = query.vibe ? VIBE_PRESETS[query.vibe.toLowerCase()] : undefined

  // Returning hosts start from their most recent session unless they chose a template or club.
  const lastEvent =
    host && !preset && !linkedClub && query.fresh !== '1'
      ? await prisma.hostedEvent
          .findFirst({ where: { hostId: host.id }, orderBy: { startsAt: 'desc' } })
          .catch(() => null)
      : null

  const initialCategory =
    lastEvent?.category || linkedClub?.category || preset?.category || query.category || 'running'
  const initialCover =
    lastEvent?.coverImage || linkedClub?.coverImage || getDefaultCoverForCategory(initialCategory)
  const lastTimes = lastEvent ? extractSgDateAndTimes(lastEvent.startsAt, lastEvent.endsAt) : null

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-7 sm:px-6 lg:px-8 lg:pt-10">
        <div className="mb-7 flex items-center justify-between gap-4">
          <Link
            href={host ? '/host' : '/map'}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#525252] transition-colors hover:text-[#0A0A0A]"
          >
            <ArrowLeft className="h-4 w-4" />
            {host ? 'Your hosted sessions' : 'Back to Live Map'}
          </Link>
          {host ? (
            <span className="font-mono text-[11px] text-[#737373]">{host.email}</span>
          ) : (
            <Link
              href="/host"
              className="text-xs font-semibold text-[#525252] underline underline-offset-4 hover:text-[#0A0A0A]"
            >
              Already a host? Sign in
            </Link>
          )}
        </div>

        {linkedClub && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/10 bg-[#0A0A0A] px-4 py-3 text-xs text-white">
            <p>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#F4EB7A]">
                Club pre-fill ·{' '}
              </span>
              Hosting for <span className="font-semibold">{linkedClub.name}</span> — your area,
              category &amp; live map pin are ready.
            </p>
            <Link
              href={`/communities/${linkedClub.slug}`}
              className="text-[11px] font-semibold text-[#F4EB7A] underline underline-offset-4 hover:opacity-80"
            >
              View club page
            </Link>
          </div>
        )}

        <LumaEventComposer
          key={query.fresh === '1' ? 'fresh' : 'prefilled'}
          mode="create"
          host={host}
          communities={communities}
          autoPublish={query.autopublish === '1'}
          freshStart={query.fresh === '1'}
          prefillFrom={lastEvent ? { title: lastEvent.title } : undefined}
          initialValues={{
            title: lastEvent?.title ?? preset?.title ?? '',
            description: lastEvent?.description ?? '',
            category: initialCategory,
            communitySlug: communities.some(
              (community) => community.slug === lastEvent?.communitySlug,
            )
              ? lastEvent!.communitySlug!
              : (linkedClub?.slug ?? ''),
            date: lastEvent ? nextSameWeekdayDate(lastEvent.startsAt) : getDefaultSgDate(),
            startTime: lastTimes?.startTime ?? preset?.startTime ?? '07:30',
            endTime: lastTimes?.endTime ?? preset?.endTime ?? '09:00',
            locationName:
              lastEvent?.locationName ??
              (linkedClub ? linkedClub.meetingPoint || linkedClub.usualArea : ''),
            locationUrl: lastEvent?.locationUrl ?? '',
            routeUrl: lastEvent?.routeUrl ?? '',
            latitude: lastEvent ? lastEvent.latitude : linkedClub ? linkedClub.latitude : null,
            longitude: lastEvent ? lastEvent.longitude : linkedClub ? linkedClub.longitude : null,
            coverImage: initialCover,
            listedOnMap: lastEvent?.listedOnMap ?? true,
            sweatTags: lastEvent?.sweatTags ?? preset?.sweatTags ?? [],
            paceOrLevel:
              lastEvent?.paceOrLevel ?? linkedClub?.paceOrLevel ?? preset?.paceOrLevel ?? '',
            wetWeatherPlan: lastEvent?.wetWeatherPlan ?? '',
            soloFriendly: lastEvent?.soloFriendly ?? linkedClub?.soloFriendly ?? true,
            requireEmergencyContact: lastEvent?.requireEmergencyContact ?? false,
            cancelCutoffHours: lastEvent?.cancelCutoffHours ?? null,
            groupBuckets: lastEvent ? parseEventGroupBuckets(lastEvent.groupBuckets) : [],
            capacity: lastEvent
              ? lastEvent.capacity === null
                ? ''
                : String(lastEvent.capacity)
              : (preset?.capacity ?? '25'),
            priceDollars:
              lastEvent && lastEvent.priceCents > 0 ? String(lastEvent.priceCents / 100) : '0',
            waiverText: lastEvent?.waiverText ?? DEFAULT_WAIVER_TEXT,
          }}
        />
      </main>

      <SiteFooter />
    </div>
  )
}
