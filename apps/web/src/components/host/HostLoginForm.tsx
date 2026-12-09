'use client'

import { useState } from 'react'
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
      <div className="zine-box-lg p-6 sm:p-8">
        <div className="flex h-11 w-11 items-center justify-center rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-[#CCFF00] text-[#0A0A0A] shadow-[2px_2px_0_#0A0A0A]">
          <CheckCircle2 className="h-5 w-5" />
        </div>
        <h2 className="mt-4 font-mono text-lg font-bold uppercase tracking-tight text-[#0A0A0A]">
          Check your inbox
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#404040]">
          We sent a 1-tap sign-in link to{' '}
          <span className="font-mono font-bold text-[#0A0A0A]">{sentEmail}</span>. It expires in 20
          minutes.
        </p>

        {devLoginUrl && (
          <div className="mt-5 rounded-[2px] border border-[#0A0A0A] bg-[#EBEAE4] p-4">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#404040]">
              {'// LOCAL DEV SHORTCUT'}
            </p>
            <a
              href={devLoginUrl}
              className="zine-btn mt-2 inline-flex h-10 items-center gap-2 bg-[#CCFF00] px-4 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A]"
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
          className="mt-6 font-mono text-xs font-bold uppercase text-[#0038FF] underline underline-offset-4 hover:text-[#0A0A0A]"
        >
          Use a different email
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="zine-box-lg overflow-hidden" noValidate>
      <div className="flex items-center gap-2 border-b-[1.5px] border-[#0A0A0A] bg-[#0A0A0A] px-6 py-3.5 text-white">
        <Mail className="h-4 w-4 text-[#CCFF00]" />
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#CCFF00]">
          {'// PASSWORDLESS HOST ACCESS'}
        </p>
      </div>

      <div className="p-6 sm:p-8">
        <h2 className="text-xl font-bold uppercase tracking-[-0.02em] text-[#0A0A0A]">
          Sign in with a magic link
        </h2>
        <p className="mt-1.5 text-sm text-[#404040]">
          No passwords. Publish a standalone RSVP, waiver &amp; PayNow link in 60 seconds.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-[#EBEAE4] px-4 py-3 font-mono text-xs font-bold text-[#0A0A0A]"
          >
            [!] {error}
          </div>
        )}

        <div className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="host-email"
              className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
            >
              Email address *
            </label>
            <input
              id="host-email"
              type="email"
              required
              autoComplete="email"
              placeholder="host@yourclub.sg"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="host-name"
                className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
              >
                Your name <span className="font-normal text-[#737373]">(opt)</span>
              </label>
              <input
                id="host-name"
                type="text"
                autoComplete="name"
                placeholder="Alex Tan"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
              />
            </div>

            <div>
              <label
                htmlFor="host-club"
                className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
              >
                Club / crew <span className="font-normal text-[#737373]">(opt)</span>
              </label>
              <input
                id="host-club"
                type="text"
                placeholder="East Coast Track Crew"
                value={clubName}
                onChange={(e) => setClubName(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="zine-btn mt-6 inline-flex h-12 w-full items-center justify-center gap-2 bg-[#CCFF00] px-6 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-[#CCFF00] disabled:opacity-50"
        >
          {submitting ? 'Sending magic link...' : 'Send sign-in link'}
          {!submitting && <ArrowRight className="h-4 w-4" />}
        </button>
      </div>
    </form>
  )
}
