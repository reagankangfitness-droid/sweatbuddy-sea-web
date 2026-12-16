'use client'

import Link from 'next/link'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowUpRight, Bookmark, CalendarDays, ChevronRight, Clock3, MapPin, X } from 'lucide-react'
import type { DirectoryCommunity } from '@/lib/directory'
import { formatJoinPlatform, formatPriceBadge, getCategoryLabel } from '@/lib/directory-constants'
import { discoveryDayLabel, distanceTo, type LocationPoint } from '@/lib/explore-directory'
import type { SavedClub, SavedEvent } from '@/lib/saved-directory'
import type { LiveMapEvent } from '@/lib/live-map'
import { CommunityCover } from './CommunityCover'

export type DiscoveryRow = LiveMapEvent | DirectoryCommunity
export function resultId(row: DiscoveryRow) {
  return 'source' in row ? row.id : row.slug
}

function time(event: LiveMapEvent, now: number) {
  if (Date.parse(event.startsAtIso) <= now) return 'Happening now'
  return (
    discoveryDayLabel(event.date, now) +
    ' · ' +
    new Date(event.startsAtIso).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'Asia/Singapore',
      hour12: true,
    })
  )
}
export function sessionPrice(event: SavedEvent, club?: SavedClub) {
  if (event.priceCents === 0) return 'Free'
  if (event.priceCents != null)
    return 'S$' + (event.priceCents / 100).toFixed(event.priceCents % 100 ? 2 : 0)
  return club && club.priceType ? formatPriceBadge(club.priceType) : 'Check price'
}
export function sessionAvailability(event: SavedEvent) {
  if (!event.hostedEventSlug) return ''
  if (event.isFull) return 'Waitlist'
  if (event.spotsLeft != null)
    return event.spotsLeft === 1 ? '1 spot left' : event.spotsLeft + ' spots left'
  if (event.groupCount) return event.groupCount + ' groups'
  return 'Open'
}

export function ClubSession({
  event,
  club,
  children,
  back,
}: {
  event: SavedEvent
  club?: SavedClub
  back?: string
  children: React.ReactNode
}) {
  const destination = event.externalUrl || club?.primaryJoinUrl
  const url = destination && /^https?:\/\//i.test(destination) ? destination : null
  const platform = formatJoinPlatform(event.joinPlatform)
  const date = new Date(event.startsAtIso).toLocaleDateString('en-SG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Singapore',
  })
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>{children}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[65] bg-black/55 backdrop-blur-sm" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-[66] mx-auto max-h-[92dvh] max-w-[510px] overflow-y-auto overscroll-contain rounded-t-[26px] bg-[#FAF9F6] text-[#121310] outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-[26px]"
        >
          <div className="relative aspect-[2/1] overflow-hidden bg-[#E8E6DF]">
            <CommunityCover
              src={event.coverImage}
              name={event.clubName}
              category={event.category}
              sizes="510px"
              priority
            />
            <Dialog.Close
              aria-label="Close session"
              className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-white"
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between gap-4 text-sm font-medium">
              {club && back ? (
                <Link
                  href={`/communities/${club.slug}?back=${encodeURIComponent(back)}`}
                  className="underline underline-offset-4"
                >
                  {event.clubName}
                </Link>
              ) : (
                event.clubName
              )}
              <span>{sessionPrice(event, club)}</span>
            </div>
            <Dialog.Title className="mb-5 mt-3 text-[28px] font-semibold leading-[1.09] tracking-[-0.05em]">
              {event.title}
            </Dialog.Title>
            <div className="space-y-3 text-[15px] tracking-tight">
              <p className="flex items-center gap-3">
                <CalendarDays className="size-[18px] shrink-0" aria-hidden />
                {date}
              </p>
              <p className="flex items-center gap-3">
                <Clock3 className="size-[18px] shrink-0" aria-hidden />
                {event.timeLabel} SGT
              </p>
              <p className="flex items-start gap-3">
                <MapPin className="mt-0.5 size-[18px] shrink-0" aria-hidden />
                {event.place}
              </p>
            </div>
            {event.note && (
              <p className="mt-4 whitespace-pre-line break-words text-sm text-black/70">
                {event.note}
              </p>
            )}
            <p className="mb-3 mt-5 border-t border-black/10 pt-5 text-sm text-[#5D5E58]">
              Check availability and confirm your place directly with {event.clubName}.
            </p>
            {url ? (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-[52px] items-center justify-center gap-2 rounded-full bg-[#F4EB7A] font-semibold tracking-tight"
              >
                {platform === 'Official page' ? 'Visit official page' : 'Continue to ' + platform}
                <ArrowUpRight className="size-5" aria-hidden />
              </a>
            ) : club && back ? (
              <Link
                className="flex h-[52px] items-center justify-center rounded-full bg-[#F4EB7A] font-semibold"
                href={`/communities/${club.slug}?back=${encodeURIComponent(back)}`}
              >
                View club
              </Link>
            ) : null}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

type Props = {
  row: DiscoveryRow
  club?: DirectoryCommunity
  now: number
  point: LocationPoint | null
  back: string
  priority?: boolean
  compact?: boolean
  saved?: boolean
  onSave: (slug: string) => void
}

export function DiscoveryCard({
  row,
  club,
  now,
  point,
  back,
  priority,
  compact = false,
  saved,
  onSave,
}: Props) {
  const event = 'source' in row ? row : null
  const community = 'slug' in row ? row : null
  const title = 'source' in row ? row.title : row.name
  const cost = event ? sessionPrice(event, club) : formatPriceBadge(community?.priceType)
  const spots = event ? sessionAvailability(event) : ''
  const place = 'source' in row ? row.place : row.usualArea
  const distance = point ? distanceTo(point, row).toFixed(1) + ' km · ' : ''
  const href = event?.hostedEventSlug
    ? `/e/${event.hostedEventSlug}${back === '/map' ? '' : '?from=explore&back=' + encodeURIComponent(back)}`
    : community
      ? `/communities/${community.slug}?back=${encodeURIComponent(back)}`
      : null
  const label = event ? time(event, now) : getCategoryLabel(row.category)
  const info = event ? event.clubName : community?.usualSchedule
  const external = event && !event.hostedEventSlug
  const view = (
    <>
      <span
        className={`relative block shrink-0 overflow-hidden bg-[#E8E7E1] ${compact ? 'size-[85px] rounded-[14px] sm:size-[94px]' : 'aspect-[1.72] w-full rounded-[19px] sm:rounded-[22px]'}`}
      >
        <CommunityCover
          src={row.coverImage}
          name={title}
          category={row.category}
          priority={priority}
          variant={compact ? 'thumb' : 'card'}
          sizes={
            compact
              ? '96px'
              : '(min-width: 1400px) 410px, (min-width: 1024px) 31vw, (min-width: 640px) 46vw, 92vw'
          }
          className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.04]"
        />
        {!compact && (
          <span className="absolute left-3 top-3 rounded-full bg-[#10100E]/80 px-3 py-1.5 text-[12px] font-medium leading-4 text-white backdrop-blur-md">
            {event ? getCategoryLabel(row.category) : cost}
          </span>
        )}
      </span>
      <span className={`block min-w-0 flex-1 ${compact ? '' : 'pt-3.5'}`}>
        <span
          className={`flex items-center justify-between gap-2 font-semibold tracking-[-0.02em] ${compact ? 'text-[12px]' : 'text-[14px]'}`}
        >
          <span className="truncate">{label}</span>
          {!compact && event && (
            <span className="flex shrink-0 items-center gap-2">
              {spots && (
                <span
                  className={`text-[12px] font-medium ${event.isFull ? 'text-[#92502A]' : 'text-[#367054]'}`}
                >
                  {spots}
                </span>
              )}
              <span className="rounded-lg bg-[#EEEEE6] px-2 py-0.5 text-[13px]">{cost}</span>
            </span>
          )}
        </span>
        <span
          className={`mt-1.5 block break-words font-semibold leading-[1.14] tracking-[-0.04em] ${compact ? 'line-clamp-2 text-[17px]' : 'line-clamp-2 text-[23px] sm:text-[24px]'}`}
        >
          {title}
        </span>
        <span
          className={`mt-1.5 flex items-center gap-1.5 tracking-[-0.01em] text-[#575952] ${compact ? 'text-[12px]' : 'text-[14px]'}`}
        >
          {!compact && <MapPin className="size-[15px] shrink-0" aria-hidden />}
          <span className={compact ? 'line-clamp-2' : 'truncate'}>
            {distance}
            {place}
          </span>
        </span>
        {compact ? (
          <span className="mt-1 block truncate text-[12px] font-medium">
            {cost}
            {spots ? ' · ' + spots : ''}
            {external ? ' · Club signup' : ''}
            {community || external || event?.approximateLocation ? ' · Approx. pin' : ''}
          </span>
        ) : (
          <span className="mt-1 flex items-center gap-1.5 text-[14px] tracking-[-0.015em] text-[#575952]">
            {community && <CalendarDays className="size-[15px] shrink-0" aria-hidden />}
            <span className="truncate">{info}</span>
            {external && (
              <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-[12px] text-[#61635C]">
                Club signup
                <ArrowUpRight className="size-[14px]" aria-hidden />
              </span>
            )}
          </span>
        )}
      </span>
      {compact && <ChevronRight className="size-4 shrink-0" aria-hidden />}
    </>
  )
  const cardStyle = `group w-full rounded-[19px] text-left outline-offset-4 ${compact ? 'flex items-center gap-3' : 'block'}`
  const accessible = title + ', ' + label + ', ' + cost + (spots ? ', ' + spots : '')
  return (
    <article className="relative min-w-0" data-result={resultId(row)}>
      {href ? (
        <Link aria-label={accessible} prefetch={false} href={href} className={cardStyle}>
          {view}
        </Link>
      ) : event ? (
        <ClubSession event={event} club={club} back={back}>
          <button aria-label={accessible} className={cardStyle}>
            {view}
          </button>
        </ClubSession>
      ) : null}
      {community && !compact && (
        <button
          type="button"
          onClick={() => onSave(community.slug)}
          aria-label={(saved ? 'Unsave ' : 'Save ') + title}
          aria-pressed={saved}
          className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-white/95 shadow-sm hover:bg-[#F4EB7A] aria-pressed:bg-[#F4EB7A]"
        >
          <Bookmark className="size-5" fill={saved ? 'currentColor' : 'none'} aria-hidden />
        </button>
      )}
    </article>
  )
}
