'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { Bookmark, CalendarDays, ChevronRight, MapPin } from 'lucide-react'
import type { SavedClub, SavedEvent } from '@/lib/saved-directory'
import { getCategoryLabel } from '@/lib/directory-constants'
import { discoveryDayLabel } from '@/lib/explore-directory'
import { clubArea, type SavedSession } from '@/lib/saved-directory'
import { ClubSession, sessionAvailability, sessionPrice } from './DiscoveryCard'
import { CommunityCover } from './CommunityCover'

const startTime = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Singapore',
})
const month = new Intl.DateTimeFormat('en-SG', { month: 'short', timeZone: 'Asia/Singapore' })

function SessionAction({
  event,
  club,
  back,
  label,
  className,
  children,
}: SavedSession & {
  back: '/saved' | '/saved?view=upcoming'
  label: string
  className: string
  children: ReactNode
}) {
  const props = { className, 'aria-label': label }
  if (event.hostedEventSlug) {
    return (
      <Link
        {...props}
        prefetch={false}
        href={`/e/${event.hostedEventSlug}?from=saved&back=${encodeURIComponent(back)}`}
      >
        {children}
      </Link>
    )
  }
  return (
    <ClubSession event={event} club={club} back={back}>
      <button {...props} type="button">
        {children}
      </button>
    </ClubSession>
  )
}

function NextSession({ event, club, now }: SavedSession & { now: number }) {
  const start = new Date(event.startsAtIso)
  const when =
    start.getTime() <= now
      ? 'Happening now'
      : discoveryDayLabel(event.date, now) + ' · ' + startTime.format(start)
  const price = sessionPrice(event, club)
  const detail = event.isFull
    ? 'Waitlist'
    : price === 'Free' || price === 'Paid' || price.startsWith('S$')
      ? price
      : ''
  return (
    <SessionAction
      event={event}
      club={club}
      back="/saved"
      label={`Next session for ${club.name}, ${event.title}, ${when}${detail ? ', ' + detail : ''}`}
      className="flex min-h-[84px] w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-[#F7F6EB] focus-visible:outline-offset-[-3px]"
    >
      <span
        aria-hidden
        className="grid h-[50px] w-[46px] shrink-0 content-center justify-items-center rounded-[12px] bg-[#F4F1D3] leading-none"
      >
        <span className="text-[10px] font-semibold uppercase tracking-[0.06em]">
          {month.format(start)}
        </span>
        <span className="mt-1 text-[20px] font-semibold leading-none tracking-[-0.05em]">
          {Number(event.date.slice(-2))}
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 break-words text-[16px] font-semibold leading-[1.2] tracking-[-0.03em]">
          {event.title}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-1 text-[13px] font-medium leading-5 tracking-[-0.01em] text-[#575953]">
          {when}
          {detail && <span className={event.isFull ? 'text-[#875022]' : ''}>· {detail}</span>}
        </span>
      </span>
      <ChevronRight className="size-[19px] shrink-0" aria-hidden />
    </SessionAction>
  )
}

export function SavedClubCard({
  club,
  event,
  now,
  onRemove,
  priority,
}: {
  club: SavedClub
  event?: SavedEvent
  now: number
  onRemove: () => void
  priority: boolean
}) {
  const url = `/communities/${club.slug}?back=%2Fsaved`
  return (
    <article className="relative min-w-0 overflow-hidden rounded-[23px] border border-[#E4E2D9] bg-white shadow-[0_3px_14px_rgba(40,39,20,0.025)]">
      <Link
        aria-label={`View ${club.name}`}
        href={url}
        prefetch={false}
        className="group relative flex aspect-[1.72] min-h-[202px] flex-col justify-between gap-8 overflow-hidden bg-[#E8E7E1] p-4 text-white focus-visible:outline-offset-[-4px] sm:aspect-[1.56]"
      >
        <CommunityCover
          src={club.coverImage}
          name={club.name}
          category={club.category}
          priority={priority}
          className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.035]"
          sizes="(min-width: 1210px) 376px, (min-width: 1024px) 30vw, (min-width: 640px) 46vw, 91vw"
        />
        <span
          aria-hidden
          className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.08)_0%,transparent_24%,rgba(0,0,0,0.14)_40%,rgba(0,0,0,0.58)_72%,rgba(0,0,0,0.86)_100%)]"
        />
        <span className="relative w-fit rounded-full bg-[#10100E]/80 px-3 py-1.5 text-xs font-medium leading-4 backdrop-blur-md">
          {getCategoryLabel(club.category)}
        </span>
        <div className="relative min-w-0 [text-shadow:0_1px_5px_rgba(0,0,0,0.32)]">
          <h2 className="line-clamp-2 text-balance break-words text-[25px] font-semibold leading-[1.08] tracking-[-0.047em] lg:text-[27px]">
            {club.name}
          </h2>
          {clubArea(club) && (
            <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-medium tracking-[-0.01em]">
              <MapPin className="size-[14px] shrink-0" aria-hidden />
              <span className="truncate" title={club.usualArea}>
                {clubArea(club)}
              </span>
            </p>
          )}
        </div>
      </Link>
      <button
        type="button"
        aria-label={`Remove ${club.name} from Saved`}
        aria-pressed="true"
        onClick={onRemove}
        className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-[#F4EB7A] text-[#11120F] shadow-sm hover:bg-[#FCF5AC] focus-visible:outline-white"
      >
        <Bookmark className="size-5 fill-current" aria-hidden />
      </button>
      {event ? (
        <NextSession club={club} event={event} now={now} />
      ) : (
        <Link
          href={url}
          prefetch={false}
          className="flex min-h-[84px] items-center gap-3 px-4 py-3.5 hover:bg-[#F7F6EB] focus-visible:outline-offset-[-3px]"
        >
          <span className="grid h-[50px] w-[46px] shrink-0 place-items-center rounded-xl bg-[#F2F1EB]">
            <CalendarDays className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold tracking-[-0.03em]">
              Check club schedule
            </span>
            <span className="mt-0.5 block text-[13px] text-[#575953]">
              No upcoming dates listed
            </span>
          </span>
          <ChevronRight className="size-[19px] shrink-0" aria-hidden />
        </Link>
      )}
    </article>
  )
}

export function SavedSessionRow({ event, club, now }: SavedSession & { now: number }) {
  const time =
    Date.parse(event.startsAtIso) <= now
      ? 'Happening now'
      : startTime.format(new Date(event.startsAtIso))
  const price = sessionPrice(event, club)
  const spots = sessionAvailability(event)
  const meta = [time, price === 'Check details' ? '' : price, spots].filter(Boolean)
  return (
    <SessionAction
      event={event}
      club={club}
      back="/saved?view=upcoming"
      label={[event.title, club.name, ...meta, event.place].join(', ')}
      className="group flex w-full items-center gap-3 py-4 text-left first:pt-2 last:pb-1 sm:gap-5 sm:py-5"
    >
      <span className="relative size-[clamp(68px,22vw,92px)] shrink-0 overflow-hidden rounded-[15px] bg-[#E8E7E1] sm:h-[106px] sm:w-[148px]">
        <CommunityCover
          src={event.coverImage || club.coverImage}
          name={event.title}
          category={event.category}
          variant="thumb"
          sizes="(min-width:640px) 148px, 92px"
          className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.04]"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-1.5 text-[12px] font-semibold leading-[1.45] tracking-[-0.01em] sm:text-sm">
          {time}
          {price !== 'Check details' && <span>· {price}</span>}
          {spots && (
            <span className={event.isFull ? 'text-[#915022]' : 'text-[#296146]'}>· {spots}</span>
          )}
        </span>
        <span className="mt-1 line-clamp-2 break-words text-[18px] font-semibold leading-[1.15] tracking-[-0.04em] sm:text-[23px]">
          {event.title}
        </span>
        <span className="mt-1 block truncate text-[13px] font-medium tracking-[-0.01em] sm:text-[15px]">
          {club.name}
        </span>
        <span className="mt-0.5 block truncate text-[13px] text-[#60615A] sm:text-sm">
          {event.place}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-[18px] shrink-0" />
    </SessionAction>
  )
}
