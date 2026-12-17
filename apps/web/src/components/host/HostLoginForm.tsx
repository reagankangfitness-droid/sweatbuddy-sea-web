'use client'

import { useState } from 'react'
import { ArrowRight, CheckCircle2, ChevronDown } from 'lucide-react'

interface HostLoginFormProps {
  next?: string
  expiredError?: boolean
  variant?: 'account' | 'host' | 'passes' | 'organiser'
  initialEmail?: string
}

export function HostLoginForm({
  next = '/host/new',
  expiredError = false,
  variant = 'host',
  initialEmail = '',
}: HostLoginFormProps) {
  const [email, setEmail] = useState(initialEmail)
  const [name, setName] = useState('')
  const [clubName, setClubName] = useState('')
  const [showOptionalDetails, setShowOptionalDetails] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(
    expiredError ? 'That sign-in link expired. Enter your email for a fresh one.' : null,
  )
  const [sentEmail, setSentEmail] = useState<string | null>(null)
  const [devLoginUrl, setDevLoginUrl] = useState<string | null>(null)
  const [path, query] = next.split('?')
  const passport = variant === 'passes' && path === '/me/passport'
  const hostedPassport = passport && new URLSearchParams(query).get('view') === 'hosted'

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    if (submitting) return
    if (!email.trim()) {
      setError('Enter your email address to continue.')
      return
    }

    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter a valid email address.')
      return
    }
    setSubmitting(true)
    try {
      const response = await fetch('/api/host/auth/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          name: name.trim() || undefined,
          clubName: clubName.trim() || undefined,
          next,
        }),
      })
      const data = (await response.json()) as {
        ok?: boolean
        error?: string
        devLoginUrl?: string
      }

      if (!response.ok) {
        setError(data.error || 'Could not send sign-in link. Please try again.')
        return
      }

      setSentEmail(email.trim().toLowerCase())
      if (data.devLoginUrl) {
        setDevLoginUrl(data.devLoginUrl)
      }
    } catch {
      setError('Network error while sending link. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (sentEmail) {
    return (
      <div
        role="status"
        className={
          variant === 'passes'
            ? 'mt-6 rounded-[20px] border border-black/10 bg-white p-5 [overflow-wrap:anywhere]'
            : 'rounded-xl border border-[#E8E5DF] bg-white p-6 shadow-[0_1px_2px_rgba(10,10,10,0.03)] sm:p-7'
        }
      >
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0A0A0A] text-white">
          <CheckCircle2 className="h-4 w-4" />
        </div>
        <h2 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-[#0A0A0A]">
          Check your inbox
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
          {passport
            ? 'We sent your IRL Passport sign-in link to'
            : 'We sent a 1-tap sign-in link to'}{' '}
          <span className="font-medium text-[#0A0A0A]">{sentEmail}</span>. Valid for 20 minutes.
        </p>

        {devLoginUrl && (
          <div className="mt-4 rounded-lg border border-[#E8E5DF] bg-[#FAF9F6] p-3.5">
            <a
              href={devLoginUrl}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#262626]"
            >
              Open dev sign-in link
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setSentEmail(null)
            setDevLoginUrl(null)
          }}
          className="mt-5 text-xs font-medium text-[#57534E] underline underline-offset-4 hover:text-[#0A0A0A]"
        >
          Use a different email
        </button>
      </div>
    )
  }

  if (variant === 'passes' || variant === 'organiser') {
    return (
      <form onSubmit={handleSubmit} noValidate className="mt-6">
        <label htmlFor="pass-email" className="text-sm font-semibold">
          {variant === 'organiser' || hostedPassport ? 'Organiser email' : 'Booking email'}
        </label>
        <input
          id="pass-email"
          type="email"
          autoComplete="email"
          required
          maxLength={160}
          placeholder="you@example.com"
          value={email}
          aria-invalid={!!error}
          aria-describedby={error ? 'pass-email-error' : undefined}
          onChange={(event) => {
            setEmail(event.target.value)
            setError(null)
          }}
          className="mt-2 h-[52px] w-full rounded-[15px] border border-black/20 bg-white px-4 text-base text-black placeholder:text-[#74756C] focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
        />
        {error && (
          <p role="alert" id="pass-email-error" className="mt-2 text-sm text-[#A03921]">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="mt-4 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#F4EB7A] px-4 font-semibold tracking-tight text-black hover:bg-[#EBE063] disabled:opacity-60"
        >
          {submitting ? 'Sending link…' : 'Send sign-in link'}
          {!submitting && <ArrowRight aria-hidden className="size-[18px]" />}
        </button>
        <p className="mt-3 text-sm text-[#5D5F58]">
          {passport
            ? 'We’ll email you a link to open your private IRL Passport.'
            : "We'll email you a 1-tap sign-in link. No password needed."}
        </p>
      </form>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-[#E8E5DF] bg-white p-6 shadow-[0_1px_2px_rgba(10,10,10,0.03)] sm:p-7"
      noValidate
    >
      <h2 className="text-base font-semibold tracking-[-0.015em] text-[#0A0A0A]">
        {variant === 'account' ? 'Continue with email' : 'Sign in to host workspace'}
      </h2>
      <p className="mt-1 text-xs text-[#6B665E]">
        We&apos;ll email you a 1-tap sign-in link. No password needed.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs font-medium text-red-900"
        >
          {error}
        </div>
      )}

      <div className="mt-5 space-y-3.5">
        <div>
          <label htmlFor="host-email" className="block text-xs font-medium text-[#292524]">
            Email
          </label>
          <input
            id="host-email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1.5 h-10 w-full rounded-lg border border-[#E2DFD9] bg-white px-3 text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowOptionalDetails((prev) => !prev)}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#6B665E] transition-colors hover:text-[#0A0A0A]"
        >
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${showOptionalDetails ? 'rotate-180' : ''}`}
          />
          First time hosting? Add name &amp; club (optional)
        </button>

        {showOptionalDetails && (
          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            <div>
              <label htmlFor="host-name" className="block text-xs font-medium text-[#292524]">
                Name
              </label>
              <input
                id="host-name"
                type="text"
                autoComplete="name"
                placeholder="Alex Tan"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E2DFD9] bg-white px-3 text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="host-club" className="block text-xs font-medium text-[#292524]">
                Club / crew
              </label>
              <input
                id="host-club"
                type="text"
                placeholder="Sunrise Track Crew"
                value={clubName}
                onChange={(e) => setClubName(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E2DFD9] bg-white px-3 text-sm text-[#0A0A0A] placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="mt-5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0A0A0A] px-4 text-sm font-medium text-white transition-colors hover:bg-[#262626] disabled:opacity-50"
      >
        {submitting ? 'Sending link…' : 'Send sign-in link'}
        {!submitting && <ArrowRight className="h-4 w-4" />}
      </button>
    </form>
  )
}
