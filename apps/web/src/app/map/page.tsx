import type { Metadata } from 'next'
import { loadLiveDirectoryData } from '@/lib/live-home-data'
import { LiveRadarHome } from '@/components/directory/LiveRadarHome'

export const revalidate = 30

export const metadata: Metadata = {
  title: 'Live Map',
  description:
    'Explore today’s live runs, padel mixers, outdoor Pilates, and social fitness sessions on the interactive SweatBuddies map.',
  alternates: {
    canonical: '/map',
  },
}

interface MapSearchParams {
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

export default async function LiveMapPage({
  searchParams,
}: {
  searchParams: Promise<MapSearchParams>
}) {
  const [data, params] = await Promise.all([loadLiveDirectoryData(), searchParams])

  const initialBeginner = params.beginner === '1' || params.fit === 'beginner'
  const initialSolo = params.solo === '1' || params.fit === 'solo'
  const initialFree = params.free === '1' || params.price === 'free'
  const wantsClubsMode =
    params.view === 'clubs' ||
    Boolean(params.region || params.when || initialBeginner || initialSolo || initialFree)

  return (
    <LiveRadarHome
      variant="map"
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
  )
}
