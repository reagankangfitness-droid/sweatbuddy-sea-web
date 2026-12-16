import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ArrowDown, MapPin, ThumbsUp } from 'lucide-react'
import { getPublicHostProfile } from '@/lib/public-host-profile'
import { getHostTrustSummary } from '@/lib/host-trust'
import { getAppBaseUrl } from '@/lib/hosted-events'
import { GuestHeader } from '@/components/events/GuestHeader'
import { ProfileGallery } from '@/components/host/ProfileGallery'
import { ProfileSessions } from '@/components/host/ProfileSessions'
import { HostSocialLinks, VerifiedHostBadge } from '@/components/trust/VerifiedHostBadge'
import { SafetyReportButton } from '@/components/trust/SafetyReportButton'
import { JsonLd } from '@/components/seo/JsonLd'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ handle: string }>
  searchParams: Promise<{ view?: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const host = await getPublicHostProfile((await params).handle)
  if (!host) return { title: 'Host not found', robots: { index: false } }
  const title = host.displayName
  const description = host.bio || `See upcoming fitness sessions with ${title} on SweatBuddies.`
  const url = `/h/${host.handle}`
  const lead = host.photos[0]
  const images = lead ? [{ url: lead.src, alt: lead.title }] : undefined
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'website', images },
    twitter: {
      title,
      description,
      card: lead ? 'summary_large_image' : 'summary',
      images: lead ? [lead.src] : undefined,
    },
  }
}

export default async function PublicHostPage({ params, searchParams }: Props) {
  const [{ handle }, query] = await Promise.all([params, searchParams])
  const host = await getPublicHostProfile(handle)
  if (!host) notFound()
  const trust = await getHostTrustSummary(host.id, { publicOnly: true }).catch(() => null)
  const path = `/h/${host.handle}`
  const sameAs = [
    host.instagram ? `https://www.instagram.com/${host.instagram}/` : null,
    host.stravaUrl,
  ].filter(Boolean)
  const feedback =
    trust && trust.feedbackCount > 0 && trust.wouldJoinAgainPct !== null ? trust : null
  const responseLabel = feedback?.feedbackCount === 1 ? 'response' : 'responses'
  const byline = host.organizer
    ? `Hosted by ${host.organizer}`
    : host.displayName !== `@${host.handle}`
      ? `@${host.handle}`
      : null
  const profileJson = {
    '@context': 'https://schema.org',
    '@type': host.isClub ? 'Organization' : 'Person',
    name: host.displayName,
    url: getAppBaseUrl() + path,
    ...(host.bio ? { description: host.bio } : {}),
    ...(sameAs.length ? { sameAs } : {}),
    ...(host.photos.length ? { image: new URL(host.photos[0].src, getAppBaseUrl()).href } : {}),
  }
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#10110F]">
      <JsonLd data={profileJson} />
      <GuestHeader
        backHref="/map"
        backLabel="Explore"
        shareProfile={{ handle: host.handle, title: host.displayName }}
      />
      <main className="mx-auto w-full max-w-[640px] pb-12 [overflow-wrap:anywhere] sm:px-6 sm:pt-7 lg:max-w-[1200px] lg:px-10 lg:pt-8">
        <ProfileGallery photos={host.photos}>
          {trust?.isVerified && (
            <div className="mb-2">
              <VerifiedHostBadge trust={trust} size="md" />
            </div>
          )}
          <h1 className="max-w-4xl text-balance text-[clamp(34px,10vw,54px)] font-semibold leading-[1.02] tracking-[-0.055em] lg:text-[clamp(54px,5vw,72px)]">
            {host.displayName}
          </h1>
          {(host.homeArea || byline) && (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] font-medium leading-snug tracking-[-0.01em] text-white/95 lg:mt-3 lg:gap-x-3 lg:text-[17px]">
              {host.homeArea && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-4 shrink-0 text-[#F4EB7A] lg:size-[18px]" aria-hidden />
                  {host.homeArea}
                </span>
              )}
              {byline && host.homeArea && <span aria-hidden>·</span>}
              {byline && <span>{byline}</span>}
            </div>
          )}
        </ProfileGallery>
        <div className="mx-[5%] mt-5 grid min-w-0 gap-x-12 gap-y-4 sm:mx-0 sm:mt-7 lg:mt-9 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr] xl:gap-x-16 xl:grid-cols-[minmax(0,1fr)_336px]">
          <section
            aria-label="About the host"
            className={`min-w-0 lg:col-start-2 lg:row-start-1 lg:pt-3 ${!host.bio && !feedback && !host.instagram && !host.stravaUrl ? 'max-lg:hidden' : ''}`}
          >
            {(host.bio || host.instagram || host.stravaUrl) && (
              <h2 className="mb-3 hidden text-[20px] font-semibold tracking-[-0.035em] lg:block">
                About
              </h2>
            )}
            {host.bio && (
              <p className="whitespace-pre-line text-[16px] leading-[1.48] tracking-[-0.012em] text-[#353630]">
                {host.bio}
              </p>
            )}
            {feedback && (
              <a
                href="#guest-feedback"
                className="mt-1 inline-flex min-h-11 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] font-semibold tracking-[-0.01em] hover:underline lg:hidden"
              >
                <ThumbsUp className="mr-0.5 size-4" aria-hidden />
                {feedback.wouldJoinAgainPct}% would join again{' '}
                <span className="font-normal text-[#60615B]">
                  ({feedback.feedbackCount} {responseLabel})
                </span>
                <ArrowDown className="size-3.5" aria-hidden />
              </a>
            )}
            <div
              className={`flex flex-wrap items-center gap-2 text-sm text-[#5B5D55] [&_a]:min-h-10 [&_a]:max-w-full ${host.bio ? 'lg:mt-3' : ''}`}
            >
              {host.organizer && <span className="hidden lg:block">@{host.handle}</span>}
              <HostSocialLinks instagram={host.instagram} stravaUrl={host.stravaUrl} />
            </div>
          </section>
          <div className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">
            <ProfileSessions
              path={path}
              upcoming={host.upcoming}
              past={host.past}
              showPast={query.view === 'past'}
            />
          </div>
          <div className="min-w-0 lg:col-start-2 lg:row-start-2">
            {feedback && (
              <section
                id="guest-feedback"
                aria-labelledby="feedback-heading"
                className="scroll-mt-6 border-t border-black/15 pt-5 lg:mt-1"
              >
                <h2 id="feedback-heading" className="text-xl font-semibold tracking-[-0.035em]">
                  Guest feedback
                </h2>
                <div className="mt-4 flex items-center gap-3.5">
                  <p className="shrink-0 whitespace-nowrap text-[40px] max-[355px]:text-[34px] font-semibold leading-none tracking-[-0.055em]">
                    {feedback.wouldJoinAgainPct}%
                  </p>
                  <p className="text-[15px] font-medium leading-snug tracking-tight">
                    would join again
                    <span className="block text-[13px] font-normal text-[#62635D]">
                      {feedback.feedbackCount} {responseLabel} from checked-in guests
                    </span>
                  </p>
                </div>
                {feedback.topVibeTags.length > 0 && (
                  <ul className="mt-5 space-y-3.5">
                    {feedback.topVibeTags.map((tag) => (
                      <li
                        key={tag.slug}
                        className="flex items-center justify-between gap-3 text-[14px]"
                      >
                        <span className="min-w-0 flex-1">{tag.label}</span>
                        <span
                          className="h-[5px] w-[34%] overflow-hidden rounded-full bg-black/10"
                          aria-hidden
                        >
                          <span
                            className="block h-full rounded-full bg-[#494F39]"
                            style={{
                              width:
                                Math.min(100, (100 * tag.count) / feedback.feedbackCount) + '%',
                            }}
                          />
                        </span>
                        <span className="w-6 text-right text-[13px] font-medium tabular-nums">
                          {tag.count}
                          <span className="sr-only"> responses</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
            <div
              className={`flex flex-wrap items-center justify-between gap-x-3 border-t border-black/10 pt-3 text-[13px] text-[#66675F] [&_button]:min-h-11 ${feedback ? 'mt-6' : ''}`}
            >
              {host.organizer && <span className="lg:hidden">@{host.handle}</span>}
              <SafetyReportButton hostId={host.id} targetLabel={host.displayName} />
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
