import Link from 'next/link'
import { PassportLink } from '@/components/passport/PassportLink'
import { ArrowRight, CheckCircle2, ChevronRight, Repeat2, Send } from 'lucide-react'
import { RecapPhotoEditor } from './RecapPhotoEditor'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import type { HostRecapStats } from '@/lib/host-recap'
import type { HostRecapNext } from '@/lib/recap-next'
import { formatSgEventDateTime } from '@/lib/hosted-events'

interface Props {
  passportEligible: boolean
  event: {
    id: string
    startsAt: Date
    endsAt: Date | null
    title: string
    category: string
    coverImage: string | null
    locationName: string
  }
  hasPhoto: boolean
  stats: HostRecapStats
  next: HostRecapNext | null
}

const titleClass = 'text-[23px] font-semibold leading-[1.13] tracking-[-.045em] sm:text-[27px]'
const primary =
  'inline-flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-[#F4EB7A] px-5 text-[16px] font-semibold tracking-[-.018em] text-black hover:bg-[#EDE269] sm:min-h-14'

function Feedback({ stats }: { stats: HostRecapStats }) {
  const { responses, wouldReturn, tags, attended } = stats
  // Keep individual ratings and tags out of very small groups.
  if (responses < 3)
    return (
      <section aria-labelledby="feedback-title">
        <h2 id="feedback-title" className={titleClass}>
          Guest feedback
        </h2>
        <p className="mt-2 max-w-[42ch] text-[15px] leading-[1.45] text-[#51534E]">
          {attended === 0
            ? 'No check-ins were recorded. You can update attendance in the guest list.'
            : responses === 0
              ? 'No replies yet. Guests who checked in can leave feedback from My passes.'
              : responses === 1
                ? '1 guest has replied.'
                : '2 guests have replied.'}
          {attended > 0 && ' Results appear after 3 replies.'}
        </p>
      </section>
    )
  const percentage = Math.round((100 * wouldReturn) / responses)
  return (
    <section aria-labelledby="feedback-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="feedback-title" className={titleClass}>
          Guest feedback
        </h2>
        <span className="text-[13px] font-medium text-[#5B5E56] sm:text-sm">
          {responses} replies
        </span>
      </div>
      <div className="mt-3.5 flex items-center gap-4 sm:mt-5 sm:gap-5">
        <div className="relative grid size-[80px] shrink-0 place-items-center rounded-full bg-[#151613] text-white sm:size-[98px]">
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            className="absolute inset-0 size-full -rotate-90 fill-none stroke-[6.5]"
          >
            <circle cx="50" cy="50" r="43" stroke="#45463C" />
            <circle
              cx="50"
              cy="50"
              r="43"
              stroke="#F4EB7A"
              pathLength="100"
              strokeDasharray={percentage + ' 100'}
            />
          </svg>
          <span className="text-[24px] font-semibold leading-none tracking-[-.055em] sm:text-[29px]">
            {percentage}
            <span className="ml-px text-[.72em]">%</span>
          </span>
        </div>
        <div>
          <p className="text-[19px] font-semibold leading-tight tracking-[-.036em] sm:text-[22px]">
            Would join again
          </p>
          <p className="mt-1 text-sm leading-snug text-[#575950] sm:text-[15px]">
            {wouldReturn} of {responses} said yes
          </p>
        </div>
      </div>
      {tags.length > 0 && (
        <ul aria-label="What guests liked" className="mt-4 space-y-2.5 sm:mt-5 sm:space-y-3">
          {tags.map((tag) => (
            <li
              key={tag.slug}
              className="grid grid-cols-[minmax(110px,auto)_1fr_3ch] items-center gap-3 text-[14px] font-medium tracking-[-.013em] sm:grid-cols-[128px_1fr_3ch] sm:text-[15px]"
            >
              <span>{tag.label}</span>
              <span aria-hidden className="flex h-[7px] overflow-hidden rounded-full bg-[#E5E5DE]">
                <span
                  style={{ width: (100 * tag.count) / responses + '%' }}
                  className="h-full rounded-full bg-[#38634C]"
                />
              </span>
              <span className="text-right tabular-nums">
                {tag.count}
                <span className="sr-only"> of {responses} replies</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function NextSteps({ next, id }: { next: HostRecapNext | null; id: string }) {
  const repeat = '/host/new?repeat=' + encodeURIComponent(id)
  if (!next)
    return (
      <section>
        <h2 className={titleClass}>Host it again?</h2>
        <p className="mb-4 mt-2 text-[15px] leading-[1.45] text-[#54564F]">
          Start a new draft with the same time, location and booking details. You can change
          anything before publishing.
        </p>
        <Link prefetch={false} href={repeat} className={primary}>
          Plan another session <ArrowRight className="size-[19px]" aria-hidden />
        </Link>
      </section>
    )
  const { dateLabel, timeLabel } = formatSgEventDateTime(next.startsAt, next.endsAt)
  const link = '/host/events/' + encodeURIComponent(next.id)
  return (
    <section aria-labelledby="next-title">
      <h2 id="next-title" className={titleClass}>
        Up next
      </h2>
      <Link
        prefetch={false}
        href={link}
        className="group mt-3 flex items-center gap-3.5 sm:mt-4 sm:gap-4"
      >
        <div className="size-[72px] shrink-0 overflow-hidden rounded-[16px] bg-black/5 max-[355px]:size-[62px] sm:size-[90px]">
          <EventCoverVisual
            coverImage={next.coverImage}
            title={next.title}
            category={next.category}
            size="thumb"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium leading-snug text-[#55574F] sm:text-sm">
            {dateLabel.replace(/ \d{4}$/, '')} · {timeLabel.split(' – ')[0].replace(/ SGT$/, '')}
          </p>
          <h3 className="mt-0.5 text-[18px] font-semibold leading-tight tracking-[-.035em] group-hover:underline sm:text-[22px]">
            {next.title}
          </h3>
          <p className="mt-1 text-[13px] leading-snug text-[#575950] sm:text-sm">
            {next.isFull ? 'Waitlist open' : next.locationName}
          </p>
        </div>
        <ChevronRight className="size-5 shrink-0" aria-hidden />
      </Link>
      <Link href={link + '?invite=1'} prefetch={false} className={primary + ' mt-4 sm:mt-5'}>
        <Send className="size-[18px]" aria-hidden />
        {next.isFull ? 'Share waitlist' : 'Invite guests'}
      </Link>
      <Link
        href={repeat}
        prefetch={false}
        className="mt-1 flex min-h-11 items-center justify-center gap-2 text-sm font-semibold tracking-tight hover:underline"
      >
        <Repeat2 className="size-[18px]" aria-hidden />
        Plan another session
      </Link>
    </section>
  )
}

export function HostSessionRecap({ passportEligible, event, stats, hasPhoto, next }: Props) {
  const { dateLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
  return (
    <main className="mx-auto grid w-full max-w-[610px] grid-cols-[minmax(0,1fr)] items-start px-[5%] pb-10 pt-5 [overflow-wrap:anywhere] sm:px-8 sm:pt-8 lg:max-w-[1200px] lg:grid-cols-[minmax(0,1.23fr)_minmax(0,1fr)] lg:gap-x-[clamp(48px,6vw,92px)] lg:px-12 lg:pt-[clamp(36px,6vh,72px)]">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-[#276444] sm:text-sm">
          <CheckCircle2 className="size-[16px]" aria-hidden />
          Session recap<span className="font-normal text-[#585A54]">· &nbsp;{dateLabel}</span>
        </p>
        <h1 className="mb-4 mt-1.5 text-balance text-[clamp(32px,9.3vw,42px)] font-semibold leading-[1.06] tracking-[-.055em] sm:mb-6 lg:mt-2.5 lg:text-[clamp(43px,4.1vw,56px)]">
          {event.title}
        </h1>
        <RecapPhotoEditor
          eventId={event.id}
          hasPhoto={hasPhoto}
          cover={{ coverImage: event.coverImage, title: event.title, category: event.category }}
        />
        <div className="flex min-h-[58px] flex-wrap items-center justify-between gap-x-2 border-b border-black/15 sm:min-h-[68px] lg:border-0">
          <p className="text-[14px] tracking-[-.012em] text-[#51534D] sm:text-[16px]">
            {stats.booked ? (
              <>
                <strong className="font-semibold text-[#11120F]">
                  {stats.attended} of {stats.booked}
                </strong>{' '}
                checked in
              </>
            ) : (
              'No confirmed bookings'
            )}
          </p>
          <Link
            href={'/host/events/' + encodeURIComponent(event.id)}
            prefetch={false}
            className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-semibold tracking-tight hover:underline sm:text-[15px]"
          >
            Guest list <ArrowRight className="size-[17px]" aria-hidden />
          </Link>
        </div>
        {passportEligible && stats.attended > 0 && (
          <PassportLink
            role="hosted"
            className="mt-4"
            stamp={{
              id: event.id,
              category: event.category,
              title: event.title,
              startsAt: event.startsAt.toISOString(),
            }}
          />
        )}
      </div>
      <div className="min-w-0 pt-5 sm:pt-7 lg:pt-9">
        <Feedback stats={stats} />
        <div className="mt-5 border-t border-black/15 pt-5 sm:mt-7 sm:pt-7">
          <NextSteps next={next} id={event.id} />
        </div>
      </div>
    </main>
  )
}
