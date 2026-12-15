import type { Metadata } from 'next'
import { CommunityCover } from '@/components/directory/CommunityCover'
import { getImageCredit } from '@/lib/image-credits'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Gauge,
  MapPin,
  Users,
} from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { formatSgEventDateTime, formatSgd } from '@/lib/hosted-events'
import {
  formatVerifiedFullDate,
  getCommunityBySlug,
  getSimilarCommunities,
} from '@/lib/directory'
import {
  formatJoinPlatform,
  formatPriceBadge,
  getCategoryLabel,
  getRegionLabel,
} from '@/lib/directory-constants'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { CommunityCard } from '@/components/directory/CommunityCard'
import { ClubOrganizerPanel } from '@/components/directory/ClubOrganizerPanel'
import { JsonLd } from '@/components/seo/JsonLd'
import {
  DetailSaveButton,
  MobileDetailStickyBar,
  ReportOutdatedTrigger,
} from '@/components/directory/CommunityDetailActions'

export const revalidate = 60

// Declaring the route's params (none prebuilt) lets each crew page be rendered on first visit
// and then served from the cache until it revalidates, instead of on every request.
export function generateStaticParams() {
  return []
}

interface PageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const community = await getCommunityBySlug(slug)
  if (!community) {
    return { title: 'Community not found' }
  }
  return {
    title: `${community.name} — ${getCategoryLabel(community.category)}`,
    description: `${community.usualSchedule} · ${community.meetingPoint || community.usualArea}. ${community.description}`,
    alternates: {
      canonical: `/communities/${community.slug}`,
    },
  }
}

export default async function CommunityDetailPage({ params }: PageProps) {
  const { slug } = await params
  const community = await getCommunityBySlug(slug)

  if (!community) {
    notFound()
  }
  const imageCredit = getImageCredit(community.slug)

  const now = new Date()
  const upcomingCutoff = new Date(now.getTime() - 2 * 60 * 60 * 1000)
  const [similar, upcomingNativeEvents, latestConfirmedSession] = await Promise.all([
    getSimilarCommunities(community, 3),
    prisma.hostedEvent
      .findMany({
        where: {
          communitySlug: community.slug,
          status: 'PUBLISHED',
          startsAt: { gte: upcomingCutoff },
        },
        orderBy: { startsAt: 'asc' },
        take: 6,
        select: {
          id: true,
          slug: true,
          title: true,
          startsAt: true,
          endsAt: true,
          locationName: true,
          priceCents: true,
          capacity: true,
        },
      })
      .catch(() => []),
    prisma.directorySession
      .findFirst({
        where: {
          communitySlug: community.slug,
          status: 'LIVE',
          confirmedAt: { not: null },
        },
        orderBy: { confirmedAt: 'desc' },
        select: { confirmedAt: true },
      })
      .catch(() => null),
  ])

  const freshestConfirmedIso = (() => {
    const candidates = [
      community.lastVerifiedAt,
      latestConfirmedSession?.confirmedAt?.toISOString() ?? null,
    ].filter((value): value is string => Boolean(value))
    if (candidates.length === 0) return null
    return candidates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0]
  })()

  const secondaryLinks = [
    community.websiteUrl
      ? { label: 'Website', href: community.websiteUrl }
      : null,
    community.instagramHandle
      ? {
          label: `Instagram (@${community.instagramHandle.replace(/^@/, '')})`,
          href: `https://www.instagram.com/${community.instagramHandle.replace(/^@/, '')}/`,
        }
      : null,
    community.stravaUrl
      ? { label: 'Strava club', href: community.stravaUrl }
      : null,
    community.telegramUrl
      ? { label: 'Telegram group', href: community.telegramUrl }
      : null,
    community.whatsappUrl
      ? { label: 'WhatsApp community', href: community.whatsappUrl }
      : null,
  ].filter(
    (item): item is { label: string; href: string } =>
      Boolean(item) && item!.href !== community.primaryJoinUrl,
  )

  const sameAsLinks = [
    community.websiteUrl,
    community.instagramHandle
      ? `https://www.instagram.com/${community.instagramHandle.replace(/^@/, '')}/`
      : null,
    community.stravaUrl,
    community.telegramUrl,
  ].filter((value): value is string => Boolean(value))

  const clubJsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'SportsOrganization',
    name: community.name,
    description: community.description,
    url: `https://www.sweatbuddies.co/communities/${community.slug}`,
    sport: getCategoryLabel(community.category),
    areaServed: community.usualArea,
    ...(sameAsLinks.length > 0 ? { sameAs: sameAsLinks } : {}),
  }

  return (
    <div className="flex min-h-screen flex-col bg-white pb-24 text-[#0A0A0A] lg:pb-0">
      <JsonLd data={clubJsonLd} />
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        {/* Breadcrumb / Back */}
        <div className="mb-5 flex items-center justify-between gap-4">
          <Link
            href="/map?view=clubs"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#525252] transition-colors hover:text-[#0A0A0A]"
          >
            <ArrowLeft className="h-4 w-4" />
            All clubs
          </Link>

          <span className="font-mono text-[11px] uppercase tracking-wider text-[#737373]">
            {getCategoryLabel(community.category)} · {getRegionLabel(community.region)}
          </span>
        </div>

        {/* Hero Cover */}
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#F6F6F5] sm:aspect-[16/9] lg:aspect-[21/9]">
          <CommunityCover
            src={community.coverImage}
            name={community.name}
            category={community.category}
            priority
            sizes="(max-width: 1024px) 100vw, 1152px"
            variant="hero"
          />
          {community.coverImage && imageCredit && (
            <a
              href={imageCredit.url}
              target="_blank"
              rel="noopener noreferrer"
              className="absolute bottom-2 right-2 rounded-full bg-black/55 px-2.5 py-1 text-[11px] text-white/90 backdrop-blur-sm hover:bg-black/70"
            >
              Photo: {imageCredit.label}
            </a>
          )}
        </div>

        {/* Two-column editorial body */}
        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-12">
          <div>
            {/* Heading & badges */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#0A0A0A] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-white">
                {getCategoryLabel(community.category)}
              </span>
              {community.beginnerFriendly && (
                <span className="rounded-full bg-[#F6F6F5] px-3 py-1 text-xs font-medium text-[#0A0A0A]">
                  First-timer friendly
                </span>
              )}
              {community.soloFriendly && (
                <span className="rounded-full bg-[#F6F6F5] px-3 py-1 text-xs font-medium text-[#0A0A0A]">
                  Solo-friendly
                </span>
              )}
              <span className="rounded-full border border-black/10 px-3 py-1 text-xs font-medium text-[#525252]">
                {formatPriceBadge(community.priceType)}
              </span>
            </div>

            <h1 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-4xl">
              {community.name}
            </h1>

            <p className="mt-4 text-base leading-7 text-[#404040]">{community.description}</p>

            {/* Native Upcoming RSVP / Ticket Sessions (when host publishes on SweatBuddies) */}
            {upcomingNativeEvents.length > 0 && (
              <section className="mt-8 rounded-2xl border border-black/10 bg-[#FAF9F6] p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0A0A0A]">
                    <Calendar className="h-3.5 w-3.5" />
                    Upcoming RSVP sessions on SweatBuddies
                  </h2>
                  <span className="rounded-full bg-[#F4EB7A] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0A0A0A]">
                    Instant pass
                  </span>
                </div>
                <ul className="mt-3.5 divide-y divide-black/10">
                  {upcomingNativeEvents.map((ev) => {
                    const { dateLabel, timeLabel } = formatSgEventDateTime(ev.startsAt, ev.endsAt)
                    return (
                      <li
                        key={ev.id}
                        className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <Link
                            href={`/e/${ev.slug}`}
                            className="text-sm font-semibold text-[#0A0A0A] hover:underline"
                          >
                            {ev.title}
                          </Link>
                          <p className="mt-0.5 text-xs text-[#525252]">
                            {dateLabel} · {timeLabel} · {ev.locationName}
                          </p>
                        </div>
                        <Link
                          href={`/e/${ev.slug}`}
                          className="inline-flex h-9 w-fit shrink-0 items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 text-xs font-semibold text-[#F4EB7A] transition-opacity hover:opacity-85"
                        >
                          <span>
                            {ev.priceCents > 0 ? `Ticket · ${formatSgd(ev.priceCents)}` : 'RSVP'}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}

            {/* Structured Decision-Ready Facts */}
            <section className="mt-8">
              <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#737373]">
                Before you show up
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <FactCard
                  icon={<Clock className="h-4 w-4 text-[#0A0A0A]" />}
                  label="Usual schedule"
                  value={community.usualSchedule}
                />
                <FactCard
                  icon={<MapPin className="h-4 w-4 text-[#0A0A0A]" />}
                  label="Meeting area"
                  value={
                    community.meetingPoint
                      ? `${community.meetingPoint} (${community.usualArea})`
                      : community.usualArea
                  }
                />
                <FactCard
                  icon={<Gauge className="h-4 w-4 text-[#0A0A0A]" />}
                  label="Pace & level"
                  value={
                    community.paceOrLevel ||
                    (community.beginnerFriendly
                      ? 'All levels — beginners welcome'
                      : 'Check official page for pace details')
                  }
                />
                <FactCard
                  icon={<DollarSign className="h-4 w-4 text-[#0A0A0A]" />}
                  label="Cost"
                  value={community.priceDetails || formatPriceBadge(community.priceType)}
                />
              </div>
            </section>

            {/* Best for & What to expect */}
            {(community.bestFor || community.whatToExpect) && (
              <section className="mt-8 space-y-4 border-t border-black/10 pt-8">
                {community.bestFor && (
                  <div className="rounded-2xl bg-[#F6F6F5] p-5">
                    <p className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#525252]">
                      <Users className="h-3.5 w-3.5 text-[#0A0A0A]" />
                      Best for
                    </p>
                    <p className="mt-2 text-sm leading-6 text-[#171717]">{community.bestFor}</p>
                  </div>
                )}

                {community.whatToExpect && (
                  <div className="rounded-2xl border border-black/10 bg-white p-5">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#737373]">
                      What to expect on your first session
                    </p>
                    <p className="mt-2 text-sm leading-6 text-[#404040]">
                      {community.whatToExpect}
                    </p>
                  </div>
                )}
              </section>
            )}

            {/* Verification & report footer */}
            <section className="mt-8 flex flex-col gap-3 border-t border-black/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2 text-xs text-[#525252]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0A0A0A]" />
                <p>
                  {upcomingNativeEvents.length > 0 ? 'Host-active' : 'Last confirmed'} on{' '}
                  <span className="font-medium text-[#0A0A0A]">
                    {formatVerifiedFullDate(freshestConfirmedIso)}
                  </span>{' '}
                  ({community.sourceLabel.toLowerCase()}). Schedules can shift—check before heading
                  down.
                </p>
              </div>
              <div className="shrink-0">
                <ReportOutdatedTrigger slug={community.slug} name={community.name} />
              </div>
            </section>
          </div>

          {/* Right Sticky Action Column (Desktop) */}
          <aside className="hidden lg:block">
            <div className="sticky top-24 rounded-2xl border border-black/10 bg-white p-6 shadow-[0_8px_30px_rgba(10,10,10,0.06)]">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#737373]">
                How to join
              </p>
              <p className="mt-2 text-sm leading-6 text-[#404040]">
                Go directly to {community.name}&apos;s official{' '}
                {formatJoinPlatform(community.joinPlatform).toLowerCase()} for their latest meetup
                times and announcements.
              </p>

              <div className="mt-5 space-y-2.5">
                <a
                  href={community.primaryJoinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-85"
                >
                  <span>Join via {formatJoinPlatform(community.joinPlatform)}</span>
                  <ArrowUpRight className="h-4 w-4" />
                </a>

                <DetailSaveButton slug={community.slug} name={community.name} />
              </div>

              {secondaryLinks.length > 0 && (
                <div className="mt-6 border-t border-black/10 pt-5">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                    More official links
                  </p>
                  <ul className="mt-3 space-y-2">
                    {secondaryLinks.map((link) => (
                      <li key={link.href}>
                        <a
                          href={link.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0A0A0A] underline-offset-4 hover:underline"
                        >
                          <span>{link.label}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 text-[#737373]" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <ClubOrganizerPanel slug={community.slug} name={community.name} variant="sidebar" />
            </div>
          </aside>
        </div>

        {/* Mobile Secondary Links + Organizer Claim & Freshness */}
        <div className="mt-8 space-y-4 lg:hidden">
          {secondaryLinks.length > 0 && (
            <div className="rounded-2xl border border-black/10 bg-[#F6F6F5] p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                Official links
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {secondaryLinks.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-black/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#0A0A0A]"
                  >
                    {link.label}
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                ))}
              </div>
            </div>
          )}
          <ClubOrganizerPanel slug={community.slug} name={community.name} variant="inline" />
        </div>

        {/* Similar communities */}
        {similar.length > 0 && (
          <section className="mt-16 border-t border-black/10 pb-16 pt-12">
            <div className="mb-6 flex items-end justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-[#0A0A0A]">
                  Similar communities
                </h2>
                <p className="mt-1 text-sm text-[#525252]">
                  More verified groups worth comparing before you pick one.
                </p>
              </div>
              <Link
                href={`/map?view=clubs&category=${community.category}`}
                className="text-sm font-semibold text-[#0A0A0A] underline underline-offset-4"
              >
                View all
              </Link>
            </div>
            <div className="grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
              {similar.map((item) => (
                <CommunityCard key={item.slug} community={item} />
              ))}
            </div>
          </section>
        )}
      </main>

      <MobileDetailStickyBar
        slug={community.slug}
        name={community.name}
        joinUrl={community.primaryJoinUrl}
        joinPlatform={community.joinPlatform}
      />

      <SiteFooter />
    </div>
  )
}

function FactCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: string
}) {
  return (
    <div className="rounded-2xl border border-black/10 bg-white p-4">
      <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
        {icon}
        <span>{label}</span>
      </div>
      <p className="mt-2 text-sm font-medium leading-snug text-[#0A0A0A]">{value}</p>
    </div>
  )
}
