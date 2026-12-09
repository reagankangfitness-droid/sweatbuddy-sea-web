'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Lock } from 'lucide-react'

export default function AdminLoginPage() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setError(data.error || 'Invalid password.')
        return
      }
      router.push('/admin')
      router.refresh()
    } catch {
      setError('Unable to reach server.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F6F5] px-4 text-[#0A0A0A]">
      <div className="w-full max-w-sm rounded-2xl border border-black/10 bg-white p-7 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0A0A0A] text-white">
            <Lock className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold tracking-tight">SweatBuddies Admin</p>
            <p className="text-xs text-[#737373]">Directory management console</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-password" className="block text-xs font-semibold text-[#0A0A0A]">
              Admin password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter password"
              className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-[#F6F6F5] px-3 py-2 text-xs font-medium text-[#0A0A0A]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="h-11 w-full rounded-full bg-[#0A0A0A] text-sm font-semibold text-white transition-opacity hover:opacity-85 disabled:opacity-50"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <Link href="/" className="text-xs font-medium text-[#737373] hover:text-[#0A0A0A]">
            ← Back to Singapore directory
          </Link>
        </div>
      </div>
    </div>
  )
}
