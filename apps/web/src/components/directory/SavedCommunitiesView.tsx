'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { Bookmark, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { DirectoryCommunity } from '@/lib/directory'
import { useSavedCommunities } from '@/lib/saved-communities'
import { CommunityCard } from './CommunityCard'

export function SavedCommunitiesView({
  communities,
}: {
  communities: DirectoryCommunity[]
}) {
  const { savedSlugs, hydrated, clearSaved } = useSavedCommunities()

  const savedCommunities = useMemo(() => {
    const bySlug = new Map(communities.map((item) => [item.slug, item]))
    return savedSlugs
      .map((slug) => bySlug.get(slug))
      .filter((item): item is DirectoryCommunity => Boolean(item))
  }, [communities, savedSlugs])

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-black/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#737373]">
            Shortlist
          </p>
          <h1 className="mt-1.5 text-3xl font-semibold tracking-[-0.03em] text-[#0A0A0A]">
            Saved communities
          </h1>
          <p className="mt-1.5 text-sm text-[#525252]">
            Stored locally in this browser—no sign-in required.
          </p>
        </div>

        {hydrated && savedCommunities.length > 0 && (
          <button
            type="button"
            onClick={() => {
              clearSaved()
              toast('Cleared saved list')
            }}
            className="inline-flex items-center gap-1.5 self-start rounded-full border border-black/15 px-4 py-2 text-xs font-semibold text-[#525252] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear all
          </button>
        )}
      </div>

      {!hydrated ? (
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="space-y-3">
              <div className="aspect-[4/3] animate-pulse rounded-2xl bg-[#F6F6F5]" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-[#F6F6F5]" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-[#F6F6F5]" />
            </div>
          ))}
        </div>
      ) : savedCommunities.length > 0 ? (
        <div className="mt-8 grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
          {savedCommunities.map((community) => (
            <CommunityCard key={community.slug} community={community} />
          ))}
        </div>
      ) : (
        <div className="mt-10 rounded-2xl border border-black/10 bg-[#F6F6F5] px-6 py-16 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-black/10 bg-white">
            <Bookmark className="h-5 w-5 text-[#0A0A0A]" />
          </div>
          <h2 className="mt-4 text-lg font-semibold tracking-tight text-[#0A0A0A]">
            No saved communities yet
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-[#525252]">
            Tap the bookmark icon on any club in the directory to build your Singapore shortlist.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center rounded-full bg-[#0A0A0A] px-6 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-85"
          >
            Browse directory
          </Link>
        </div>
      )}
    </main>
  )
}
