import Link from 'next/link'
import { ArrowRight, CalendarDays, MapPin } from 'lucide-react'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import type { ProfileSession } from '@/lib/public-host-profile'

interface Props {
  path: string
  upcoming: ProfileSession[]
  past: ProfileSession[]
  showPast: boolean
}

function availability(s: ProfileSession) {
  if (s.past) return null
  if (s.full) return 'Waitlist'
  if (s.groupCount > 0) return s.groupCount === 1 ? 'View group' : `${s.groupCount} groups`
  if (s.spotsLeft === null) return 'Open for booking'
  return s.spotsLeft === 1 ? '1 spot left' : `${s.spotsLeft} spots left`
}

function SessionRow({ session: s, featured }: { session: ProfileSession; featured: boolean }) {
  const status = availability(s)
  const label = s.past
    ? 'View details'
    : s.full
      ? 'Join waitlist'
      : s.groupCount
        ? 'View groups'
        : 'View session'
  return (
    <li>
      <Link
        href={`/e/${s.slug}?from=profile`}
        prefetch={false}
        className="group relative flex min-w-0 items-center gap-3 py-5 max-[380px]:gap-2 sm:gap-5 sm:py-6"
      >
        <div
          className="size-[clamp(84px,26vw,112px)] shrink-0 overflow-hidden rounded-2xl bg-black/5 sm:size-32 lg:size-[138px]"
          aria-hidden
        >
          <EventCoverVisual
            coverImage={s.cover}
            title={s.title}
            category={s.category}
            size="thumb"
            className="motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105"
          />
        </div>
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[13px] font-medium text-[#555650] max-[380px]:text-xs sm:text-[14px]">
            {s.ongoing && <span className="text-[#17604B]">In progress</span>}
            <time dateTime={s.startsAt}>
              {s.dateLabel} ·{' '}
              <span className="whitespace-nowrap">
                {s.timeLabel.split(' – ')[0].replace(' SGT', '')}
              </span>
            </time>
          </p>
          <h3 className="mt-1 text-balance text-[18px] font-semibold leading-[1.16] tracking-[-0.032em] group-hover:underline group-hover:decoration-[1.5px] group-hover:underline-offset-4 sm:text-[22px]">
            {s.title}
          </h3>
          <p className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-snug text-[#5D5E57] sm:text-sm">
            <MapPin className="mt-0.5 hidden size-[15px] shrink-0 sm:block" aria-hidden />
            {s.location}
          </p>
          {!s.past && (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] font-medium leading-5 sm:mt-2.5 sm:text-sm">
              <span className="font-semibold">{s.price}</span>
              <span aria-hidden className="text-black/35">
                ·
              </span>
              <span className={s.full ? 'text-[#885018]' : 'text-[#32634B]'}>{status}</span>
              {(s.pace || s.soloFriendly) && (
                <span className="hidden text-[#63645D] xl:inline">
                  ·&nbsp; {s.pace || 'Solo-friendly'}
                </span>
              )}
            </p>
          )}
        </div>
        <span
          className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors max-[380px]:size-7 max-[380px]:min-h-7 min-[381px]:max-lg:size-9 min-[381px]:max-lg:min-h-9 lg:min-h-11 lg:px-4 ${featured ? 'bg-[#F4EB7A] group-hover:bg-[#E9DF57]' : 'border border-black/20 group-hover:border-black'}`}
        >
          <span className="max-lg:sr-only">{label}</span>
          <ArrowRight aria-hidden className="size-4" />
        </span>
      </Link>
    </li>
  )
}

export function ProfileSessions({ path, upcoming, past, showPast }: Props) {
  const rows = showPast ? past : upcoming
  return (
    <section aria-label="Sessions" className="min-w-0">
      <div className="flex min-w-0 items-center justify-between gap-2 border-b border-black/15">
        <nav aria-label="Session dates" className="flex items-center gap-5 sm:gap-7">
          {(
            [
              [false, 'Upcoming', upcoming.length],
              [true, 'Past', past.length],
            ] as const
          ).map(([archive, label, count]) => (
            <Link
              key={label}
              href={archive ? path + '?view=past' : path}
              scroll={false}
              aria-current={showPast === archive ? 'page' : undefined}
              className="-mb-px inline-flex min-h-12 items-center gap-2 border-b-2 border-transparent text-[16px] font-semibold tracking-[-0.03em] text-[#64655E] transition-colors hover:text-black aria-[current=page]:border-black aria-[current=page]:text-black sm:min-h-14 sm:text-[20px]"
            >
              {label}
              <span className="text-[13px] font-medium tabular-nums text-[#676861] sm:text-sm">
                {count}
              </span>
            </Link>
          ))}
        </nav>
        <span className="shrink-0 text-xs text-[#62635D] sm:text-[13px]">
          <span className="max-[370px]:hidden">All times </span>SGT
        </span>
      </div>
      {rows.length ? (
        <ul className="divide-y divide-black/10">
          {rows.map((s, i) => (
            <SessionRow session={s} featured={!showPast && i === 0} key={s.slug} />
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-start py-8 sm:py-10">
          <CalendarDays aria-hidden className="mb-4 size-6 text-[#555650]" />
          <h3 className="text-xl font-semibold tracking-tight">
            {showPast ? 'No past sessions yet' : 'No upcoming sessions yet'}
          </h3>
          <p className="mt-1.5 text-[15px] text-[#555650]">
            {showPast
              ? 'Completed public sessions will appear here.'
              : 'Check back for new dates or explore other sessions nearby.'}
          </p>
          <Link
            href={showPast ? path : '/map'}
            scroll={!showPast}
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#F4EB7A] px-5 text-sm font-semibold hover:bg-[#E9DF57]"
          >
            {showPast ? 'See upcoming sessions' : 'Explore the map'}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      )}
    </section>
  )
}
