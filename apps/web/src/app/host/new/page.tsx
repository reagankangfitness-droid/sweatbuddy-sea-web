import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getCommunityBySlug } from '@/lib/directory'
import { getCurrentHost } from '@/lib/host-auth'
import { getClubClaimStatus } from '@/lib/host-onboarding'
import { findHostSessionTemplate, getTemplateSessionDate } from '@/lib/host-session-templates'
import { getOwnedCommunityOptions } from '@/lib/community-ownership'
import {
  DEFAULT_WAIVER_TEXT,
  extractSgDateAndTimes,
  parseEventGroupBuckets,
} from '@/lib/hosted-events'
import { getDefaultCoverForCategory } from '@/lib/sg-spots'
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

// Same weekday as the previous session, always at least a week later and never in the past.
function nextSameWeekdayDate(lastStartsAt: Date): string {
  const earliest = getTemplateSessionDate()
  let cursor = lastStartsAt.getTime() + 7 * 24 * 60 * 60 * 1000
  for (let i = 0; i < 260 && sgDateString(new Date(cursor)) < earliest; i += 1) {
    cursor += 7 * 24 * 60 * 60 * 1000
  }
  return sgDateString(new Date(cursor))
}

interface PageProps {
  searchParams: Promise<{
    autopublish?: string
    draft?: string
    vibe?: string
    category?: string
    club?: string
    fresh?: string
    setup?: string
  }>
}

export default async function HostNewEventPage({ searchParams }: PageProps) {
  const [host, query] = await Promise.all([getCurrentHost(), searchParams])
  const fromSetup = query.setup === '1'
  const preset = findHostSessionTemplate(query.vibe)
  const clubSlug =
    typeof query.club === 'string' && query.club.length <= 160 ? query.club.trim() : ''
  const setupParams = new URLSearchParams()
  if (clubSlug) setupParams.set('club', clubSlug)
  setupParams.set('step', 'session')
  if (preset) setupParams.set('vibe', preset.id)
  const setupHref = `/host/setup?${setupParams}`
  if (fromSetup && !host) redirect(setupHref)

  const communities = await getOwnedCommunityOptions(host).catch(() => [])
  const linkedClub =
    clubSlug && communities.some((community) => community.slug === clubSlug)
      ? await getCommunityBySlug(clubSlug).catch(() => null)
      : null
  // A pending request explains the standalone state, but never grants attribution.
  const claimPending =
    fromSetup && host && clubSlug && !linkedClub
      ? (await getClubClaimStatus(host.email, clubSlug).catch(() => null)) === 'pending'
      : false

  // Returning hosts start from their most recent session unless they chose a template or club.
  const lastEvent =
    host && !fromSetup && !preset && !linkedClub && query.fresh !== '1'
      ? await prisma.hostedEvent
          .findFirst({ where: { hostId: host.id }, orderBy: { startsAt: 'desc' } })
          .catch(() => null)
      : null

  // A club can host more than one activity. Keep the chosen activity's image and pace.
  const clubActivity =
    fromSetup && preset && preset.category !== linkedClub?.category ? null : linkedClub
  const initialCategory =
    lastEvent?.category || clubActivity?.category || preset?.category || query.category || 'running'
  const initialCover =
    lastEvent?.coverImage ||
    clubActivity?.coverImage ||
    preset?.image ||
    getDefaultCoverForCategory(initialCategory)
  const lastTimes = lastEvent ? extractSgDateAndTimes(lastEvent.startsAt, lastEvent.endsAt) : null

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0A0A0A]">
      <header className="bg-[#0A0A0A] pt-[env(safe-area-inset-top)] text-white">
        <nav
          aria-label="Host navigation"
          className="mx-auto grid min-h-14 w-full max-w-[1440px] grid-cols-[1fr_auto_1fr] items-center px-[5%] sm:min-h-[68px] sm:px-[4.4%]"
        >
          <Link
            href={fromSetup ? setupHref : host ? '/host' : '/'}
            aria-label={
              fromSetup ? 'Back to organiser setup' : host ? 'My sessions' : 'Back to home'
            }
            className="inline-flex min-h-11 items-center gap-2 justify-self-start text-sm font-medium hover:underline"
          >
            <ArrowLeft className="size-[18px]" aria-hidden />
            <span className="hidden sm:inline">
              {fromSetup ? 'Setup' : host ? 'My sessions' : 'Home'}
            </span>
            <span className="sm:hidden">Back</span>
          </Link>
          <Link
            href="/"
            aria-label="SweatBuddies home"
            className="inline-flex min-h-11 items-center text-[21px] font-semibold leading-none tracking-[-0.06em] sm:text-[27px]"
          >
            sweat<span className="font-normal italic text-[#F4EB7A]">buddies</span>
          </Link>
          {host ? (
            <span className="max-w-full truncate justify-self-end text-xs text-white/80 sm:text-sm">
              {host.name || host.email}
            </span>
          ) : (
            <Link
              href="/host?next=/host/new"
              className="inline-flex min-h-11 items-center justify-self-end text-sm font-medium hover:underline"
            >
              Sign in
            </Link>
          )}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-[640px] flex-1 px-[5%] pb-10 pt-5 sm:px-6 sm:pt-8 lg:max-w-[1120px] lg:px-10 lg:pb-16 lg:pt-8">
        {!fromSetup && linkedClub && (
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
          key={
            fromSetup
              ? JSON.stringify([host?.id, setupHref, linkedClub?.slug])
              : query.fresh === '1'
                ? 'fresh'
                : (preset?.id ?? 'prefilled')
          }
          setup={fromSetup ? { clubSlug, claimPending } : undefined}
          templateId={preset?.id}
          mode="create"
          host={host}
          communities={communities}
          autoPublish={!fromSetup && query.autopublish === '1'}
          publishId={query.draft}
          freshStart={!fromSetup && query.fresh === '1'}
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
            date: lastEvent
              ? nextSameWeekdayDate(lastEvent.startsAt)
              : getTemplateSessionDate(preset?.id),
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
              lastEvent?.paceOrLevel ?? clubActivity?.paceOrLevel ?? preset?.paceOrLevel ?? '',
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
    </div>
  )
}
