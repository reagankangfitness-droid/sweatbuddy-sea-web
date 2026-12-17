'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ExternalLink,
  LogOut,
  Mail,
  Settings,
  Ticket,
  User,
  X,
} from 'lucide-react'
import { toast } from 'sonner'

export interface HeaderAccountSummary {
  id: string
  email: string
  name: string | null
  clubName: string | null
  handle: string | null
}

function getInitials(account: HeaderAccountSummary): string {
  const label = (account.name || account.clubName || account.email).trim()
  const parts = label.split(/[\s@._-]+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return label.slice(0, 2).toUpperCase() || 'SB'
}

interface HeaderAccountMenuProps {
  variant?: 'light' | 'dark' | 'floating'
}

export function HeaderAccountMenu({ variant = 'light' }: HeaderAccountMenuProps) {
  const isDark = variant === 'dark'
  const isFloating = variant === 'floating'
  const pathname = usePathname()
  const router = useRouter()
  const [account, setAccount] = useState<HeaderAccountSummary | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [sentEmail, setSentEmail] = useState<string | null>(null)
  const [devLoginUrl, setDevLoginUrl] = useState<string | null>(null)
  const [signingOut, setSigningOut] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let active = true
    fetch('/api/account/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { authenticated?: boolean; account?: HeaderAccountSummary | null } | null) => {
        if (!active) return
        setAccount(data?.authenticated ? (data.account ?? null) : null)
        setLoaded(true)
      })
      .catch(() => {
        if (!active) return
        setLoaded(true)
      })
    return () => {
      active = false
    }
  }, [pathname])

  useEffect(() => {
    if (!menuOpen) return
    function handleOutsideClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [menuOpen])

  async function handleSignInSubmit(e: React.FormEvent) {
    e.preventDefault()
    setAuthError(null)
    if (!email.trim()) {
      setAuthError('Enter your email to get a 1-tap sign-in link.')
      return
    }
    setSending(true)
    try {
      const response = await fetch('/api/host/auth/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          next: '/me',
        }),
      })
      const data = (await response.json()) as {
        ok?: boolean
        error?: string
        devLoginUrl?: string
      }
      if (!response.ok) {
        setAuthError(data.error || 'Unable to send sign-in link right now.')
        return
      }
      setSentEmail(email.trim().toLowerCase())
      if (data.devLoginUrl) {
        setDevLoginUrl(data.devLoginUrl)
      }
    } catch {
      setAuthError('Network error while sending link. Please try again.')
    } finally {
      setSending(false)
    }
  }

  async function handleSignOut() {
    if (signingOut) return
    setSigningOut(true)
    try {
      await fetch('/api/host/auth/logout', { method: 'POST' })
      setAccount(null)
      setMenuOpen(false)
      toast.success('Signed out')
      router.refresh()
    } catch {
      toast.error('Could not sign out right now.')
    } finally {
      setSigningOut(false)
    }
  }

  if (!loaded) {
    return (
      <div
        aria-hidden="true"
        className={`shrink-0 rounded-full border ${
          isFloating
            ? 'h-10 w-10 border-white/15 bg-[#0A0A0A]/90 shadow-lg'
            : isDark
              ? 'h-9 w-9 border-white/20 bg-white/10 sm:w-16'
              : 'h-9 w-9 border-[#0A0A0A]/10 bg-[#EFECE5] sm:w-16'
        }`}
      />
    )
  }

  if (!account) {
    return (
      <>
        <button
          type="button"
          aria-label="Sign in"
          onClick={() => {
            setAuthModalOpen(true)
            setAuthError(null)
          }}
          className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border text-xs font-medium transition-colors ${
            isFloating
              ? 'h-10 w-10 border-white/15 bg-[#0A0A0A]/95 text-white shadow-lg backdrop-blur-md hover:border-[#F4EB7A] hover:text-[#F4EB7A]'
              : isDark
                ? 'h-9 border-white/25 bg-white/10 px-2.5 text-white backdrop-blur-xs hover:border-[#F4EB7A] hover:text-[#F4EB7A] sm:px-3.5'
                : 'h-9 border-[#0A0A0A]/15 bg-white px-2.5 text-[#0A0A0A] hover:border-[#0A0A0A] sm:px-3.5'
          }`}
        >
          <User className={isFloating ? 'h-4 w-4' : 'h-3.5 w-3.5 sm:hidden'} />
          {!isFloating && (
            <span className="hidden whitespace-nowrap lowercase min-[400px]:inline">sign in</span>
          )}
        </button>

        {authModalOpen &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
              onClick={(e) => {
                if (e.target === e.currentTarget) setAuthModalOpen(false)
              }}
            >
              <div className="relative w-full max-w-md rounded-3xl border border-black/10 bg-white p-6 shadow-2xl sm:p-7">
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                aria-label="Close sign in"
                className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#737373] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]"
              >
                <X className="h-4 w-4" />
              </button>

              {sentEmail ? (
                <div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0A0A0A] text-white">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <h2 className="mt-4 text-xl font-semibold tracking-tight text-[#0A0A0A]">
                    Check your inbox
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#525252]">
                    We sent a 1-tap sign-in link to{' '}
                    <span className="font-semibold text-[#0A0A0A]">{sentEmail}</span>. Open it to
                    access your QR tickets, hosted events, and profile.
                  </p>
                  {devLoginUrl && (
                    <div className="mt-4 rounded-xl border border-black/15 bg-[#F6F6F5] p-3.5">
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#525252]">
                        Local dev shortcut
                      </p>
                      <a
                        href={devLoginUrl}
                        className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 text-xs font-semibold text-white"
                      >
                        Sign in now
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
                    className="mt-4 text-xs font-semibold text-[#525252] underline underline-offset-4 hover:text-[#0A0A0A]"
                  >
                    Use another email
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSignInSubmit} noValidate>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                    One SweatBuddies account
                  </p>
                  <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-[#0A0A0A]">
                    Your passes &amp; host dashboard
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#525252]">
                    No password needed. One email link unlocks all QR tickets booked under your
                    email plus your hosted sessions and public calendar link.
                  </p>

                  {authError && (
                    <div className="mt-4 rounded-xl border border-black/20 bg-[#F6F6F5] px-3.5 py-2.5 text-xs font-medium text-[#0A0A0A]">
                      {authError}
                    </div>
                  )}

                  <div className="mt-4">
                    <label
                      htmlFor="header-signin-email"
                      className="block text-xs font-semibold text-[#0A0A0A]"
                    >
                      Email address
                    </label>
                    <input
                      id="header-signin-email"
                      type="email"
                      required
                      autoFocus
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-xl border border-black/15 px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={sending}
                    className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#262626] disabled:opacity-60"
                  >
                    <Mail className="h-4 w-4" />
                    {sending ? 'Sending sign-in link…' : 'Email me a 1-tap link'}
                  </button>

                  <div className="mt-4 flex items-center justify-between border-t border-black/10 pt-3 text-xs text-[#737373]">
                    <span>Just browsing?</span>
                    <Link
                      href="/me"
                      onClick={() => setAuthModalOpen(false)}
                      className="font-semibold text-[#0A0A0A] underline underline-offset-4"
                    >
                      Open my passes
                    </Link>
                  </div>
                </form>
              )}
              </div>
            </div>,
            document.body,
          )}
      </>
    )
  }

  const displayName = account.name || account.clubName || account.email.split('@')[0]

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-expanded={menuOpen}
        aria-label="Open account menu"
        className={`inline-flex items-center gap-2 rounded-full border p-1 text-xs font-semibold transition-colors ${
          isFloating
            ? 'h-10 border-white/15 bg-[#0A0A0A]/95 text-white shadow-lg backdrop-blur-md hover:border-[#F4EB7A]'
            : isDark
              ? 'h-9 border-white/25 bg-[#0A0A0A]/60 text-white backdrop-blur-xs hover:border-[#F4EB7A] sm:pl-1 sm:pr-3'
              : pathname.startsWith('/me') || pathname === '/host'
                ? 'h-9 border-[#0A0A0A] bg-[#EFECE5] text-[#0A0A0A] sm:pl-1 sm:pr-3'
                : 'h-9 border-[#0A0A0A]/15 bg-white text-[#0A0A0A] hover:border-[#0A0A0A] sm:pl-1 sm:pr-3'
        }`}
      >
        <span
          className={`flex items-center justify-center rounded-full text-[11px] font-bold ${
            isFloating
              ? 'h-8 w-8 bg-[#F4EB7A] text-[#000000]'
              : isDark
                ? 'h-7 w-7 bg-[#F4EB7A] text-[#0A0A0A]'
                : 'h-7 w-7 bg-[#0A0A0A] text-[#F4EB7A]'
          }`}
        >
          {getInitials(account)}
        </span>
        {!isFloating && (
          <span className="hidden max-w-[96px] truncate sm:inline">{displayName}</span>
        )}
      </button>

      {menuOpen && (
        <div className="absolute right-0 top-12 z-50 w-64 overflow-hidden rounded-2xl border border-black/10 bg-white shadow-[0_16px_44px_rgba(10,10,10,0.14)]">
          <div className="border-b border-black/10 bg-[#F6F6F5]/70 px-4 py-3">
            <p className="truncate text-sm font-semibold text-[#0A0A0A]">
              {account.clubName || account.name || 'SweatBuddies Account'}
            </p>
            <p className="truncate font-mono text-[11px] text-[#737373]">{account.email}</p>
          </div>

          <div className="p-1.5">
            <Link
              href="/me"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#0A0A0A] transition-colors hover:bg-[#F6F6F5]"
            >
              <Ticket className="h-4 w-4 text-[#525252]" />
              My passes
            </Link>
            <Link
              href="/me/passport"
              prefetch={false}
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#0A0A0A] transition-colors hover:bg-[#F6F6F5]"
            >
              <BookOpen className="h-4 w-4 text-[#525252]" aria-hidden />
              IRL Passport
            </Link>
            <Link
              href="/host"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#0A0A0A] transition-colors hover:bg-[#F6F6F5]"
            >
              <Calendar className="h-4 w-4 text-[#525252]" />
              Host Dashboard
            </Link>
            {account.handle && (
              <Link
                href={`/h/${account.handle}`}
                onClick={() => setMenuOpen(false)}
                className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium text-[#0A0A0A] transition-colors hover:bg-[#F6F6F5]"
              >
                <span className="flex items-center gap-2.5 truncate">
                  <ExternalLink className="h-4 w-4 shrink-0 text-[#525252]" />
                  <span className="truncate">Public page (/h/{account.handle})</span>
                </span>
              </Link>
            )}
            <Link
              href="/me?tab=profile"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#0A0A0A] transition-colors hover:bg-[#F6F6F5]"
            >
              <Settings className="h-4 w-4 text-[#525252]" />
              Edit Profile
            </Link>
          </div>

          <div className="border-t border-black/10 p-1.5">
            <button
              type="button"
              disabled={signingOut}
              onClick={handleSignOut}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#525252] transition-colors hover:bg-[#F6F6F5] hover:text-[#0A0A0A] disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" />
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
