'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import * as Dialog from '@radix-ui/react-dialog'
import { Bookmark, CalendarDays, Plus, Trash2 } from 'lucide-react'
import { undoRemoval } from './club-bookmarks'
import type { SavedClub, SavedEvent } from '@/lib/saved-directory'
import { getCategoryLabel } from '@/lib/directory-constants'
import { discoveryDayLabel } from '@/lib/explore-directory'
import { clubArea, clubSuggestions, savedDirectory } from '@/lib/saved-directory'
import { useSavedCommunities } from '@/lib/saved-communities'
import { CommunityCover } from './CommunityCover'
import { SavedClubCard, SavedSessionRow } from './SavedClubCard'

function ClearList({ onClear }: { onClear: () => void }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger className="inline-flex min-h-11 items-center gap-1.5 font-medium text-[#464842] underline-offset-4 hover:underline">
        <Trash2 className="size-[15px]" aria-hidden /> Clear all
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[3px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-[405px] -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-white p-6 text-[#11120F]">
          <Dialog.Title className="text-[25px] font-semibold leading-tight tracking-[-0.045em]">
            Clear all saved clubs?
          </Dialog.Title>
          <Dialog.Description className="mb-6 mt-2 text-[15px] leading-relaxed text-[#52544E]">
            This removes every bookmark in this browser. Your bookings and passes will stay in
            place.
          </Dialog.Description>
          <div className="grid grid-cols-2 gap-3 text-sm font-semibold">
            <Dialog.Close className="min-h-12 rounded-full border border-black/20">
              Keep clubs
            </Dialog.Close>
            <Dialog.Close
              onClick={onClear}
              className="min-h-12 rounded-full bg-[#121310] text-white"
            >
              Clear all
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function Suggestion({ club, onSave }: { club: SavedClub; onSave: () => void }) {
  return (
    <article className="flex min-w-0 items-center gap-3 py-3">
      <Link
        href={`/communities/${club.slug}?back=%2Fsaved`}
        prefetch={false}
        aria-label={`View ${club.name}`}
        className="group flex min-w-0 flex-1 items-center gap-3.5"
      >
        <span className="relative size-[76px] shrink-0 overflow-hidden rounded-[14px] sm:h-[90px] sm:w-[126px]">
          <CommunityCover
            src={club.coverImage}
            category={club.category}
            name={club.name}
            variant="thumb"
            sizes="(min-width:640px) 126px, 76px"
          />
        </span>
        <span className="min-w-0">
          <span className="block text-xs font-medium text-[#5C5F56]">
            {getCategoryLabel(club.category)}
          </span>
          <span className="mt-0.5 line-clamp-2 text-balance break-words text-[18px] font-semibold leading-[1.13] tracking-[-0.04em] group-hover:underline sm:text-[21px]">
            {club.name}
          </span>
          <span className="mt-1 block truncate text-[13px] text-[#5C5F56] sm:text-sm">
            {clubArea(club)}
          </span>
        </span>
      </Link>
      <button
        onClick={onSave}
        type="button"
        aria-label={`Save ${club.name}`}
        className="grid size-11 shrink-0 place-items-center rounded-full border border-black/15 bg-white hover:bg-[#F4EB7A]"
      >
        <Bookmark className="size-[19px]" aria-hidden />
      </button>
    </article>
  )
}

export function SavedCommunitiesView({
  communities,
  events,
  serverNowMs,
}: {
  communities: SavedClub[]
  events: SavedEvent[]
  serverNowMs: number
}) {
  const router = useRouter()
  const { savedSlugs, hydrated, storageAvailable, removeSaved, clearSaved, toggleSaved } =
    useSavedCommunities()
  const [upcoming, setUpcoming] = useState(false)
  const [now, setNow] = useState(serverNowMs)
  const heading = useRef<HTMLHeadingElement>(null)
  const { clubs, next, days, sessionCount, unavailable } = useMemo(
    () => savedDirectory(communities, events, savedSlugs, now),
    [communities, events, savedSlugs, now],
  )
  const suggestions = clubs.length ? [] : clubSuggestions(communities, next)
  useEffect(() => {
    const restore = () =>
      setUpcoming(new URLSearchParams(window.location.search).get('view') === 'upcoming')
    const tick = () => setNow(Date.now())
    const resume = () => {
      if (document.visibilityState !== 'visible') return
      tick()
      router.refresh()
    }
    restore()
    tick()
    const timer = window.setInterval(tick, 30000)
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('popstate', restore)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('popstate', restore)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [router])

  function changeView(value: boolean) {
    setUpcoming(value)
    window.history.replaceState(null, '', value ? '/saved?view=upcoming' : '/saved')
  }
  function returnFocus() {
    heading.current?.focus({ preventScroll: true })
  }
  return (
    <main className="mx-auto w-full max-w-[580px] px-[5%] pb-[max(3rem,env(safe-area-inset-bottom))] pt-6 sm:max-w-[1280px] sm:pt-9 lg:px-[4.4%]">
      <div className="flex items-center justify-between gap-3">
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-[clamp(34px,9.2vw,42px)] font-semibold leading-[1.07] tracking-[-0.058em] outline-none md:text-[50px]"
        >
          Saved
        </h1>
        <Link
          href="/map?view=clubs"
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-[#F4EB7A] px-4 text-[14px] font-semibold tracking-[-0.025em] hover:bg-[#EBE063] sm:px-5 sm:text-[15px]"
        >
          <Plus className="size-[17px]" aria-hidden /> Find clubs
        </Link>
      </div>
      {!storageAvailable && (
        <p role="status" className="mt-4 rounded-2xl bg-[#F6ECCA] px-4 py-3 text-[14px]">
          Browser storage is unavailable. Changes last until you reload or close this tab.
        </p>
      )}
      {!hydrated ? (
        <div role="status" className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <span className="sr-only">Loading saved clubs</span>
          {[1, 2, 3].map((id) => (
            <div
              key={id}
              className="aspect-[1.25] rounded-[23px] bg-[#EEECE5] motion-safe:animate-pulse"
            />
          ))}
        </div>
      ) : clubs.length ? (
        <>
          <nav
            aria-label="Saved views"
            className="mb-5 mt-3 flex gap-7 border-b border-black/15 sm:mb-7 sm:mt-5 sm:gap-9"
          >
            {[
              { label: 'Clubs', count: clubs.length, showUpcoming: false },
              { label: 'Upcoming', count: sessionCount, showUpcoming: true },
            ].map(({ label, count, showUpcoming }) => (
              <button
                key={label}
                type="button"
                aria-pressed={upcoming === showUpcoming}
                onClick={() => changeView(showUpcoming)}
                className="-mb-px flex min-h-[52px] items-center gap-1.5 border-b-[3px] border-transparent text-[16px] font-semibold tracking-[-0.025em] text-[#666861] aria-pressed:border-[#10110F] aria-pressed:text-black sm:min-h-[56px] sm:text-[18px]"
              >
                {label}{' '}
                <span className="text-xs font-medium tabular-nums text-[#686A63] sm:text-sm">
                  {count}
                </span>
              </button>
            ))}
          </nav>
          {!upcoming ? (
            <div className="grid items-start gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {clubs.map((club, index) => (
                <SavedClubCard
                  key={club.slug}
                  club={club}
                  event={next.get(club.slug)}
                  now={now}
                  priority={index < 3}
                  onRemove={() => {
                    undoRemoval(`Removed ${club.name}`, removeSaved(club.slug))
                    returnFocus()
                  }}
                />
              ))}
            </div>
          ) : sessionCount ? (
            <div className="max-w-[875px]">
              <p className="mb-6 text-sm tracking-[-0.01em] text-[#5A5C55] sm:mb-8 sm:text-[15px]">
                Sessions from your saved clubs
              </p>
              {[...days].map(([date, sessions]) => (
                <section
                  key={date}
                  className="mb-8 sm:mb-10 sm:grid sm:grid-cols-[170px_minmax(0,1fr)] sm:gap-5 lg:grid-cols-[225px_minmax(0,1fr)]"
                >
                  <h2 className="mb-2 flex items-baseline gap-2 text-[23px] font-semibold leading-tight tracking-[-0.045em] sm:flex-col sm:gap-1 sm:pt-2 sm:text-[26px]">
                    {discoveryDayLabel(date, now)}
                    {['Today', 'Tomorrow'].includes(discoveryDayLabel(date, now)) && (
                      <span className="text-sm font-medium tracking-[-0.015em] text-[#62635C]">
                        {new Date(date).toLocaleDateString('en-SG', {
                          weekday: 'short',
                          day: 'numeric',
                          month: 'short',
                          timeZone: 'UTC',
                        })}
                      </span>
                    )}
                  </h2>
                  <div className="min-w-0 divide-y divide-black/10">
                    {sessions.map((session) => (
                      <SavedSessionRow key={session.event.id} {...session} now={now} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="mx-auto max-w-[385px] py-11 text-center sm:py-20">
              <CalendarDays className="mx-auto size-8" aria-hidden />
              <h2 className="mt-4 text-[25px] font-semibold tracking-[-0.045em]">
                No upcoming sessions
              </h2>
              <p className="mt-1.5 text-[15px] leading-relaxed text-[#555750]">
                Your saved clubs have no upcoming dates listed. Check their club pages for the
                latest schedule.
              </p>
              <button
                type="button"
                onClick={() => changeView(false)}
                className="mt-4 min-h-11 rounded-full border border-black/20 px-5 text-sm font-semibold"
              >
                View saved clubs
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="mx-auto max-w-[600px]">
          <section className="pb-8 pt-9 text-center sm:pb-10 sm:pt-10">
            <span className="mx-auto grid size-[58px] place-items-center rounded-full bg-[#F4F1D3]">
              <Bookmark className="size-6" aria-hidden />
            </span>
            <h2 className="mt-4 text-[26px] font-semibold leading-tight tracking-[-0.05em] sm:text-[30px]">
              {unavailable ? 'Saved clubs unavailable' : 'No saved clubs yet'}
            </h2>
            <p className="mx-auto mt-2 max-w-[330px] text-balance text-[15px] leading-relaxed text-[#565851]">
              {unavailable
                ? 'Your bookmarks are still here. Check back later or explore another club.'
                : 'Tap the bookmark on a club to see its upcoming sessions here.'}
            </p>
          </section>
          {suggestions.length > 0 && (
            <section className="border-t border-black/15 pt-5">
              <h2 className="mb-1 text-[21px] font-semibold tracking-[-0.04em]">Clubs to try</h2>
              {suggestions.map((club) => (
                <Suggestion
                  key={club.slug}
                  club={club}
                  onSave={() => {
                    changeView(false)
                    toggleSaved(club.slug)
                    returnFocus()
                  }}
                />
              ))}
            </section>
          )}
        </div>
      )}
      {hydrated && (
        <footer
          className={`mt-7 border-t border-black/10 pt-2.5 text-[13px] text-[#64665E] sm:text-sm ${!clubs.length ? 'mx-auto max-w-[600px]' : ''}`}
        >
          {unavailable > 0 && clubs.length > 0 && (
            <p className="py-2">
              {unavailable === 1
                ? 'One saved club is currently unavailable.'
                : `${unavailable} saved clubs are currently unavailable.`}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <span className="py-3">
              {storageAvailable ? 'Saved in this browser only' : 'Temporary saves only'}
            </span>
            {savedSlugs.length > 0 && (
              <ClearList
                onClear={() => {
                  undoRemoval('Cleared saved clubs', clearSaved())
                  returnFocus()
                }}
              />
            )}
          </div>
        </footer>
      )}
    </main>
  )
}
