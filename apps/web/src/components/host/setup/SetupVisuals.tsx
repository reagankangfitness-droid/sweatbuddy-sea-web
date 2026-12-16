import Image from 'next/image'
import Link from 'next/link'
import { useState, useSyncExternalStore } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  MapPin,
  Plus,
  Repeat2,
  Search,
  UsersRound,
} from 'lucide-react'
import { getCategoryLabel } from '@/lib/directory-constants'
import { getImageCredit } from '@/lib/image-credits'
import { HOST_SESSION_TEMPLATES } from '@/lib/host-session-templates'

const subscribe = () => () => {}
export function useSetupReady() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
}

export type ClubOption = {
  slug: string
  name: string
  usualArea: string
  cover: string | null
  category: string
}

export const steps = ['club', 'profile', 'session'] as const
export type SetupStep = (typeof steps)[number]

export function Progress({
  step,
  visit,
  busy,
}: {
  step: SetupStep
  visit: (step: SetupStep) => void
  busy: boolean
}) {
  const active = steps.indexOf(step)
  return (
    <ol
      aria-label="Organiser setup"
      className="flex items-center gap-2 text-[13px] font-medium tracking-[-0.02em] sm:gap-3 sm:text-sm"
    >
      {steps.map((id, i) => {
        const chip = (
          <>
            <span
              className={`grid size-[25px] shrink-0 place-items-center rounded-full text-xs font-semibold sm:size-7 ${i === active ? 'bg-[#131410] text-[#F4EB7A]' : i < active ? 'bg-[#F4EB7A] text-black' : 'border border-black/20'}`}
            >
              {i < active ? <Check className="size-4" aria-hidden /> : i + 1}
            </span>
            {['Club', 'Profile', 'Session'][i]}
          </>
        )
        return (
          <li
            key={id}
            aria-current={i === active ? 'step' : undefined}
            className={`flex min-h-9 items-center gap-2 sm:gap-3 ${i ? 'flex-1' : ''} ${i > active ? 'text-[#686A61]' : 'text-black'}`}
          >
            {i > 0 && (
              <span
                aria-hidden
                className={`h-px flex-1 ${i <= active ? 'bg-black/45' : 'bg-black/15'}`}
              />
            )}
            {i < active ? (
              <button
                type="button"
                onClick={() => visit(id)}
                disabled={busy}
                className="-my-1 flex min-h-11 items-center gap-1.5 underline-offset-4 hover:underline sm:gap-2"
              >
                {chip}
              </button>
            ) : (
              <span className="flex items-center gap-1.5 sm:gap-2">{chip}</span>
            )}
          </li>
        )
      })}
    </ol>
  )
}

export function Photo({ src, priority = false }: { src?: string | null; priority?: boolean }) {
  const [failed, setFailed] = useState<string>()
  return src && src !== failed ? (
    <Image
      src={src}
      fill
      alt=""
      unoptimized
      priority={priority}
      className={
        priority && src === '/images/communities/padel-game-match-social.jpg'
          ? 'object-cover object-[50%_10%]'
          : 'object-cover object-[50%_36%]'
      }
      onError={() => setFailed(src)}
    />
  ) : (
    <span className="absolute inset-0 grid place-items-center bg-[#354C3C] text-[#F4EB7A]">
      <UsersRound className={priority ? 'size-12' : 'size-5'} aria-hidden />
    </span>
  )
}

export function Cover({
  src,
  title,
  detail,
  label,
  changeClub,
  clubSlug,
  preview,
}: {
  src?: string | null
  title: string
  detail?: string
  label?: string
  changeClub?: boolean
  clubSlug?: string
  preview?: string
}) {
  const credit = clubSlug && getImageCredit(clubSlug)
  return (
    <div className="relative isolate flex min-h-[clamp(154px,45vw,242px)] flex-col justify-between overflow-hidden rounded-[21px] bg-[#253329] p-4 text-white sm:p-5 lg:min-h-[clamp(532px,69vh,666px)] lg:rounded-[28px] lg:p-8">
      <div className="absolute inset-0 -z-20">
        <Photo src={src} priority />
      </div>
      <span
        aria-hidden
        className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,#000c,transparent_73%)] lg:bg-[linear-gradient(0deg,#000d,transparent_58%)]"
      />
      <div className="flex items-center justify-between gap-3">
        {label && (
          <span className="rounded-full bg-[#10110F]/80 px-3 py-1.5 text-xs font-medium backdrop-blur max-[380px]:px-2.5 max-[380px]:text-[11px] sm:text-[13px]">
            {label}
          </span>
        )}
        {changeClub && (
          <Link
            href="/host/setup"
            aria-label="Change club"
            className="-my-1.5 ml-auto flex min-h-11 items-center text-xs font-medium sm:text-[13px]"
          >
            <span className="flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-black shadow-sm hover:bg-white max-[380px]:size-9 max-[380px]:justify-center max-[380px]:p-0">
              <Repeat2 className="size-[15px] max-[380px]:size-[18px]" aria-hidden />{' '}
              <span className="max-[380px]:sr-only">Change club</span>
            </span>
          </Link>
        )}
      </div>
      <div className="pt-5 [overflow-wrap:anywhere]">
        <p className="text-balance text-[clamp(24px,6.85vw,36px)] font-semibold leading-[1.04] tracking-[-0.055em] lg:text-[clamp(36px,3.6vw,50px)]">
          {title}
        </p>
        {detail && (
          <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-medium leading-snug tracking-[-0.01em] lg:mt-3 lg:text-base">
            <MapPin className="size-[15px] shrink-0 lg:size-[18px]" aria-hidden />
            {detail}
          </p>
        )}
        {preview && (
          <p className="mt-4 hidden whitespace-pre-line text-[16px] leading-relaxed tracking-[-0.01em] text-white/95 lg:line-clamp-5">
            {preview}
          </p>
        )}
        {credit && (
          <a
            href={credit.url}
            target="_blank"
            rel="noreferrer"
            className="mt-1.5 block w-fit text-[11px] underline underline-offset-2 lg:mt-3"
          >
            Photo by {credit.label}
          </a>
        )}
      </div>
    </div>
  )
}

export function ClubSearch({
  options,
  missingClub,
}: {
  options: ClubOption[]
  missingClub: boolean
}) {
  // Wait for the filter handler before accepting keystrokes on a cold load.
  const ready = useSetupReady()
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(3)
  const terms = search.trim().toLowerCase().split(/\s+/)
  const matches = options.filter((c) =>
    terms.every((term) =>
      [c.name, c.usualArea, getCategoryLabel(c.category)].join(' ').toLowerCase().includes(term),
    ),
  )
  return (
    <>
      {missingClub && (
        <p role="status" className="mt-3 text-sm text-[#8B4223]">
          That listing is unavailable. Try another club or continue without one.
        </p>
      )}
      <label className="relative mt-5 block">
        <span className="sr-only">Search clubs by name, sport or area</span>
        <Search aria-hidden className="absolute left-4 top-4 size-[19px] text-[#575953]" />
        <input
          type="search"
          disabled={!ready}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setLimit(3)
          }}
          placeholder="Club name, sport or area"
          className="h-[52px] w-full rounded-2xl border border-black/20 bg-white pl-11 pr-4 text-base placeholder:text-[#696C63] focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
        />
      </label>
      <span role="status" className="sr-only">
        {matches.length} clubs found
      </span>
      <ul className="mt-2 divide-y divide-black/10">
        {matches.slice(0, limit).map((c) => (
          <li key={c.slug}>
            <Link
              href={'/host/setup?club=' + encodeURIComponent(c.slug)}
              prefetch={false}
              className="group flex min-w-0 items-center gap-3 py-3"
            >
              <span className="relative size-[52px] shrink-0 overflow-hidden rounded-[13px] bg-black/5">
                <Photo src={c.cover} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold leading-tight tracking-[-0.025em] [overflow-wrap:anywhere] group-hover:underline">
                  {c.name}
                </span>
                <span className="mt-1 block truncate text-[13px] text-[#55564F]">
                  {[getCategoryLabel(c.category), c.usualArea].filter(Boolean).join(' · ')}
                </span>
              </span>
              <ChevronRight aria-hidden className="size-[18px] shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
      {matches.length === 0 && (
        <p className="py-5 text-[15px] text-[#55564F]">
          No matching clubs. You can still set up a host profile and publish a session.
        </p>
      )}
      {matches.length > limit && (
        <button
          type="button"
          onClick={() => setLimit(limit + 8)}
          className="flex min-h-11 items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline"
        >
          Show more clubs <Plus className="size-4" aria-hidden />
        </button>
      )}
      <Link
        href="/host/setup?step=profile"
        className="sticky bottom-[max(10px,env(safe-area-inset-bottom))] mt-2 flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#F4EB7A] px-4 text-[15px] shadow-[0_14px_0_#FAF9F6,0_0_0_7px_#FAF9F6] lg:static lg:shadow-none font-semibold tracking-tight hover:bg-[#EBE063]"
      >
        Continue without a listing <ArrowRight className="size-[18px]" aria-hidden />
      </Link>
    </>
  )
}

export function SessionChoices({
  choice,
  choose,
  category,
}: {
  choice: string
  choose: (id: string) => void
  category?: string
}) {
  const templates = [...HOST_SESSION_TEMPLATES].sort(
    (a, b) => Number(b.category === category) - Number(a.category === category),
  )
  return (
    <fieldset className="mt-3 min-w-0 divide-y divide-black/10">
      <legend className="sr-only">Choose a session template</legend>
      {[
        ...templates,
        { id: '', label: 'Start from scratch', image: null, durationLabel: '', capacity: '' },
      ].map((t) => (
        <label
          key={t.id}
          className="group flex min-h-[66px] cursor-pointer items-center gap-3 py-2.5"
        >
          <input
            className="peer sr-only"
            type="radio"
            name="template"
            checked={choice === t.id}
            onChange={() => choose(t.id)}
            value={t.id}
          />
          <span className="relative grid h-[46px] w-[62px] shrink-0 place-items-center overflow-hidden rounded-[11px] bg-[#ECEBE5] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2">
            {t.image ? <Photo src={t.image} /> : <Plus className="size-5" aria-hidden />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold leading-tight tracking-[-0.027em] group-hover:underline">
              {t.label}
            </span>
            {t.id && (
              <span className="mt-0.5 block text-[13px] text-[#585A53]">
                {t.durationLabel} · {t.capacity} spots
              </span>
            )}
          </span>
          <span
            aria-hidden
            className="grid size-[22px] shrink-0 place-items-center rounded-full border border-black/25 peer-checked:border-black peer-checked:bg-black peer-checked:text-[#F4EB7A]"
          >
            {t.id === choice && <Check className="size-3.5" strokeWidth={3} />}
          </span>
        </label>
      ))}
    </fieldset>
  )
}
