'use client'

import Link from 'next/link'
import { toast } from 'sonner'
import { useSavedCommunities } from '@/lib/saved-communities'

export function undoRemoval(message: string, undo: () => void) {
  toast(message, {
    duration: 8500,
    action: { label: 'Undo', onClick: undo },
    actionButtonStyle: {
      background: '#F4EB7A',
      color: '#11120F',
      borderRadius: 24,
      minHeight: 40,
      padding: '0 16px',
    },
  })
}

export function useClubBookmarks() {
  const { savedCount, isSaved, removeSaved, toggleSaved, storageAvailable } = useSavedCommunities()
  function toggleClub(slug: string, name: string) {
    if (isSaved(slug)) {
      undoRemoval(`Removed ${name}`, removeSaved(slug))
      return
    }
    if (!toggleSaved(slug)) return
    const id = toast(storageAvailable ? `Saved ${name}` : 'Saved until you reload this tab', {
      duration: 5500,
      action: (
        <Link
          href="/saved"
          prefetch={false}
          onClick={() => toast.dismiss(id)}
          className="ml-auto inline-flex min-h-10 shrink-0 items-center rounded-full bg-[#F4EB7A] px-3.5 text-[13px] font-semibold text-[#10110F]"
        >
          View saved
        </Link>
      ),
    })
  }
  return { savedCount, isSaved, toggleClub }
}
