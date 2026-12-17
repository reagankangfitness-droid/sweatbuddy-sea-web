import { useState, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { isPosterCover } from '@/lib/poster-studio'
import { getDefaultCoverForCategory } from '@/lib/sg-spots'
import type { PassportMonth, PassportStamp } from '@/lib/irl-passport'
import { PassportStampArt } from './PassportStampArt'
import { count, date, duration, monthLabel, time } from './passport-format'

export type PassportDetail = 'calculation' | 'privacy' | 'guests' | PassportStamp

export function PassportPhoto({ stamp }: { stamp: PassportStamp }) {
  const [failed, setFailed] = useState<string[]>([])
  const cover = stamp.coverImage
  const candidates = [
    stamp.recapPhotoUrl,
    isPosterCover(cover) ? null : cover,
    getDefaultCoverForCategory(stamp.category),
    '/images/hero/run-club.jpg',
  ]
  const src = candidates.find((url): url is string => !!url && !failed.includes(url))
  if (!src) return null
  // Keep private group pictures on the existing authorised route, outside Next's shared image cache.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={src}
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailed((previous) => [...previous, src])}
      className="absolute inset-0 size-full object-cover object-[50%_36%]"
    />
  )
}

function StampDetails({ stamp, hosted }: { stamp: PassportStamp; hosted: boolean }) {
  const start = date(stamp.startsAt)
  const instant = (iso: string) => (date(iso) === start ? '' : date(iso) + ' · ') + time(iso)
  const late = stamp.checkedInAt && Date.parse(stamp.checkedInAt) >= Date.parse(stamp.endsAt)
  return (
    <>
      <div className="relative mb-4">
        <div className="relative aspect-[1.95] overflow-hidden rounded-[17px] bg-[#30332C]">
          <PassportPhoto stamp={stamp} />
        </div>
        <div className="absolute -bottom-7 right-2 w-[29%] max-w-[110px] rotate-[4deg] rounded-full bg-[#FAF9F6] p-0.5">
          <PassportStampArt
            category={stamp.category}
            title={stamp.title}
            startsAt={stamp.startsAt}
          />
        </div>
      </div>
      <p className="text-[13px] font-medium text-[#5C5E57]">{start}</p>
      <h3 className="mt-1.5 text-[27px] font-semibold leading-[1.12] tracking-[-.05em]">
        {stamp.title}
      </h3>
      <p className="mt-1 text-[14px] text-[#585A52]">
        {hosted ? 'Hosted by ' : 'With '}
        {stamp.club}
      </p>
      <p className="mt-0.5 text-[14px] text-[#585A52]">{stamp.location}</p>
      <div className="mt-4 border-t border-black/15 pt-3.5 text-[14px]">
        <p className="flex items-center justify-between gap-2">
          {hosted ? 'Estimated hosting time' : 'Estimated time together'}
          <strong className="shrink-0 text-base font-semibold tracking-tight">
            {duration(stamp.minutes)}
          </strong>
        </p>
        <p className="mt-1 text-[13px] leading-relaxed text-[#585A52]">
          {time(stamp.startsAt)} – {instant(stamp.endsAt)} SGT
          {stamp.estimatedEnd ? ' · End estimated' : ''}
        </p>
        {hosted ? (
          <p className="mt-2 flex items-center justify-between">
            Guests checked in <strong className="font-semibold">{stamp.guests}</strong>
          </p>
        ) : (
          stamp.checkedInAt && (
            <p className="mt-1 text-[13px] text-[#585A52]">
              Checked in at {instant(stamp.checkedInAt)}
              {late ? '. Your check-in was recorded after the session, so no time was added.' : ''}
            </p>
          )
        )}
      </div>
    </>
  )
}

function Note({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-4 last:mb-0">
      <h3 className="mb-1 text-[16px] font-semibold tracking-[-.025em]">{title}</h3>
      <p className="text-[14px] leading-relaxed text-[#54564F]">{children}</p>
    </div>
  )
}

function Notes({
  detail,
  hosted,
  summary,
}: {
  detail: PassportDetail
  hosted: boolean
  summary?: PassportMonth
}) {
  if (typeof detail === 'object') return <StampDetails stamp={detail} hosted={hosted} />
  if (detail === 'privacy')
    return (
      <>
        <Note title="Only you can see your stamps">
          Your session history and monthly totals stay off your public profile. Hosts can still see
          check-ins for their own sessions.
        </Note>
        <Note title="You choose what to share">
          Preview or save a monthly card with only your totals. It leaves out names, locations,
          photos and individual stamps.
        </Note>
      </>
    )
  if (!summary) return null
  if (detail === 'guests')
    return (
      <>
        <Note title={count(summary.people, 'guest') + ' in ' + monthLabel(summary.month)}>
          {count(summary.checkIns, 'check-in')} across {count(summary.stamps.length, 'session')}.
          Each booking email counts as one guest, even when they joined several times.
        </Note>
        <Note title={count(summary.returning, 'guest') + ' came more than once'}>
          {count(summary.people - summary.returning, 'guest')} attended one session. Return visits
          count within this month only.
        </Note>
      </>
    )
  return (
    <>
      <Note title={duration(summary.minutes) + (hosted ? ' hosting' : ' together')}>
        {hosted
          ? 'Each finished session with a checked-in guest counts for its scheduled length. Your own booking doesn’t count as a guest.'
          : 'Time starts at check-in or the scheduled start, whichever comes later. It ends at the scheduled finish. We can’t tell if you left early.'}
      </Note>
      <Note title="One stamp per session">
        Sessions appear after they end. We count overlapping time once per view. Each stamp belongs
        to the month the session started in Singapore.
      </Note>
      {summary.stamps.some((stamp) => stamp.estimatedEnd) && (
        <Note title="Missing end times">
          If the host didn’t set an end time, we estimate one hour from the scheduled start.
        </Note>
      )}
      <Note title={hosted ? 'Counting guests' : 'Counting clubs'}>
        {hosted
          ? 'We count each booking email once per session and once in the monthly guest total.'
          : 'Each organiser account counts as one club. Sessions you host appear under Hosted.'}{' '}
        No location tracking is needed.
      </Note>
    </>
  )
}

export function PassportDetails({
  detail,
  hosted,
  summary,
  onClose,
  restoreFocus,
}: {
  detail: PassportDetail
  hosted: boolean
  summary?: PassportMonth
  onClose: () => void
  restoreFocus: () => void
}) {
  const heading =
    typeof detail === 'object'
      ? hosted
        ? 'Host stamp'
        : 'Your stamp'
      : { calculation: 'How we count', privacy: 'Your private passport', guests: 'Who came back?' }[
          detail
        ]
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-[3px]" />
        <Dialog.Content
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            restoreFocus()
          }}
          className="fixed inset-x-0 bottom-0 z-[61] mx-auto max-h-[92dvh] w-full max-w-[445px] overflow-y-auto overscroll-contain rounded-t-[26px] bg-[#FAF9F6] px-5 pb-[max(1.4rem,env(safe-area-inset-bottom))] pt-2 text-[#10110F] shadow-xl [overflow-wrap:anywhere] sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-[26px] sm:px-6"
        >
          <div className="mb-3 flex min-h-12 items-center justify-between">
            <Dialog.Title className="text-[23px] font-semibold tracking-[-.045em]">
              {heading}
            </Dialog.Title>
            <Dialog.Close
              aria-label="Close"
              className="-mr-2 grid size-11 place-items-center rounded-full hover:bg-black/5"
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">
            {typeof detail === 'object' ? detail.title : 'Details about your IRL Passport'}
          </Dialog.Description>
          <Notes detail={detail} hosted={hosted} summary={summary} />
          <Dialog.Close className="mt-5 min-h-12 w-full rounded-full bg-[#F4EB7A] text-[15px] font-semibold hover:bg-[#EDE269]">
            Done
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
