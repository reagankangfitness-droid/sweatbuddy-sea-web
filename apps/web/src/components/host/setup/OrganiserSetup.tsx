'use client'

import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, CheckCircle2, Clock3, Mail, Plus, ShieldCheck } from 'lucide-react'
import type { ClubClaimStatus } from '@/lib/host-onboarding'
import { getCategoryLabel } from '@/lib/directory-constants'
import { findHostSessionTemplate, HOST_SESSION_TEMPLATES } from '@/lib/host-session-templates'
import { HostLoginForm } from '../HostLoginForm'
import {
  ClubSearch,
  Cover,
  Progress,
  SessionChoices,
  useSetupReady,
  type ClubOption,
  type SetupStep,
} from './SetupVisuals'

type Introduction = { name: string; clubName: string; homeArea: string; bio: string }
type SetupProps = {
  host: (Introduction & { email: string; handle: string | null }) | null
  club: (ClubOption & { description: string }) | null
  initialStatus: ClubClaimStatus
  requestedStep: SetupStep
  initialTemplate?: string
  options: ClubOption[]
  missingClub: boolean
}

const field =
  'mt-1.5 block min-h-12 w-full rounded-[14px] border border-black/20 bg-white px-3.5 py-2.5 text-base font-normal leading-snug tracking-[-0.014em] text-[#11120F] placeholder:text-[#75776F] focus:border-black focus:outline-none focus:ring-1 focus:ring-black'
const label = 'block text-[14px] font-semibold tracking-[-0.015em]'
const primary =
  'inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#F4EB7A] px-4 py-3 text-[16px] font-semibold tracking-[-0.023em] text-[#11120F] transition-colors hover:bg-[#EBE063] disabled:opacity-60'
const secondary =
  'mx-auto flex min-h-11 items-center justify-center gap-1.5 text-[14px] font-semibold tracking-[-0.01em] underline-offset-4 hover:underline'

function Footer({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-1 mt-2 bg-[#FAF9F6] px-1 pb-[max(10px,env(safe-area-inset-bottom))] pt-3 lg:static lg:mt-4 lg:pb-0">
      {children}
    </div>
  )
}

function Pending({ approved }: { approved: boolean }) {
  const Icon = approved ? CheckCircle2 : Clock3
  return (
    <p
      role="status"
      className={`mb-2 flex items-center gap-1.5 text-[13px] font-semibold ${approved ? 'text-[#296146]' : 'text-[#805417]'}`}
    >
      <Icon className="size-4" aria-hidden />
      {approved ? 'Club linked' : 'Claim in review'}
    </p>
  )
}

function Submit({ busy, children }: { busy: boolean; children: ReactNode }) {
  // Avoid a native page reload while the interactive form is hydrating.
  const ready = useSetupReady()
  return (
    <button type="submit" disabled={!ready || busy} className={primary}>
      {busy ? (
        'Saving…'
      ) : (
        <>
          {children}
          <ArrowRight className="size-[18px]" aria-hidden />
        </>
      )}
    </button>
  )
}

async function send(url: string, method: 'POST' | 'PATCH', body: unknown) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.ok)
    throw new Error(data?.error || 'We couldn’t save that. Please try again.')
}

export function OrganiserSetup({
  host,
  club,
  initialStatus,
  requestedStep,
  initialTemplate,
  options,
  missingClub,
}: SetupProps) {
  const router = useRouter()
  const [status, setStatus] = useState(initialStatus)
  const approved = status === 'approved'
  const claimed = approved || status === 'pending'
  const [step, setStep] = useState<SetupStep>(
    missingClub || (club && !claimed) ? 'club' : requestedStep,
  )
  const [signingIn, setSigningIn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [email, setEmail] = useState(host?.email ?? '')
  const [proof, setProof] = useState('')
  const [note, setNote] = useState('')
  const [profile, setProfile] = useState<Introduction>(() => ({
    name: host?.name ?? '',
    clubName: host?.clubName || club?.name.slice(0, 120) || '',
    homeArea: host?.homeArea || club?.usualArea.slice(0, 80) || '',
    bio: host?.bio || club?.description.slice(0, 500) || '',
  }))
  const [choice, choose] = useState(
    initialTemplate ??
      HOST_SESSION_TEMPLATES.find((t) => t.category === club?.category && t.id !== 'plunge')?.id ??
      (club ? '' : 'run'),
  )
  const heading = useRef<HTMLHeadingElement>(null)
  const template = findHostSessionTemplate(choice)
  const login = !host && (signingIn || step !== 'club')
  const finding = !club && step === 'club'
  const isClaim = step === 'club' && !claimed && !finding && !login
  const slug = club?.slug
  const params = new URLSearchParams()
  if (slug) params.set('club', slug)
  function setupHref(dest: SetupStep, selected = choice) {
    const query = new URLSearchParams(params)
    if (dest !== 'club') query.set('step', dest)
    if (dest === 'session' && selected) query.set('vibe', selected)
    return '/host/setup' + (query.size ? '?' + query : '')
  }
  const editorParams = new URLSearchParams({ setup: '1' })
  if (slug && claimed) editorParams.set('club', slug)
  if (choice) editorParams.set('vibe', choice)

  function next(dest: SetupStep) {
    if (dest === 'club' && !club) {
      router.push('/host/setup')
      return
    }
    setStep(dest)
    setSigningIn(false)
    setError('')
    if (host) window.history.replaceState(null, '', setupHref(dest))
    window.scrollTo(0, 0)
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }
  function bind(key: keyof Introduction) {
    return {
      value: profile[key],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        setProfile({ ...profile, [key]: event.target.value })
      },
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError('')
    if (profile.name.trim().length < (isClaim ? 2 : 1)) {
      setError('Enter your name so guests know who is hosting.')
      return
    }
    if (isClaim && proof.trim().length < 2) {
      setError('Add a club handle or website so we can check your connection.')
      return
    }
    setBusy(true)
    try {
      if (isClaim && club) {
        await send('/api/directory/claim', 'POST', {
          communitySlug: club.slug,
          organizerName: profile.name.trim(),
          organizerEmail: email.trim(),
          proofHandle: proof.trim(),
          note: note.trim() || undefined,
        })
        setStatus('pending')
        next('profile')
      } else if (step === 'profile' && host) {
        await send('/api/account/me', 'PATCH', profile)
        next('session')
      }
    } catch (err) {
      setError(
        err instanceof Error && !(err instanceof TypeError)
          ? err.message
          : 'We couldn’t connect. Check your connection and try again.',
      )
    } finally {
      setBusy(false)
    }
  }
  function stepCopy() {
    if (login) {
      return claimed
        ? [
            'Claim received',
            'Sign in with the email on your claim to set up your host profile while we review it.',
          ]
        : [
            'Sign in to continue',
            'Use your organiser email to save your profile and manage your sessions.',
          ]
    }
    if (finding)
      return ['Find your club', 'Search the directory or start with your own host profile.']
    if (isClaim)
      return [
        'Claim your club',
        status === 'declined'
          ? 'We couldn’t verify your last request. Try again with a link that shows your role.'
          : 'Share an official club link so we can check that you’re an organiser.',
      ]
    if (step === 'club') {
      return approved
        ? [
            'Your club is linked',
            'You can publish sessions on this club’s page. Check your host profile before you start.',
          ]
        : [
            'We’re checking your claim',
            'While we review your link, you can set up your profile and publish a standalone session.',
          ]
    }
    if (step === 'profile') {
      return [
        club ? 'Introduce your club' : 'Introduce yourself',
        'These details appear on your public host profile.' +
          (club ? ' The club listing stays the same.' : ''),
      ]
    }
    if (approved)
      return [
        'Choose a session',
        'Your club will be linked. You can edit every detail before publishing.',
      ]
    if (claimed)
      return [
        'Choose a session',
        'You can publish a standalone session now and link it to the club after approval.',
      ]
    return [
      'Choose a session',
      'Start with a template or your own idea. You can edit every detail before publishing.',
    ]
  }
  const [title, intro] = stepCopy()
  const useClubPhoto = Boolean(approved && club?.cover && club.category === template?.category)
  const cover =
    !login && step === 'session' && template
      ? {
          src: useClubPhoto ? club?.cover : template.image,
          title: template.title,
          label: 'Session preview',
          clubSlug: useClubPhoto ? slug : undefined,
        }
      : !login && step === 'profile'
        ? {
            src: club ? club.cover : '/images/hero/run-club.jpg',
            title: profile.clubName.trim() || profile.name.trim() || 'Your host profile',
            label: 'Profile preview',
            detail: profile.homeArea.trim(),
            preview: profile.bio.trim(),
            clubSlug: slug,
          }
        : club
          ? {
              src: club.cover,
              title: club.name,
              label: getCategoryLabel(club.category),
              detail: club.usualArea,
              changeClub: step === 'club' && !login,
              clubSlug: slug,
            }
          : { src: '/images/hero/run-club.jpg', title: 'Organiser setup' }
  return (
    <div className="grid min-w-0 gap-y-4 lg:grid-cols-[minmax(0,1.03fr)_minmax(0,1fr)] lg:items-start lg:gap-x-[clamp(50px,6.6vw,92px)] lg:gap-y-0">
      <div className="lg:col-start-2 lg:row-start-1 lg:mb-8 lg:mt-2">
        <Progress step={step} busy={busy} visit={next} />
      </div>
      <div className="min-w-0 lg:sticky lg:top-6 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <Cover {...cover} />
      </div>
      <section
        aria-labelledby="setup-title"
        className="min-w-0 pt-0.5 lg:col-start-2 lg:row-start-2 lg:pt-0"
      >
        {claimed && !login && <Pending approved={approved} />}
        <h1
          id="setup-title"
          ref={heading}
          tabIndex={-1}
          className="text-balance text-[clamp(29px,8.2vw,36px)] font-semibold leading-[1.06] tracking-[-0.055em] outline-none lg:text-[clamp(38px,3.45vw,48px)]"
        >
          {title}
        </h1>
        <p className="mt-2 text-pretty text-[15px] leading-[1.43] tracking-[-0.013em] text-[#55564F] lg:mt-3 lg:text-[16px]">
          {intro}
        </p>
        {login ? (
          <>
            <HostLoginForm
              variant="organiser"
              initialEmail={email}
              next={setupHref(signingIn ? 'club' : step)}
            />
            {signingIn && (
              <button type="button" className={secondary} onClick={() => setSigningIn(false)}>
                Back to claim
              </button>
            )}
          </>
        ) : finding ? (
          <ClubSearch options={options} missingClub={missingClub} />
        ) : isClaim ? (
          <form onSubmit={save} className="mt-5 lg:mt-6">
            <fieldset disabled={busy} className="grid min-w-0 gap-4">
              <label className={label}>
                Your name
                <input
                  {...bind('name')}
                  className={field}
                  required
                  minLength={2}
                  maxLength={120}
                  placeholder="First and last name"
                  autoComplete="name"
                />
              </label>
              {!host && (
                <label className={label}>
                  Organiser email
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    className={field}
                    required
                    maxLength={160}
                    placeholder="you@club.com"
                    autoComplete="email"
                  />
                </label>
              )}
              <label className={label}>
                Club handle or website
                <input
                  value={proof}
                  onChange={(e) => setProof(e.target.value)}
                  className={field}
                  required
                  minLength={2}
                  maxLength={200}
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="@yourclub or a link to your club"
                />
              </label>
            </fieldset>
            <details className="group mt-1">
              <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-sm font-medium tracking-tight [&::-webkit-details-marker]:hidden">
                <Plus className="size-4 group-open:rotate-45" aria-hidden /> Add a note{' '}
                <span className="font-normal text-[#66685F]">(optional)</span>
              </summary>
              <label>
                <span className="sr-only">Note for the reviewer</span>
                <textarea
                  className={field + ' mb-3'}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  disabled={busy}
                  maxLength={1000}
                  placeholder="Tell us how you’re involved."
                />
              </label>
            </details>
            {host && (
              <p className="mt-2 flex items-center gap-2 text-[13px] text-[#53554D] [overflow-wrap:anywhere]">
                <Mail className="size-4 shrink-0" aria-hidden />
                Claiming with {host.email}
              </p>
            )}
            {error && (
              <p role="alert" className="mt-3 text-sm text-[#9E331D]">
                {error}
              </p>
            )}
            <Footer>
              <Submit busy={busy}>Submit claim</Submit>
            </Footer>
            {!host && (
              <button
                type="button"
                className={secondary}
                onClick={() => setSigningIn(true)}
                disabled={busy}
              >
                Already submitted? Sign in
              </button>
            )}
            {host && (
              <p className="mt-1 flex items-start justify-center gap-1.5 text-pretty text-[13px] leading-snug text-[#5A5C54]">
                <ShieldCheck aria-hidden className="mt-px size-4 shrink-0" />
                Your proof stays off the public page.
              </p>
            )}
          </form>
        ) : step === 'club' ? (
          <div className="mt-6">
            <button type="button" className={primary} onClick={() => next('profile')}>
              Continue to profile <ArrowRight className="size-[18px]" aria-hidden />
            </button>
            <button type="button" className={secondary} onClick={() => next('session')}>
              Go to sessions
            </button>
          </div>
        ) : step === 'profile' ? (
          <form onSubmit={save} className="mt-5">
            <fieldset disabled={busy} className="grid min-w-0 gap-3.5">
              <div className="grid gap-3.5 min-[380px]:grid-cols-2">
                <label className={label}>
                  Your name
                  <input
                    {...bind('name')}
                    className={field}
                    required
                    maxLength={120}
                    autoComplete="name"
                    placeholder="Your name"
                  />
                </label>
                <label className={label}>
                  Club name <span className="font-normal text-[#62645D]">(optional)</span>
                  <input
                    {...bind('clubName')}
                    className={field}
                    maxLength={120}
                    placeholder="Club or crew"
                    autoComplete="organization"
                  />
                </label>
              </div>
              <label className={label}>
                Usual area
                <input
                  {...bind('homeArea')}
                  className={field}
                  maxLength={80}
                  placeholder="e.g. Marina Bay"
                />
              </label>
              <label className={label}>
                <span className="flex items-baseline justify-between gap-2">
                  What can guests expect?
                  <span aria-hidden className="text-xs font-normal tabular-nums text-[#60615C]">
                    {profile.bio.length}/500
                  </span>
                </span>
                <textarea
                  {...bind('bio')}
                  rows={4}
                  maxLength={500}
                  className={field + ' resize-y'}
                  placeholder="What do you do together? Who’s welcome?"
                />
              </label>
            </fieldset>
            {error && (
              <p role="alert" className="mt-3 text-sm text-[#9E331D]">
                {error}
              </p>
            )}
            <Footer>
              <Submit busy={busy}>Save profile and continue</Submit>
            </Footer>
          </form>
        ) : (
          <>
            <SessionChoices
              choice={choice}
              choose={(id) => {
                choose(id)
                window.history.replaceState(null, '', setupHref('session', id))
              }}
              category={club?.category}
            />
            <Footer>
              <Link href={'/host/new?' + editorParams} prefetch={false} className={primary}>
                Edit session details <ArrowRight className="size-[18px]" aria-hidden />
              </Link>
            </Footer>
          </>
        )}
      </section>
    </div>
  )
}
