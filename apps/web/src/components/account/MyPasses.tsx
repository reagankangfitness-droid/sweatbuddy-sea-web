'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { PassportLink } from '@/components/passport/PassportLink'
import { ArrowRight, Check, Clock3, History, RefreshCw, Ticket } from 'lucide-react'
import type { MyTicketItem } from '@/lib/my-passes'
import { groupPasses, offerDeadline, passPath, type PassView } from '@/lib/pass-state'
import { FeaturedPass, PassRow } from './PassCard'

const views = [
  {
    id: 'upcoming',
    label: 'Upcoming',
    icon: Ticket,
    empty: 'No upcoming passes',
    hint: 'Book a session with this email and your pass will appear here.',
  },
  {
    id: 'waitlist',
    label: 'Waitlist',
    icon: Clock3,
    empty: 'You’re not on a waitlist',
    hint: 'When you join a waitlist, you can check your position and claim an offered spot here.',
  },
  {
    id: 'history',
    label: 'History',
    icon: History,
    empty: 'No past sessions yet',
    hint: 'Past sessions and cancelled bookings will appear here.',
  },
] as const

type Props = {
  tickets: MyTicketItem[]
  serverNowMs: number
  qrOrigin: string
  initialView: PassView
}

export function MyPasses({ tickets, serverNowMs, qrOrigin, initialView }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [refreshed, setRefreshed] = useState(false)
  const [view, setView] = useState(initialView)
  const [now, setNow] = useState(serverNowMs)
  const groups = groupPasses(tickets, now)
  const needsUpdate =
    groups.waitlist.length > 0 || groups.upcoming.some((p) => p.state === 'pending')
  const current = groups[view]
  const offer = groups.waitlist.find((item) => item.state === 'offered')
  const featured = view === 'history' ? undefined : current[0]
  const rest = featured ? current.slice(1) : current
  const empty = views.find((item) => item.id === view)!
  const EmptyIcon = empty.icon
  const closedStates = ['released', 'cancelled', 'expired', 'unavailable']
  const closed = rest.filter((p) => closedStates.includes(p.state))
  const past = rest.filter((p) => !closedStates.includes(p.state))
  const sections =
    view === 'history'
      ? [
          { label: 'Past sessions', items: past },
          { label: 'Cancelled & expired', items: closed },
        ]
      : [{ label: view === 'upcoming' ? 'Also coming up' : 'Other waitlists', items: rest }]

  useEffect(() => {
    const tick = () => setNow(Date.now())
    const restore = () => {
      const id = new URLSearchParams(window.location.search).get('view')
      setView(id === 'waitlist' || id === 'history' ? id : 'upcoming')
    }
    const resume = () => {
      if (document.visibilityState !== 'visible') return
      tick()
      router.refresh()
    }
    tick()
    const poll = needsUpdate ? window.setInterval(resume, 60000) : null
    window.addEventListener('popstate', restore)
    document.addEventListener('visibilitychange', resume)
    return () => {
      if (poll !== null) window.clearInterval(poll)
      window.removeEventListener('popstate', restore)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [router, needsUpdate])
  useEffect(() => {
    // Wake at the exact boundary even if the guest has a QR or offer open.
    let next = now + 30000
    for (const { event, expiresAt } of tickets) {
      for (const boundary of [
        event.endsAt ? Date.parse(event.endsAt) : Date.parse(event.startsAt) + 3600000,
        expiresAt ? Date.parse(expiresAt) : 0,
      ]) {
        if (boundary > now && boundary < next) next = boundary
      }
    }
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(10, next - Date.now()))
    return () => window.clearTimeout(timer)
  }, [now, tickets])
  useEffect(() => {
    if (!refreshed || pending) return
    const timer = window.setTimeout(() => setRefreshed(false), 2200)
    return () => window.clearTimeout(timer)
  }, [refreshed, pending])
  function refresh() {
    setNow(Date.now())
    setRefreshed(true)
    startTransition(() => router.refresh())
  }
  function switchTo(id: PassView) {
    setView(id)
    const url = new URL(window.location.href)
    url.searchParams.delete('tab')
    if (id === 'upcoming') url.searchParams.delete('view')
    else url.searchParams.set('view', id)
    window.history.replaceState(null, '', url.pathname + url.search)
  }
  return (
    <main className="mx-auto w-full max-w-[570px] px-[5%] pb-[max(3rem,env(safe-area-inset-bottom))] pt-6 md:max-w-[1100px] md:px-[5%] md:pt-10 lg:px-12">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[clamp(34px,9.2vw,42px)] font-semibold leading-[1.07] tracking-[-0.058em] md:text-[50px]">
          My passes
        </h1>
        <button
          type="button"
          aria-label="Refresh passes"
          title="Refresh passes"
          disabled={pending}
          onClick={refresh}
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-black/15 text-[14px] font-medium hover:border-black/50 disabled:opacity-60 sm:px-4"
        >
          {refreshed && !pending ? (
            <Check className="size-[18px] text-[#317054]" aria-hidden />
          ) : (
            <RefreshCw className={`size-[17px] ${pending ? 'animate-spin' : ''}`} aria-hidden />
          )}
          <span className="hidden sm:inline">
            {pending ? 'Refreshing…' : refreshed ? 'Updated' : 'Refresh'}
          </span>
        </button>
        <span role="status" className="sr-only">
          {pending ? 'Refreshing passes' : refreshed ? 'Passes updated' : ''}
        </span>
      </div>
      <nav
        aria-label="Pass views"
        className="mt-3 flex gap-[clamp(15px,5.7vw,34px)] border-b border-black/15 md:mt-5"
      >
        {views.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === view}
            className="-mb-px flex min-h-[52px] items-center gap-1.5 border-b-[3px] border-transparent text-[clamp(14px,4.1vw,16px)] font-semibold tracking-[-0.025em] text-[#666861] aria-pressed:border-[#10110F] aria-pressed:text-black md:min-h-[56px] md:text-[18px]"
            onClick={() => switchTo(id)}
          >
            {label}
            <span className="text-[12px] font-medium tabular-nums text-[#686A63] sm:text-[14px]">
              {groups[id].length}
            </span>
          </button>
        ))}
      </nav>
      <div className="pt-5 md:pt-7">
        {offer && offer.ticket.expiresAt && view === 'upcoming' && (
          <Link
            prefetch={false}
            className="mb-5 flex items-center justify-between gap-4 rounded-2xl bg-[#F4EB7A] px-5 py-4 text-sm"
            href={passPath(offer.ticket)}
          >
            <span className="min-w-0 break-words">
              <strong className="mb-1 block text-base font-semibold tracking-tight">
                A spot opened up
              </strong>
              {offer.ticket.event.title} · Claim by {offerDeadline(offer.ticket.expiresAt, now)}
            </span>
            <ArrowRight className="size-5 shrink-0" aria-hidden />
          </Link>
        )}
        {featured && (
          <FeaturedPass key={featured.ticket.id} pass={featured} now={now} origin={qrOrigin} />
        )}
        {view !== 'waitlist' && (
          <PassportLink role="attended" className={featured ? 'mt-5 md:mt-7' : ''} />
        )}
        {sections.map(
          ({ label, items }) =>
            items.length > 0 && (
              <section key={label} className="mt-8 first:mt-0 md:mt-10 md:first:mt-0">
                <h2 className="mb-4 text-[23px] font-semibold leading-tight tracking-[-0.045em] sm:mb-5 sm:text-[28px]">
                  {label}
                </h2>
                <div>
                  {items.map((pass) => (
                    <PassRow key={pass.ticket.id} pass={pass} origin={qrOrigin} now={now} />
                  ))}
                </div>
              </section>
            ),
        )}
        {!current.length && (
          <div className="mx-auto max-w-[390px] py-12 text-center sm:py-20">
            <div className="mx-auto mb-5 grid size-16 place-items-center rounded-full bg-[#EFEEE6]">
              <EmptyIcon className="size-7" aria-hidden />
            </div>
            <h2 className="text-balance text-[26px] font-semibold leading-tight tracking-[-0.045em]">
              {empty.empty}
            </h2>
            <p className="mx-auto mt-2 max-w-[320px] text-balance text-[15px] leading-relaxed text-[#5A5C54]">
              {empty.hint}
            </p>
            <Link
              href="/map"
              className="mt-6 inline-flex min-h-[50px] items-center gap-2 rounded-full bg-[#F4EB7A] px-6 text-[15px] font-semibold tracking-tight hover:bg-[#EBE063]"
            >
              Explore sessions
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        )}
      </div>
    </main>
  )
}
