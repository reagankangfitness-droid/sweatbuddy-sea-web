'use client'

import { useState } from 'react'
import { ArrowRight, CheckCircle2, ChevronDown } from 'lucide-react'

interface HostLoginFormProps {
  next?: string
  expiredError?: boolean
  variant?: 'account' | 'host'
}

export function HostLoginForm({
  next = '/host/new',
  expiredError = false,
  variant = 'host',
}: HostLoginFormProps) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [clubName, setClubName] = useState('')
  const [showOptionalDetails, setShowOptionalDetails] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(
    expiredError ? 'That sign-in link expired. Enter your email for a fresh one.' : null,
  )
  const [sentEmail, setSentEmail] = useState<string | null>(null)
  const [devLoginUrl, setDevLoginUrl] = useState<string | null>(null)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    if (!email.trim()) {
      setError('Enter your email address to continue.')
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
      <div className="rounded-xl border border-[#E8E5DF] bg-white p-6 shadow-[0_1px_2px_rgba(10,10,10,0.03)] sm:p-7">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0A0A0A] text-white">
          <CheckCircle2 className="h-4 w-4" />
        </div>
        <h2 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-[#0A0A0A]">
          Check your inbox
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
          We sent a 1-tap sign-in link to{' '}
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
