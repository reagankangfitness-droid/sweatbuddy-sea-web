import type { Metadata } from 'next'
import { getPublishedCommunities } from '@/lib/directory'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { SavedCommunitiesView } from '@/components/directory/SavedCommunitiesView'

export const revalidate = 60

export const metadata: Metadata = {
  title: 'Saved Communities',
  description: 'Your bookmarked Singapore fitness communities on SweatBuddies.',
}

export default async function SavedPage() {
  const communities = await getPublishedCommunities()
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#0A0A0A]">
      <SiteHeader />
      <SavedCommunitiesView communities={communities} />
      <SiteFooter />
    </div>
  )
}
