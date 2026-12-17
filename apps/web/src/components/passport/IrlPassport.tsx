'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { PassHeader } from '@/components/account/PassHeader'
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Heart,
  Info,
  LayoutGrid,
  List,
  LockKeyhole,
  Repeat2,
  Users,
} from 'lucide-react'
import type { IrlPassportData, PassportMonth, PassportRole } from '@/lib/irl-passport'
import { PassportDetails, PassportPhoto, type PassportDetail } from './PassportDetails'
import { PassportShare } from './PassportShare'
import { PassportStampArt } from './PassportStampArt'
import { count, date, day, duration, monthLabel, passportPath } from './passport-format'

type PassportProps = {
  account: { name: string | null; clubName: string | null; email: string }
  data: IrlPassportData
  initialRole: PassportRole
  initialMonth?: string
  initialStamp?: string
}

function TimeTicket({
  summary,
  hosted,
  onOpen,
}: {
  summary: PassportMonth
  hosted: boolean
  onOpen: () => void
}) {
  const { minutes, people, stamps, clubs } = summary
  const cover = stamps.find((stamp) => stamp.recapPhotoUrl) || stamps[0]
  const sessions = count(stamps.length, 'session')
  const BandIcon = hosted ? Users : Heart
  return (
    <section className="overflow-hidden rounded-[22px] bg-[#171914] sm:rounded-[26px]">
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        aria-label={
          'How we estimate ' +
          (hosted ? 'hosting time' : 'time together') +
          ', ' +
          duration(minutes) +
          (hosted ? ', ' + sessions : '')
        }
        className="relative isolate flex aspect-[1.61] min-h-[187px] w-full items-end text-left text-white focus-visible:outline-offset-[-4px] lg:aspect-[1.28]"
      >
        <PassportPhoto key={cover.id} stamp={cover} />
        <span className="absolute inset-0 bg-[linear-gradient(0deg,rgba(5,7,6,.93),rgba(5,7,6,.53)_30%,transparent_70%)]" />
        <span className="relative block w-full px-[5.7%] pb-[4.7%]">
          <span className="flex items-baseline gap-[.14em] text-[clamp(48px,15vw,74px)] font-semibold leading-none tracking-[-.074em] lg:text-[clamp(68px,6.6vw,82px)]">
            {duration(minutes)
              .split(' ')
              .map((part) => (
                <span key={part}>
                  {part.slice(0, -1)}
                  <span className="ml-[.025em] text-[.78em] font-medium tracking-[-.06em]">
                    {part.slice(-1)}
                  </span>
                </span>
              ))}
          </span>
          <span className="mt-1 flex items-center gap-1.5 text-[clamp(13px,3.95vw,17px)] font-medium leading-tight tracking-[-.024em]">
            {hosted ? 'Est. hosting time · ' + sessions : 'Estimated time together'}
            <Info className="size-4 shrink-0" aria-hidden />
          </span>
        </span>
      </button>
      <div className="relative flex min-h-[49px] items-center gap-2.5 bg-[#F4EB7A] px-[5.7%] py-3 text-[clamp(13px,3.75vw,16px)] font-medium leading-snug tracking-[-.025em] before:absolute before:-left-2 before:-top-2 before:size-4 before:rounded-full before:bg-[#FAF9F6] after:absolute after:-right-2 after:-top-2 after:size-4 after:rounded-full after:bg-[#FAF9F6] sm:min-h-[58px]">
        <BandIcon className="size-[18px] shrink-0" aria-hidden />
        {hosted ? (
          people === 1 ? (
            <span>
              You welcomed <strong>1 guest</strong>.
            </span>
          ) : (
            <span>
              You brought <strong>{people} people</strong> together.
            </span>
          )
        ) : (
          <span>
            You joined <strong>{sessions}</strong> with <strong>{count(clubs, 'club')}</strong>.
          </span>
        )}
      </div>
    </section>
  )
}

function StampCollection({
  summary,
  hosted,
  list,
  onSwitch,
  onOpen,
}: {
  summary: PassportMonth
  hosted: boolean
  list: boolean
  onSwitch: () => void
  onOpen: (detail: PassportDetail) => void
}) {
  const ViewIcon = list ? LayoutGrid : List
  return (
    <section className="min-w-0 pt-3 lg:pt-0" aria-label="Session stamps">
      <div className="mb-1 flex items-center justify-between gap-3 lg:mb-3">
        <h2 className="text-[clamp(21px,5.9vw,27px)] font-semibold leading-tight tracking-[-.05em]">
          {hosted ? 'Host stamps' : 'My stamps'}{' '}
          <span className="ml-0.5 text-[.7em] font-medium tracking-tight text-[#62645D]">
            {summary.stamps.length}
          </span>
        </h2>
        <button
          type="button"
          onClick={onSwitch}
          aria-label={list ? 'View stamps' : 'View session list'}
          className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-medium tracking-tight hover:underline"
        >
          <ViewIcon className="size-4" aria-hidden />
          {list ? 'Stamps' : 'List'}
        </button>
      </div>
      <ul
        className={
          list ? 'divide-y divide-black/10' : '-mx-1 flex flex-wrap justify-center gap-y-1.5'
        }
      >
        {summary.stamps.map((stamp) => (
          <li key={stamp.id} className={list ? '' : 'w-1/3'}>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => onOpen(stamp)}
              aria-label={
                stamp.title +
                ', ' +
                date(stamp.startsAt) +
                ', ' +
                duration(stamp.minutes) +
                ', ' +
                (hosted ? stamp.guests + ' checked in' : stamp.club)
              }
              className={
                list
                  ? 'flex min-h-[78px] w-full items-center gap-3 py-2.5 text-left hover:bg-black/[.03]'
                  : 'group grid aspect-[1.05] w-full place-items-center rounded-2xl'
              }
            >
              <span
                className={
                  list
                    ? 'w-[17%] max-w-[68px] shrink-0'
                    : 'w-[94%] motion-safe:transition-transform motion-safe:group-hover:scale-[1.07]'
                }
              >
                <PassportStampArt
                  category={stamp.category}
                  title={stamp.title}
                  startsAt={stamp.startsAt}
                />
              </span>
              {list && (
                <>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <span className="block text-[16px] font-semibold leading-tight tracking-[-.036em]">
                      {stamp.title}
                    </span>
                    <span className="mt-1 block text-[13px] leading-snug text-[#5B5E55]">
                      {day(stamp.startsAt)} · {hosted ? stamp.guests + ' checked in' : stamp.club}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-medium tracking-tight">
                    {duration(stamp.minutes)}
                  </span>
                </>
              )}
            </button>
          </li>
        ))}
      </ul>
      {hosted && (
        <button
          type="button"
          onClick={() => onOpen('guests')}
          aria-haspopup="dialog"
          className="mt-5 flex w-full items-center gap-3 border-y border-black/15 py-4 text-left hover:bg-black/[.02]"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#EEEDE6]">
            <Repeat2 className="size-5" aria-hidden />
          </span>
          <span className="flex-1">
            <span className="block text-[17px] font-semibold leading-tight tracking-[-.035em]">
              {summary.returning
                ? count(summary.returning, 'guest') + ' came back'
                : 'Guests welcomed'}
            </span>
            <span className="mt-1 block text-[13px] leading-snug text-[#5B5E55]">
              {count(summary.checkIns, 'check-in')} from {count(summary.people, 'guest')} this
              month.
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0" aria-hidden />
        </button>
      )}
    </section>
  )
}

function EmptyPassport({ hosted, month }: { hosted: boolean; month: string }) {
  return (
    <section className="mx-auto max-w-[420px] py-12 text-center sm:py-20">
      <span className="mx-auto grid size-16 place-items-center rounded-full bg-[#F4EB7A]">
        <BookOpen className="size-7" aria-hidden />
      </span>
      <h2 className="mt-5 text-balance text-[26px] font-semibold leading-tight tracking-[-.04em]">
        No {hosted ? 'host ' : ''}stamps for {monthLabel(month)}
      </h2>
      <p className="mt-2 text-pretty text-[15px] leading-relaxed text-[#5A5C54]">
        {hosted
          ? 'You earn a stamp after a session you host ends with at least one guest checked in.'
          : 'Check in at a session and your stamp will appear here when it ends.'}
      </p>
      <Link
        href={hosted ? '/host/new' : '/map'}
        className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#F4EB7A] px-5 font-semibold tracking-tight hover:bg-[#EBE063]"
      >
        {hosted ? 'Host a session' : 'Explore sessions'}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  )
}

export function IrlPassport({
  account,
  data,
  initialRole,
  initialMonth,
  initialStamp,
}: PassportProps) {
  const initialHistory = data[initialRole]
  const target = initialStamp
    ? initialHistory.find((item) => item.stamps.some((stamp) => stamp.id === initialStamp))
    : undefined
  const [role, setRole] = useState(initialRole)
  const [month, setMonth] = useState(
    target?.month ||
      (initialMonth &&
      (initialMonth === data.currentMonth ||
        initialHistory.some((item) => item.month === initialMonth))
        ? initialMonth
        : initialHistory[0]?.month || data.currentMonth),
  )
  const [missingStamp, setMissingStamp] = useState(!!initialStamp && !target)
  const [list, setList] = useState(false)
  const [detail, setDetail] = useState<PassportDetail | null>(
    () => target?.stamps.find((stamp) => stamp.id === initialStamp) ?? null,
  )
  const trigger = useRef<HTMLElement | null>(null)
  const activeTab = useRef<HTMLButtonElement>(null)
  const hosted = role === 'hosted'
  const months = Array.from(new Set([data.currentMonth, ...data[role].map((row) => row.month)]))
  const summary = data[role].find((row) => row.month === month)
  function switchView(nextRole: PassportRole, nextMonth: string) {
    setMissingStamp(false)
    setRole(nextRole)
    setMonth(nextMonth)
    window.history.replaceState(null, '', passportPath(nextRole, nextMonth))
  }
  function open(item: PassportDetail) {
    setMissingStamp(false)
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setDetail(item)
  }
  function close() {
    setDetail(null)
    if (initialStamp) window.history.replaceState(null, '', passportPath(role, month))
  }
  return (
    <>
      <PassHeader account={account} passportBack={role} />
      <main className="mx-auto max-w-[570px] px-[5%] pb-[max(3rem,env(safe-area-inset-bottom))] pt-4 sm:px-7 sm:pt-7 lg:max-w-[1120px] lg:px-12 lg:pt-10">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <h1 className="text-[clamp(29px,8.85vw,40px)] font-semibold leading-[1.1] tracking-[-.06em] lg:text-[50px]">
            IRL Passport
          </h1>
          {summary && (
            <PassportShare
              role={role}
              month={month}
              minutes={summary.minutes}
              sessions={summary.stamps.length}
              clubs={summary.clubs}
              people={summary.people}
            />
          )}
        </div>
        <div className="mb-4 mt-1.5 flex items-center gap-5 border-b border-black/15 sm:mb-6 sm:mt-3 sm:gap-8 lg:mb-8">
          {(['attended', 'hosted'] as const).map((view) => (
            <button
              type="button"
              key={view}
              ref={view === role ? activeTab : undefined}
              aria-pressed={role === view}
              onClick={() => {
                if (view !== role)
                  switchView(
                    view,
                    data[view].some((item) => item.month === month)
                      ? month
                      : data[view][0]?.month || data.currentMonth,
                  )
              }}
              className="-mb-px min-h-12 border-b-[3px] border-transparent text-[clamp(14px,4vw,16px)] font-semibold tracking-[-.025em] text-[#666861] aria-pressed:border-[#10110F] aria-pressed:text-black lg:min-h-14 lg:text-[18px]"
            >
              {view === 'hosted' ? 'Hosted' : 'Attended'}
            </button>
          ))}
          <label className="relative ml-auto inline-flex min-h-11 items-center gap-1 rounded-lg text-[clamp(12px,3.6vw,15px)] font-medium tracking-tight focus-within:ring-2 focus-within:ring-black">
            {monthLabel(month, true)}
            {months.length > 1 && (
              <>
                <ChevronDown className="size-4" aria-hidden />
                <select
                  className="absolute inset-0 size-full cursor-pointer text-base opacity-0"
                  aria-label="Passport month"
                  value={month}
                  onChange={(event) => switchView(role, event.target.value)}
                >
                  {months.map((key) => (
                    <option key={key} value={key}>
                      {monthLabel(key)}
                    </option>
                  ))}
                </select>
              </>
            )}
          </label>
        </div>
        {missingStamp && (
          <p className="mb-4 rounded-xl bg-[#EFEEE6] p-3 text-sm text-[#4D5147]" role="status">
            That stamp isn’t available in this passport. Check that you’re signed in with the right
            email.
          </p>
        )}
        <p className="sr-only" role="status">
          {monthLabel(month)} · {hosted ? 'Hosted' : 'Attended'} ·{' '}
          {summary
            ? duration(summary.minutes) + ' · ' + count(summary.stamps.length, 'stamp')
            : 'No stamps'}
        </p>
        {summary ? (
          <div className="grid min-w-0 items-start lg:grid-cols-[minmax(0,1.07fr)_minmax(0,1fr)] lg:gap-x-[6%]">
            <TimeTicket summary={summary} hosted={hosted} onOpen={() => open('calculation')} />
            <StampCollection
              summary={summary}
              hosted={hosted}
              list={list}
              onSwitch={() => setList(!list)}
              onOpen={open}
            />
          </div>
        ) : (
          <EmptyPassport hosted={hosted} month={month} />
        )}
        <button
          type="button"
          className="mx-auto mt-3 flex min-h-11 items-center gap-1.5 text-xs text-[#5B5D56] hover:underline sm:mt-5 sm:text-[13px]"
          onClick={() => open('privacy')}
          aria-haspopup="dialog"
        >
          <LockKeyhole className="size-[13px]" aria-hidden />
          Only you can see your passport
        </button>
        {detail && (
          <PassportDetails
            detail={detail}
            summary={summary}
            hosted={hosted}
            onClose={close}
            restoreFocus={() =>
              (trigger.current || activeTab.current)?.focus({ preventScroll: true })
            }
          />
        )}
      </main>
    </>
  )
}
