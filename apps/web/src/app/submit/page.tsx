import type { Metadata } from 'next'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { SubmitCommunityForm } from '@/components/directory/SubmitCommunityForm'

export const metadata: Metadata = {
  title: 'Suggest or Update a Community',
  description:
    'Recommend an active Singapore fitness community or request an update to an existing SweatBuddies listing.',
}

export default async function SubmitPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; club?: string }>
}) {
  const params = await searchParams
  const initialMode = params.mode === 'update' ? 'update' : 'suggest'
  const initialClubSlug = params.club ?? ''

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-12 sm:px-6">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#737373]">
          Singapore Directory
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-[#0A0A0A]">
          Suggest or update a community
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#525252]">
          Know an independent or outdoor Singapore run club, racquet sports group, social fitness
          collective, or outdoor mat Pilates community? Send their official link and we&apos;ll
          verify and add them.
        </p>

        <div className="mt-8">
          <SubmitCommunityForm initialMode={initialMode} initialClubSlug={initialClubSlug} />
        </div>
      </main>

      <SiteFooter />
    </div>
  )
}
