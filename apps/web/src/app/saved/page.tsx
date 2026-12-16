import type { Metadata } from 'next'
import { loadLiveDirectoryData } from '@/lib/live-home-data'
import { savedListings } from '@/lib/saved-directory'
import { GuestHeader } from '@/components/events/GuestHeader'
import { SavedCommunitiesView } from '@/components/directory/SavedCommunitiesView'

export const revalidate = 30

export const metadata: Metadata = {
  title: 'Saved clubs',
  description: 'See your saved clubs and their upcoming sessions.',
  robots: { index: false, follow: false },
}

export default async function SavedPage() {
  const { communities, liveEvents, nowMs } = await loadLiveDirectoryData()
  return (
    <div className="min-h-dvh bg-[#FAF9F6] text-[#10110F]">
      <GuestHeader backHref="/map" backLabel="Explore" />
      <SavedCommunitiesView {...savedListings(communities, liveEvents)} serverNowMs={nowMs} />
    </div>
  )
}
