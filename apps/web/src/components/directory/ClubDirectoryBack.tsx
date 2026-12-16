'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { GuestHeader } from '@/components/events/GuestHeader'
import { clubDirectoryPath, clubSessionPath } from '@/lib/club-navigation'

// Club pages are cached for everyone. Restore the visitor's results only in their browser.
function useClubOrigin() {
  const [back, setBack] = useState('')
  useEffect(() => {
    const restore = () => {
      setBack(clubDirectoryPath(new URLSearchParams(window.location.search).get('back')))
    }
    restore()
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])
  return back
}

export function useClubSessionHref(clubSlug: string) {
  const directory = useClubOrigin()
  return (eventSlug: string) => clubSessionPath(eventSlug, clubSlug, directory)
}

function useClubBackLink() {
  const back = useClubOrigin()
  return {
    backHref: back || '/map?view=clubs',
    backLabel: back.startsWith('/saved') ? 'Saved' : back ? 'Explore' : 'All clubs',
  }
}

export function ClubHeader({ name, slug }: { name: string; slug: string }) {
  const link = useClubBackLink()
  return <GuestHeader {...link} shareClub={{ title: name, slug }} />
}

export function ClubDirectoryBack() {
  const { backHref, backLabel } = useClubBackLink()
  return (
    <Link
      href={backHref}
      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-medium text-[#525252] transition-colors hover:text-[#0A0A0A]"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {backLabel}
    </Link>
  )
}
