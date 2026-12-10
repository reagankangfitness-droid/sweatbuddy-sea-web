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
    toast(nextSaved ? `Saved ${community.name}` : `Removed ${community.name}`)
  }

  return (
    <article
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={`group flex min-w-0 flex-col rounded-2xl transition-all ${
        highlighted ? 'ring-2 ring-[#0A0A0A] ring-offset-4 ring-offset-white' : ''
      }`}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#F6F6F5]">
        <Link href={`/communities/${community.slug}`} className="block h-full w-full">
          <CommunityCover
            src={community.coverImage}
            name={community.name}
            category={community.category}
            sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
            className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        </Link>

        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-white/95 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0A0A0A] shadow-sm backdrop-blur-sm">
            {getCategoryLabel(community.category)}
          </span>
          {community.priceType === 'free' && (
            <span className="rounded-full bg-[#0A0A0A]/85 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur-sm">
              Free
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleBookmark}
          aria-label={saved ? `Remove ${community.name} from saved` : `Save ${community.name}`}
          aria-pressed={saved}
          className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border transition-all ${
            saved
              ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white shadow-md'
              : 'border-black/10 bg-white/95 text-[#0A0A0A] shadow-sm backdrop-blur-sm hover:scale-105 hover:bg-white'
          }`}
        >
          <Bookmark className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} />
        </button>
      </div>

      <Link href={`/communities/${community.slug}`} className="mt-3 flex min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <h2 className="min-w-0 truncate text-[16px] font-semibold leading-snug tracking-[-0.015em] text-[#0A0A0A] group-hover:underline group-hover:underline-offset-4">
            {community.name}
          </h2>
          <span className="shrink-0 font-mono text-[11px] text-[#737373]">
            {getRegionLabel(community.region).split('&')[0].trim()}
          </span>
        </div>

        <div className="mt-1.5 min-w-0 space-y-1 text-[13px] text-[#525252]">
          <p className="flex min-w-0 items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 shrink-0 text-[#737373]" />
            <span className="truncate">{community.usualSchedule}</span>
          </p>
          <p className="flex min-w-0 items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#737373]" />
            <span className="truncate">{community.meetingPoint || community.usualArea}</span>
          </p>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-[#525252]">
          {community.beginnerFriendly && (
            <span className="rounded-full bg-[#F6F6F5] px-2.5 py-0.5 text-[#0A0A0A]">
              First-timer friendly
            </span>
          )}
          {community.soloFriendly && (
            <span className="rounded-full bg-[#F6F6F5] px-2.5 py-0.5">
              Solo-friendly
            </span>
          )}
          {community.priceType !== 'free' && (
            <span className="rounded-full bg-[#F6F6F5] px-2.5 py-0.5">
              {formatPriceBadge(community.priceType)}
            </span>
          )}
        </div>
      </Link>
    </article>
  )
}
