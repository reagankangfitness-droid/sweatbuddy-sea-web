'use client'

import { useState } from 'react'
import { Check, Share2 } from 'lucide-react'
import { toast } from 'sonner'

interface CopyHostCalendarButtonProps {
  handle: string
}

export function CopyHostCalendarButton({ handle }: CopyHostCalendarButtonProps) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    const url =
      typeof window !== 'undefined' ? `${window.location.origin}/h/${handle}` : `/h/${handle}`
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      toast.success('Host calendar link copied!')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Could not copy automatically.')
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-black/15 bg-white px-3.5 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Share2 className="h-3.5 w-3.5" />}
      {copied ? 'Copied' : 'Share page'}
    </button>
  )
}
