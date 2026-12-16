import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  CircleDollarSign,
  Gauge,
  MapPin,
  Sprout,
  UsersRound,
} from 'lucide-react'
import {
  formatVerifiedFullDate,
  getCommunityBySlug,
  getSimilarCommunities,
  type DirectoryCommunity,
} from '@/lib/directory'
import { formatPriceBadge, getCategoryLabel } from '@/lib/directory-constants'
import { clubArea, savedListings } from '@/lib/saved-directory'
import { loadClubSchedule } from '@/lib/club-schedule'
import { clubLinks, clubPhotos } from '@/lib/club-page'
import { ClubHeader } from '@/components/directory/ClubDirectoryBack'
import { ClubGallery } from '@/components/directory/ClubGallery'
import { ClubSchedule } from '@/components/directory/ClubSchedule'
import { ClubOrganizerPanel } from '@/components/directory/ClubOrganizerPanel'
import { CommunityCard } from '@/components/directory/CommunityCard'
import { ReportOutdatedTrigger } from '@/components/directory/CommunityDetailActions'
import { JsonLd } from '@/components/seo/JsonLd'

export const revalidate = 60

export function generateStaticParams() {
  return []
}

interface PageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const community = await getCommunityBySlug(slug)
  if (!community) return { title: 'Community not found' }
  return {
    title: `${community.name} — ${getCategoryLabel(community.category)}`,
    description: `${community.usualSchedule} · ${community.meetingPoint || community.usualArea}. ${community.description}`,
    alternates: { canonical: `/communities/${community.slug}` },
  }
}

function Introduction({ club, showCategory }: { club: DirectoryCommunity; showCategory: boolean }) {
  const price = formatPriceBadge(club.priceType)
  return (
    <div className="[overflow-wrap:anywhere]">
      {showCategory && (
        <p className="mb-3 hidden w-fit rounded-full bg-[#EFEDE4] px-3 py-1.5 text-[13px] font-medium lg:block">
          {getCategoryLabel(club.category)}
        </p>
      )}
      <h1 className="text-balance text-[clamp(32px,9.4vw,44px)] font-semibold leading-[1.04] tracking-[-0.058em] lg:text-[clamp(42px,4vw,54px)]">
        {club.name}
      </h1>
      <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] font-medium tracking-[-0.015em] text-[#50524B] sm:text-[15px]">
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="size-4 shrink-0" aria-hidden />
          {clubArea(club)}
        </span>
        {price !== 'Check details' && <span>· &nbsp;{price}</span>}
      </p>
      <p className="mt-4 whitespace-pre-line text-[16px] leading-[1.5] tracking-[-0.012em] text-[#373933] sm:text-[17px]">
        {club.description}
      </p>
      {(club.beginnerFriendly || club.soloFriendly) && (
        <ul
          aria-label="Who can join"
          className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-medium tracking-[-0.01em] sm:text-[14px]"
        >
          {club.beginnerFriendly && (
            <li className="flex items-center gap-1.5">
              <Sprout className="size-[17px] text-[#346348]" aria-hidden />
              Beginner-friendly
            </li>
          )}
          {club.soloFriendly && (
            <li className="flex items-center gap-1.5">
              <UsersRound className="size-[17px] text-[#346348]" aria-hidden />
              Solo-friendly
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

function FirstVisit({ club }: { club: DirectoryCommunity }) {
  const facts = [
    { label: 'Usual schedule', value: club.usualSchedule, icon: CalendarDays },
    { label: 'Where to meet', value: club.meetingPoint || club.usualArea, icon: MapPin },
    {
      label: 'Pace & level',
      value: club.paceOrLevel || (club.beginnerFriendly ? 'Beginners welcome' : null),
      icon: Gauge,
    },
    {
      label: 'Cost',
      value: club.priceDetails || formatPriceBadge(club.priceType),
      icon: CircleDollarSign,
    },
  ]
  return (
    <div className="space-y-5 pb-1 text-[15px] leading-[1.55] tracking-[-0.01em] text-[#4C4E47] [overflow-wrap:anywhere]">
      {club.whatToExpect && (
        <div>
          <h3 className="mb-1.5 text-[19px] font-semibold leading-tight tracking-[-0.035em] text-[#121310]">
            What to expect
          </h3>
          <p>{club.whatToExpect}</p>
        </div>
      )}
      {club.bestFor && (
        <div>
          <h3 className="mb-1.5 text-[19px] font-semibold leading-tight tracking-[-0.035em] text-[#121310]">
            Who it’s for
          </h3>
          <p>{club.bestFor}</p>
        </div>
      )}
      <dl className="space-y-5">
        {facts.map(
          ({ label, value, icon: Icon }) =>
            value && (
              <div key={label} className="relative pl-8">
                <dt className="mb-1 font-semibold tracking-[-0.02em] text-[#10110F]">
                  <Icon className="absolute left-0 top-0.5 size-5" strokeWidth={1.7} aria-hidden />
                  {label}
                </dt>
                <dd className="whitespace-pre-line">{value}</dd>
              </div>
            ),
        )}
      </dl>
    </div>
  )
}

export default async function CommunityDetailPage({ params }: PageProps) {
  const { slug } = await params
  const club = await getCommunityBySlug(slug)
  if (!club) notFound()
  const [similar, { events, nowMs, freshestConfirmedIso }] = await Promise.all([
    getSimilarCommunities(club, 3),
    loadClubSchedule(club),
  ])
  const category = getCategoryLabel(club.category)
  const links = clubLinks(club)
  const photos = clubPhotos(club, events)
  const listings = savedListings([club], events)
  const sameAs = links
    .filter((link) => !link.href.startsWith('/') && link.label !== 'WhatsApp')
    .map((link) => link.href)
  const clubJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SportsOrganization',
    name: club.name,
    description: club.description,
    sport: category,
    areaServed: club.usualArea,
    url: `https://www.sweatbuddies.co/communities/${club.slug}`,
    ...(sameAs.length ? { sameAs } : {}),
  }
  return (
    <div className="min-h-dvh bg-[#FAF9F6] pb-[calc(108px+env(safe-area-inset-bottom))] text-[#10110F] lg:pb-14">
      <JsonLd data={clubJsonLd} />
      <ClubHeader slug={club.slug} name={club.name} />
      <main className="mx-auto w-full max-w-[1320px] sm:px-[5%] sm:pt-6 lg:px-[4.4%] lg:pt-7">
        <ClubSchedule
          gallery={<ClubGallery photos={photos} category={category} slug={club.slug} />}
          singlePhoto={photos.length === 1}
          club={listings.communities[0]}
          events={listings.events}
          official={links[0]}
          usualSchedule={club.usualSchedule}
          serverNowMs={nowMs}
          intro={<Introduction club={club} showCategory={photos.length === 1} />}
          firstVisit={<FirstVisit club={club} />}
        />
        <div className="mx-auto max-w-[650px] px-[5%] sm:px-0 lg:max-w-none">
          <section
            aria-label="Club information"
            className="mt-6 border-t border-black/15 pt-5 lg:mt-10 lg:pt-7"
          >
            {links.length > 0 && (
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <h2 className="mr-3 w-full text-[20px] font-semibold tracking-[-0.04em] sm:w-auto sm:text-[22px]">
                  Club links
                </h2>
                {links.map(({ label, href }) => (
                  <a
                    key={href}
                    href={href}
                    {...(href.startsWith('/')
                      ? {}
                      : { target: '_blank', rel: 'noopener noreferrer' })}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-black/15 bg-white px-4 text-[14px] font-medium hover:border-black/55"
                  >
                    {label}
                    {href.startsWith('/') ? (
                      <ArrowRight className="size-4" aria-hidden />
                    ) : (
                      <ArrowUpRight className="size-4" aria-hidden />
                    )}
                  </a>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px] leading-relaxed text-[#5E6057]">
              <p>
                {freshestConfirmedIso
                  ? `Last checked ${formatVerifiedFullDate(freshestConfirmedIso)} · `
                  : ''}
                {club.sourceLabel}
                {photos.length === 1 && photos[0].credit && (
                  <a
                    className="block py-2 underline underline-offset-4 lg:hidden"
                    href={photos[0].credit.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Photo by {photos[0].credit.label}
                  </a>
                )}
              </p>
              <ReportOutdatedTrigger name={club.name} slug={club.slug} />
            </div>
            <details className="group mt-3 border-y border-black/10">
              <summary className="flex min-h-[55px] cursor-pointer list-none items-center justify-between text-[15px] font-semibold tracking-[-0.015em] [&::-webkit-details-marker]:hidden">
                Organiser tools
                <ChevronDown className="size-[18px] group-open:rotate-180" aria-hidden />
              </summary>
              <div className="pb-5">
                <ClubOrganizerPanel name={club.name} slug={club.slug} />
              </div>
            </details>
          </section>
          {similar.length > 0 && (
            <section className="mt-8 lg:mt-10">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-[25px] font-semibold leading-tight tracking-[-0.045em] sm:text-[30px]">
                  Similar clubs
                </h2>
                <Link
                  href={`/map?view=clubs&category=${encodeURIComponent(club.category)}`}
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium hover:underline"
                >
                  See all
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </div>
              <div className="grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
                {similar.map((item) => (
                  <CommunityCard key={item.slug} community={item} />
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  )
}
