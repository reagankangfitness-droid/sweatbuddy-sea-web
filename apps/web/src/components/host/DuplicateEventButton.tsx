'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CopyPlus } from 'lucide-react'
import { toast } from 'sonner'

interface DuplicateEventButtonProps {
  eventId: string
  label?: string
  compact?: boolean
}

export function DuplicateEventButton({
  eventId,
  label = 'Clone +7d',
  compact = false,
}: DuplicateEventButtonProps) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function handleDuplicate() {
    if (busy) return
    setBusy(true)
    try {
      const response = await fetch(`/api/host/events/${eventId}/duplicate`, {
        method: 'POST',
      })
      const data = (await response.json()) as {
        ok?: boolean
        error?: string
        rosterUrl?: string
      }
      if (!response.ok || !data.rosterUrl) {
        throw new Error(data.error || 'Could not clone session for next week.')
      }
      toast.success('Cloned session for next week!')
      router.push(`${data.rosterUrl}?created=1`)
      router.refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not clone session.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={handleDuplicate}
      className={`inline-flex items-center gap-1.5 rounded-full border border-black/15 bg-white font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] disabled:opacity-60 ${
        compact ? 'h-9 px-3 text-xs' : 'h-10 px-4 text-xs'
      }`}
    >
      <CopyPlus className="h-3.5 w-3.5" />
      {busy ? 'Cloning…' : label}
    </button>
  )
}
