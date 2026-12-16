import type { Metadata } from 'next'
import { HostWorkspaceHeader } from '@/components/host/HostWorkspaceHeader'
import { OrganiserSetup } from '@/components/host/setup/OrganiserSetup'
import { getCurrentHost } from '@/lib/host-auth'
import { getClubClaimStatus } from '@/lib/host-onboarding'
import {
  getCommunityBySlug,
  getPublishedCommunities,
  type DirectoryCommunity,
} from '@/lib/directory'
import { sanitizeCoverImageUrl } from '@/lib/hosted-events'
import { findHostSessionTemplate } from '@/lib/host-session-templates'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'Organiser setup',
  robots: { index: false, follow: false },
}

function setupClub({ slug, name, usualArea, coverImage, category }: DirectoryCommunity) {
  const cover = sanitizeCoverImageUrl(coverImage)
  return { slug, name, usualArea, category, cover: cover?.startsWith('poster:') ? null : cover }
}

type Query = { club?: string; step?: string; vibe?: string }

export default async function SetupPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [host, query] = await Promise.all([getCurrentHost(), searchParams])
  const slug = typeof query.club === 'string' ? query.club.trim().slice(0, 160) : ''
  const club = slug ? await getCommunityBySlug(slug) : null
  const status = host && club ? await getClubClaimStatus(host.email, club.slug) : 'none'
  const step = query.step === 'profile' || query.step === 'session' ? query.step : 'club'
  const needsPicker = !club && (step === 'club' || Boolean(slug))
  const options = needsPicker ? await getPublishedCommunities() : []
  const account = host && {
    name: host.name ?? '',
    clubName: host.clubName ?? '',
    homeArea: host.homeArea ?? '',
    bio: host.bio ?? '',
    email: host.email,
    handle: host.handle,
  }
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#11120F]">
      <HostWorkspaceHeader host={account} roster={Boolean(host)} backToClub={club?.slug} />
      <main
        id="organiser-setup"
        className="mx-auto w-full max-w-[620px] px-[5%] pb-10 pt-4 sm:px-8 sm:pt-6 lg:max-w-[1170px] lg:px-12 lg:pb-14 lg:pt-[clamp(34px,6vh,70px)]"
      >
        <OrganiserSetup
          key={JSON.stringify([club?.slug, slug, step, account?.email, status])}
          host={account}
          club={club && { ...setupClub(club), description: club.description }}
          options={options.map(setupClub)}
          missingClub={Boolean(slug && !club)}
          initialStatus={status}
          requestedStep={step}
          initialTemplate={
            findHostSessionTemplate(query.vibe)?.id ?? (step === 'session' ? '' : undefined)
          }
        />
      </main>
    </div>
  )
}
