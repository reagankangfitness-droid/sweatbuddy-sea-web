'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, CheckCircle2, Mail } from 'lucide-react'

interface HostLoginFormProps {
  next?: string
  expiredError?: boolean
}

export function HostLoginForm({ next = '/host/new', expiredError = false }: HostLoginFormProps) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [clubName, setClubName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(
    expiredError ? 'Your previous sign-in link expired. Enter your email to get a fresh one.' : null,
  )
  const [sentEmail, setSentEmail] = useState<string | null>(null)
  const [devLoginUrl, setDevLoginUrl] = useState<string | null>(null)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    if (!email.trim()) {
      setError('Enter your email address to receive a sign-in link.')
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
      <div className="rounded-2xl border border-black/10 bg-white p-6 sm:p-8">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0A0A0A] text-white">
          <CheckCircle2 className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-xl font-semibold tracking-[-0.02em] text-[#0A0A0A]">
          Check your inbox
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#525252]">
          We sent a 1-tap sign-in link to{' '}
          <span className="font-semibold text-[#0A0A0A]">{sentEmail}</span>. It expires in 20
          minutes.
        </p>

        {devLoginUrl && (
          <div className="mt-5 rounded-xl border border-black/15 bg-[#F6F6F5] p-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#525252]">
              Local dev shortcut
            </p>
            <a
              href={devLoginUrl}
              className="mt-2 inline-flex h-10 items-center gap-2 rounded-full bg-[#0A0A0A] px-4 text-sm font-medium text-white transition-colors hover:bg-[#262626]"
            >
              Open sign-in link now
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setSentEmail(null)
            setDevLoginUrl(null)
          }}
          className="mt-6 text-sm font-medium text-[#525252] underline underline-offset-4 hover:text-[#0A0A0A]"
        >
          Use a different email
        </button>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-black/10 bg-white p-6 sm:p-8"
      noValidate
    >
      <div className="flex items-center gap-2">
        <Mail className="h-4 w-4 text-[#0A0A0A]" />
        <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#737373]">
          Passwordless host access
        </p>
      </div>

      <h2 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-[#0A0A0A]">
        Sign in with a magic link
      </h2>
      <p className="mt-1.5 text-sm text-[#525252]">
        No passwords. Create a standalone RSVP &amp; waiver link in 60 seconds.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-black/20 bg-[#F6F6F5] px-4 py-3 text-sm text-[#0A0A0A]"
        >
          {error}
        </div>
      )}

      <div className="mt-6 space-y-4">
        <div>
          <label htmlFor="host-email" className="block text-xs font-semibold text-[#0A0A0A]">
            Email address <span className="text-[#737373]">*</span>
          </label>
          <input
            id="host-email"
            type="email"
            required
            autoComplete="email"
            placeholder="host@yourclub.sg"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="host-name" className="block text-xs font-semibold text-[#0A0A0A]">
              Your name <span className="font-normal text-[#737373]">(optional)</span>
            </label>
            <input
              id="host-name"
              type="text"
              autoComplete="name"
              placeholder="Alex Tan"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="host-club" className="block text-xs font-semibold text-[#0A0A0A]">
              Club / collective <span className="font-normal text-[#737373]">(optional)</span>
            </label>
            <input
              id="host-club"
              type="text"
              placeholder="East Coast Track Crew"
              value={clubName}
              onChange={(e) => setClubName(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#262626] disabled:opacity-50"
      >
        {submitting ? 'Sending magic link...' : 'Send sign-in link'}
        {!submitting && <ArrowRight className="h-4 w-4" />}
      </button>

      <p className="mt-4 text-center text-xs text-[#737373]">
        Looking to list a recurring club in the directory instead?{' '}
        <Link href="/submit" className="font-medium text-[#0A0A0A] underline underline-offset-4">
          Submit a club
        </Link>
      </p>
    </form>
  )
}
