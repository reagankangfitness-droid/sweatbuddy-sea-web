'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'

export function HostSignOutButton({ returnTo = '/host' }: { returnTo?: '/host' | '/me' }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleSignOut() {
    setLoading(true)
    try {
      await fetch('/api/host/auth/logout', { method: 'POST' })
      router.replace(returnTo)
      router.refresh()
    } finally {
      setLoading(false)
    }
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={loading}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2DFD9] bg-white px-3 text-xs font-medium text-[#57534E] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A] disabled:opacity-50"
    >
      <LogOut className="h-3.5 w-3.5" />
      {loading ? 'Signing out...' : 'Sign out'}
    </button>
  )
}
