'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Link2,
  Pencil,
  RotateCcw,
  Users,
} from 'lucide-react'
import { Instagram } from '@/components/icons/InstagramIcon'
import { getCategoryLabel } from '@/lib/directory-constants'
import { formatSgEventDateTime, formatSgd } from '@/lib/hosted-events'
import { parsePosterCover } from '@/lib/poster-studio'
import { buildInviteText, inviteLinks, type SessionInvitation } from '@/lib/session-invitation'
import { CopyButton, InviteDialog, StoryDialog, yellowAction } from './InviteDialog'

type Channel = 'WhatsApp' | 'Telegram'
type Props = {
  session: SessionInvitation
  rosterHref: string
  origin?: string
  preview?: boolean
  justCreated?: boolean
}

function ChannelIcon({ channel }: { channel: Channel }) {
  return channel === 'Telegram' ? (
    <svg className="size-7" aria-hidden viewBox="0 0 24 24" fill="currentColor">
      <path d="M20.8 3.9 3.2 10.7c-1.2.47-1.15 1.11-.13 1.43l4.47 1.4 10.33-6.5c.49-.32.93-.15.56.18l-8.37 7.56-.32 4.53c.47 0 .68-.21.94-.46l2.19-2.14 4.57 3.37c.84.47 1.43.22 1.64-.8l2.93-13.82c.27-1.26-.45-1.85-1.21-1.55Z" />
    </svg>
  ) : (
    <svg className="size-[29px]" aria-hidden viewBox="0 0 24 24" fill="none">
      <path
        d="M3.9 16.7a9.2 9.2 0 1 1 3.45 3.33L2.6 21.4l1.3-4.7Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M8.2 7.1c.27-.28.53-.36.93-.36h.5c.24 0 .42.13.56.46l1 2.42c.12.27.07.49-.08.69l-.75 1c-.13.17-.12.36.01.57.77 1.28 1.79 2.19 3.23 2.8.23.1.4.08.55-.1l1.06-1.27c.16-.19.36-.25.64-.12l2.22 1.07c.3.15.41.26.4.52-.03.83-.34 1.55-.92 1.97-.72.51-1.53.72-2.41.55-1.77-.31-3.85-1.39-5.36-2.97-1.52-1.59-2.56-3.32-2.56-4.85 0-.97.4-1.76.98-2.38Z"
        fill="currentColor"
      />
    </svg>
  )
}

const action =
  'flex min-w-0 flex-col items-center justify-center gap-2 rounded-2xl text-[12px] font-medium tracking-[-0.015em] outline-offset-4 transition-transform hover:-translate-y-0.5 max-[360px]:text-[11px] sm:text-[14px]'
const circle = 'grid size-12 place-items-center rounded-full text-white sm:size-[54px]'
function ShareChoice({
  channel,
  href,
  preview,
  onPreview,
}: {
  channel: Channel
  href: string
  preview: boolean
  onPreview: () => void
}) {
  const icon = (
    <>
      <span className={circle + (channel === 'WhatsApp' ? ' bg-[#17B961]' : ' bg-[#229ED9]')}>
        <ChannelIcon channel={channel} />
      </span>
      {channel}
    </>
  )
  return preview ? (
    <button className={action} type="button" onClick={onPreview}>
      {icon}
    </button>
  ) : (
    <a className={action} href={href} target="_blank" rel="noopener noreferrer">
      {icon}
    </a>
  )
}

function Cover({ session: s }: { session: SessionInvitation }) {
  const [failed, setFailed] = useState(false)
  const poster = parsePosterCover(s.coverImage)
  const { dateLabel, timeLabel } = formatSgEventDateTime(s.startsAt, s.endsAt)
  return (
    <div
      className="relative isolate flex min-h-[clamp(196px,56vw,296px)] min-w-0 flex-col justify-between overflow-hidden rounded-[22px] bg-[#21362B] p-[18px] text-white sm:p-6 lg:min-h-[clamp(520px,70vh,680px)] lg:rounded-[30px] lg:p-8"
      style={poster ? { background: poster.theme.cssBackground } : undefined}
    >
      {s.coverImage && !failed && !poster && (
        // Use the original event image, including the host's uploaded cover.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          alt=""
          src={s.coverImage}
          referrerPolicy="no-referrer"
          className="absolute inset-0 -z-20 size-full object-cover object-[50%_28%] lg:object-center"
          onError={() => setFailed(true)}
        />
      )}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,rgba(5,8,5,.93),rgba(5,8,5,.52)_31%,transparent_67%)] lg:bg-[linear-gradient(0deg,rgba(5,8,5,.93),rgba(5,8,5,.47)_28%,transparent_58%)]"
      />
      <span className="w-fit rounded-full bg-black/75 px-3 py-1.5 text-xs font-medium tracking-tight backdrop-blur sm:text-sm">
        {getCategoryLabel(s.category)} · {s.isFull ? 'Waitlist' : formatSgd(s.priceCents)}
      </span>
      <div className="mt-10 [overflow-wrap:anywhere]">
        <p className="text-[13px] font-semibold tracking-tight text-[#F4EB7A] sm:text-base">
          {s.hostName}
        </p>
        <h2 className="mt-1 text-balance text-[clamp(25px,6.8vw,36px)] font-semibold leading-[1.02] tracking-[-0.055em] lg:mt-2 lg:text-[clamp(41px,4vw,58px)]">
          {s.title}
        </h2>
        <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-[13px] font-medium leading-snug tracking-[-0.015em] sm:text-base lg:mt-4">
          <span>{dateLabel}</span>
          <span aria-hidden>·</span>
          <span>{timeLabel}</span>
        </p>
      </div>
    </div>
  )
}

function Message({
  message,
  change,
  original,
  disabled,
}: {
  message: string
  change: (value: string) => void
  original: string
  disabled: boolean
}) {
  const [editing, setEditing] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const prior = useRef(message)
  function finish(restore: boolean) {
    if (restore || !message.trim()) change(prior.current)
    setEditing(false)
    requestAnimationFrame(() => toggle.current?.focus({ preventScroll: true }))
  }
  return (
    <div className="mt-3 border-t border-black/15 pt-1 sm:mt-5 sm:pt-3">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <label
          htmlFor={editing ? 'invite-text' : undefined}
          className="text-[17px] font-semibold tracking-[-0.032em] sm:text-[19px]"
        >
          Your message
        </label>
        {editing ? (
          <div className="flex gap-2 text-[13px] font-semibold">
            <button
              type="button"
              onClick={() => {
                change(original)
                field.current?.focus()
              }}
              className="inline-flex min-h-11 items-center gap-1.5 text-[#575953]"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              Reset
            </button>
            <button
              type="button"
              onClick={() => finish(false)}
              className="inline-flex min-h-11 items-center gap-1.5"
            >
              <Check className="size-4" aria-hidden />
              Done
            </button>
          </div>
        ) : (
          <button
            type="button"
            ref={toggle}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-semibold tracking-tight hover:underline"
            disabled={disabled}
            onClick={() => {
              prior.current = message
              setEditing(true)
              requestAnimationFrame(() => field.current?.focus())
            }}
          >
            <Pencil className="size-[15px]" aria-hidden />
            Edit
          </button>
        )}
      </div>
      {editing ? (
        <>
          <textarea
            id="invite-text"
            ref={field}
            value={message}
            maxLength={1200}
            rows={7}
            onChange={(e) => change(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                finish(true)
              }
            }}
            className="block w-full resize-y rounded-[16px] border border-black/25 bg-white p-3.5 text-base leading-[1.42] focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
          />
          <p className="mt-2 flex justify-between gap-2 text-[12px] text-[#5D5F58]">
            The RSVP link is added automatically.<span>{message.length}/1200</span>
          </p>
        </>
      ) : (
        <p className="whitespace-pre-line text-[14px] leading-[1.36] tracking-[-0.01em] text-[#40423D] [overflow-wrap:anywhere] sm:text-[15px] sm:leading-[1.46]">
          {message}
        </p>
      )}
    </div>
  )
}

function InviteHeader({ rosterHref, guestPath }: { rosterHref: string; guestPath: string }) {
  return (
    <header className="bg-[#0A0A0A] pt-[env(safe-area-inset-top)] text-white">
      <nav
        aria-label="Invitation"
        className="mx-auto grid min-h-14 max-w-[1440px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center px-[5%] text-[13px] font-medium tracking-tight sm:min-h-[68px] sm:px-[4.4%] sm:text-sm"
      >
        <Link
          href={rosterHref}
          replace
          className="inline-flex min-h-11 items-center gap-1.5 justify-self-start hover:underline"
        >
          <ArrowLeft className="size-4 shrink-0" aria-hidden />
          {rosterHref === '/host' ? 'Sessions' : 'Guests'}
        </Link>
        <Link
          href="/"
          aria-label="SweatBuddies home"
          className="inline-flex min-h-11 items-center text-[21px] font-semibold leading-none tracking-[-0.06em] max-[350px]:text-[18px] sm:text-[27px]"
        >
          sweat<span className="font-normal italic text-[#F4EB7A]">buddies</span>
        </Link>
        <Link
          href={guestPath}
          target="_blank"
          aria-label="View guest page"
          className="inline-flex min-h-11 items-center gap-1 justify-self-end hover:underline"
        >
          <span className="hidden sm:inline">Guest page</span>
          <span className="sm:hidden">View</span>
          <ArrowUpRight className="size-4" aria-hidden />
        </Link>
      </nav>
    </header>
  )
}

export function SessionInvite({
  session,
  rosterHref,
  origin,
  preview = false,
  justCreated = true,
}: Props) {
  const [base, setBase] = useState(origin || '')
  useEffect(() => {
    if (!origin) setBase(window.location.origin)
  }, [origin])
  const guestPath = '/e/' + encodeURIComponent(session.slug)
  const url = base + guestPath
  const draft = buildInviteText(session)
  const [edited, change] = useState<string>()
  const message = edited ?? draft
  const links = inviteLinks(message, url)
  const [dialog, show] = useState<Channel | 'Story' | 'link' | null>(null)
  const [copied, setCopied] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  async function copyLink() {
    window.clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      timer.current = window.setTimeout(() => setCopied(false), 2000)
    } catch {
      show('link')
    }
  }
  function channel(platform: Channel, href: string) {
    return (
      <ShareChoice
        channel={platform}
        href={href}
        preview={preview}
        onPreview={() => show(platform)}
      />
    )
  }
  const close = () => show(null)
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#11120F]">
      <InviteHeader rosterHref={rosterHref} guestPath={guestPath} />
      <main className="mx-auto grid max-w-[610px] grid-cols-[minmax(0,1fr)] items-start gap-y-4 px-[5%] pb-[max(24px,env(safe-area-inset-bottom))] pt-5 sm:px-8 sm:pt-7 lg:max-w-[1170px] lg:grid-cols-[minmax(0,1.03fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-[clamp(56px,6.4vw,96px)] lg:gap-y-6 lg:px-12 lg:py-[clamp(36px,6vh,74px)]">
        <div className="lg:col-start-2 lg:row-start-1 lg:mt-6">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-semibold tracking-[-0.01em] text-[#296146] sm:text-sm">
            <CheckCircle2 className="size-[17px]" aria-hidden />
            {justCreated ? 'Session published' : 'Session live'}
            <span className="font-normal text-[#5A5C54]">
              · &nbsp;{session.listedOnMap ? 'Public' : 'Link only'}
            </span>
          </div>
          <h1 className="mt-1.5 text-[clamp(32px,9.3vw,42px)] font-semibold leading-[1.05] tracking-[-0.058em] lg:mt-3 lg:text-[clamp(44px,4.2vw,60px)]">
            Invite your crew
          </h1>
        </div>
        <div className="lg:sticky lg:top-7 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <Cover session={session} />
        </div>
        <section aria-label="Share invitation" className="min-w-0 lg:col-start-2 lg:row-start-2">
          <div
            role="group"
            aria-label="Share options"
            className="grid grid-cols-4 items-start gap-1 lg:-mx-3"
          >
            {channel('WhatsApp', links.whatsapp)}
            {channel('Telegram', links.telegram)}
            <button type="button" onClick={() => show('Story')} className={action}>
              <span
                className={
                  circle +
                  ' bg-[linear-gradient(35deg,#F99931_10%,#EC3759_42%,#BF28AA_67%,#6353C5)]'
                }
              >
                <Instagram aria-hidden className="size-[27px]" />
              </span>
              IG Story
            </button>
            <button
              type="button"
              disabled={!base}
              onClick={copyLink}
              aria-live="polite"
              className={action}
            >
              <span className={circle + (copied ? ' bg-[#276243]' : ' bg-[#181915]')}>
                {copied ? (
                  <Check className="size-6" aria-hidden />
                ) : (
                  <Link2 className="size-6 -rotate-45" aria-hidden />
                )}
              </span>
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
          <Message original={draft} message={message} change={change} disabled={!base} />
          {session.listedOnMap ? null : (
            <p className="mt-3 rounded-xl bg-[#F1EEDD] p-3 text-[13px]">
              Anyone who receives this link can open the session.
            </p>
          )}
          <div className="mt-4 sm:mt-6">
            <CopyButton label="Copy invite with link" value={links.text} className={yellowAction} />
          </div>
          <Link
            replace
            href={rosterHref}
            className="mt-1 flex min-h-11 w-full items-center justify-center gap-2 text-sm font-semibold tracking-tight hover:underline"
          >
            <Users className="size-4" aria-hidden />
            {rosterHref === '/host' ? 'My sessions' : 'Manage guest list'}
          </Link>
          {preview && (
            <p className="mt-1 text-center text-xs text-[#64665E]">
              Local preview · No messages will be sent.
            </p>
          )}
        </section>
      </main>
      {dialog === 'Story' && (
        <StoryDialog
          slug={session.slug}
          url={url}
          preview={preview}
          poster={!!parsePosterCover(session.coverImage)}
          close={close}
        />
      )}
      {dialog === 'link' && (
        <InviteDialog
          title="Copy RSVP link"
          description="Select the link and copy it from your device’s menu."
          close={close}
        >
          <input
            aria-label="RSVP link"
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
            onClick={(e) => e.currentTarget.select()}
            className="mt-4 h-12 w-full rounded-xl border border-black/20 bg-white px-3 text-base"
          />
        </InviteDialog>
      )}
      {(dialog === 'Telegram' || dialog === 'WhatsApp') && (
        <InviteDialog
          title={dialog + ' preview'}
          description="In the live app, you’ll choose a chat before sending. This preview stays on your device."
          close={close}
        >
          <div className="my-4 overflow-hidden rounded-[18px] border border-black/10 bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt="Guest link preview"
              className="aspect-[1200/630] w-full bg-black/5 object-cover"
              src={'/api/events/' + encodeURIComponent(session.slug) + '/og'}
              onError={(e) => {
                e.currentTarget.hidden = true
              }}
            />
            <p className="whitespace-pre-wrap p-4 text-[14px] leading-[1.45] [overflow-wrap:anywhere]">
              {links.text}
            </p>
          </div>
          <CopyButton value={links.text} label="Copy invite with link" className={yellowAction} />
        </InviteDialog>
      )}
    </div>
  )
}
