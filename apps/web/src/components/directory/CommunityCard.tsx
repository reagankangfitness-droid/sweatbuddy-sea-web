'use client'

import Link from 'next/link'
import { Bookmark, Clock, MapPin } from 'lucide-react'
import { toast } from 'sonner'
import type { DirectoryCommunity } from '@/lib/directory'
import {
  formatPriceBadge,
  getCategoryLabel,
  getRegionLabel,
} from '@/lib/directory-constants'
import { useSavedCommunities } from '@/lib/saved-communities'
import { CommunityCover } from '@/components/directory/CommunityCover'

interface CommunityCardProps {
  community: DirectoryCommunity
  highlighted?: boolean
  onMouseEnter?: () => void
  onMouseLeave?: () => void
}

export function CommunityCard({
  community,
  highlighted = false,
  onMouseEnter,
  onMouseLeave,
}: CommunityCardProps) {
  const { isSaved, toggleSaved } = useSavedCommunities()
  const saved = isSaved(community.slug)

  function handleBookmark(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault()
    event.stopPropagation()
    const nextSaved = toggleSaved(community.slug)
    toast(nextSaved ? `SAVED // ${community.name}` : `REMOVED // ${community.name}`)
  }

  return (
    <article
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={`group flex min-w-0 flex-col rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white transition-all duration-150 ${
        highlighted
          ? '-translate-x-[2px] -translate-y-[2px] shadow-[5px_5px_0_#0A0A0A] ring-2 ring-[#CCFF00]'
          : 'shadow-[3px_3px_0_#0A0A0A] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[4px_4px_0_#0A0A0A]'
      }`}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden border-b-[1.5px] border-[#0A0A0A] bg-[#EBEAE4]">
        <Link href={`/communities/${community.slug}`} className="block h-full w-full">
          <CommunityCover
            src={community.coverImage}
            name={community.name}
            category={community.category}
            sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
            className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        </Link>

        <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          <span className="rounded-[2px] border border-[#0A0A0A] bg-white px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0A0A0A] shadow-[2px_2px_0_#0A0A0A]">
            [{getCategoryLabel(community.category)}]
          </span>
          {community.priceType === 'free' && (
            <span className="rounded-[2px] border border-[#0A0A0A] bg-[#CCFF00] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0A0A0A] shadow-[2px_2px_0_#0A0A0A]">
              FREE
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleBookmark}
          aria-label={saved ? `Remove ${community.name} from saved` : `Save ${community.name}`}
          aria-pressed={saved}
          className={`absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-[2px] border-[1.5px] border-[#0A0A0A] shadow-[2px_2px_0_#0A0A0A] transition-colors ${
            saved
              ? 'bg-[#0A0A0A] text-[#CCFF00]'
              : 'bg-white text-[#0A0A0A] hover:bg-[#CCFF00]'
          }`}
        >
          <Bookmark className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} />
        </button>
      </div>

      <Link href={`/communities/${community.slug}`} className="flex min-w-0 flex-1 flex-col p-3.5">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <h2 className="min-w-0 truncate text-[16px] font-bold leading-snug tracking-[-0.02em] text-[#0A0A0A] group-hover:text-[#0038FF] group-hover:underline group-hover:underline-offset-4">
            {community.name}
          </h2>
          <span className="shrink-0 font-mono text-[10px] font-bold uppercase tracking-wider text-[#525252]">
            {getRegionLabel(community.region).split('&')[0].trim()}
          </span>
        </div>

        <div className="mt-2 min-w-0 space-y-1 border-t border-black/15 pt-2 text-[12px] text-[#404040]">
          <p className="flex min-w-0 items-center gap-1.5 font-mono">
            <Clock className="h-3.5 w-3.5 shrink-0 text-[#0A0A0A]" />
            <span className="truncate">{community.usualSchedule}</span>
          </p>
          <p className="flex min-w-0 items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0A0A0A]" />
            <span className="truncate">{community.meetingPoint || community.usualArea}</span>
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0A0A0A]">
          {community.beginnerFriendly && (
            <span className="rounded-[2px] border border-black/25 bg-[#F6F5F0] px-2 py-0.5">
              First-timer ok
            </span>
          )}
          {community.soloFriendly && (
            <span className="rounded-[2px] border border-black/25 bg-[#F6F5F0] px-2 py-0.5">
              Solo ok
            </span>
          )}
          {community.priceType !== 'free' && (
            <span className="rounded-[2px] border border-black/25 bg-[#EBEAE4] px-2 py-0.5">
              {formatPriceBadge(community.priceType)}
            </span>
          )}
        </div>
      </Link>
    </article>
  )
}
