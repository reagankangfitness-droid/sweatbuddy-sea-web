import type { Metadata } from 'next'
import { loadLiveDirectoryData } from '@/lib/live-home-data'
import { LiveRadarHome } from '@/components/directory/LiveRadarHome'

export const revalidate = 30

export const metadata: Metadata = {
  title: 'Live Map',
  description:
    'Explore today’s live runs, padel mixers, outdoor Pilates, and social fitness sessions on the interactive SweatBuddies map.',
  alternates: {
    canonical: '/map/live',
  },
}

// URL filters (?q=, ?category= ...) are applied in the browser by LiveRadarHome, so this page
// has no per-request input: it renders once per revalidate window and is served from the edge cache.
export default async function LiveMapPage() {
  const data = await loadLiveDirectoryData()

  return (
    <>
      <LiveRadarHome
        variant="map"
        liveEvents={data.liveEvents}
        scrubberDays={data.scrubberDays}
        communities={data.communities}
        serverNowMs={data.nowMs}
        initialActivityPulse={data.initialActivityPulse}
      />
    </>
  )
}
