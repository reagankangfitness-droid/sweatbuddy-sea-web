import type { Metadata } from 'next'
import { loadLiveDirectoryData } from '@/lib/live-home-data'
import { HostLanding } from '@/components/directory/HostLanding'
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

// URL filters (?q=, ?category= ...) are applied in the browser by LiveRadarHome, so this page
// has no per-request input: it renders once per revalidate window and is served from the edge cache.
export default async function HomePage() {
  const data = await loadLiveDirectoryData()

  return (
    <>
      <JsonLd data={HOME_JSON_LD} />
      <HostLanding />
      <LiveRadarHome
        variant="home"
        liveEvents={data.liveEvents}
        scrubberDays={data.scrubberDays}
        communities={data.communities}
        serverNowMs={data.nowMs}
        initialActivityPulse={data.initialActivityPulse}
      />
    </>
  )
}
