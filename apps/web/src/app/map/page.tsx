import type { Metadata } from 'next'
import { loadLiveDirectoryData } from '@/lib/live-home-data'
import { ExploreDirectory } from '@/components/directory/ExploreDirectory'

export const revalidate = 30
export const metadata: Metadata = {
  title: 'Explore Singapore',
  description:
    'Find a run, racquet game, fitness session or Pilates class in Singapore. Browse upcoming dates and discover clubs near you.',
  alternates: { canonical: '/map' },
}

export default async function ExplorePage() {
  const data = await loadLiveDirectoryData()
  return (
    <ExploreDirectory events={data.liveEvents} clubs={data.communities} serverNowMs={data.nowMs} />
  )
}
