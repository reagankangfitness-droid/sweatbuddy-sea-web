import type { Metadata } from 'next'
import { loadLiveDirectoryData } from '@/lib/live-home-data'
import { LiveRadarHome } from '@/components/directory/LiveRadarHome'
import { JsonLd } from '@/components/seo/JsonLd'

export const revalidate = 30

export const metadata: Metadata = {
  alternates: {
    canonical: '/',
  },
}

const HOME_JSON_LD = [
  {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'SweatBuddies',
    alternateName: 'sweatbuddies',
    url: 'https://www.sweatbuddies.co',
    logo: 'https://www.sweatbuddies.co/icon-192.png?v=3',
    description:
      'One link for run clubs, outdoor Pilates pop-ups, racquet mixers, and fitness crews — RSVPs, pace groups, inline waivers, payouts, and live map discovery.',
  },
  {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'SweatBuddies',
    url: 'https://www.sweatbuddies.co',
    potentialAction: {
      '@type': 'SearchAction',
      target: 'https://www.sweatbuddies.co/map?q={search_term_string}',
      'query-input': 'required name=search_term_string',
    },
  },
]

interface HomeSearchParams {
  view?: string
  q?: string
  category?: string
  region?: string
  when?: string
  beginner?: string
  solo?: string
  free?: string
  fit?: string
  price?: string
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<HomeSearchParams>
}) {
  const [data, params] = await Promise.all([loadLiveDirectoryData(), searchParams])

  const initialBeginner = params.beginner === '1' || params.fit === 'beginner'
  const initialSolo = params.solo === '1' || params.fit === 'solo'
  const initialFree = params.free === '1' || params.price === 'free'
  const wantsClubsMode =
    params.view === 'clubs' ||
    Boolean(params.region || params.when || initialBeginner || initialSolo || initialFree)

  return (
    <>
      <JsonLd data={HOME_JSON_LD} />
      <LiveRadarHome
        variant="home"
        liveEvents={data.liveEvents}
        scrubberDays={data.scrubberDays}
        communities={data.communities}
        serverNowMs={data.nowMs}
        initialActivityPulse={data.initialActivityPulse}
        initialMode={wantsClubsMode ? 'clubs' : 'live'}
        initialQuery={params.q ?? ''}
        initialCategory={params.category ?? null}
        initialRegion={params.region ?? null}
        initialWhen={params.when ?? null}
        initialBeginner={initialBeginner}
        initialSolo={initialSolo}
        initialFree={initialFree}
      />
    </>
  )
}
