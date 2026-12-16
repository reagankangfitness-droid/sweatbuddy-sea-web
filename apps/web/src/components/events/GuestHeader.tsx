'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, Share2 } from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'

interface GuestHeaderProps {
  backHref: string
  backLabel: string
  passesHref?: string
  shareClub?: { title: string; slug: string }
  shareSession?: { title: string; slug: string }
  shareProfile?: { title: string; handle: string }
}

export function GuestHeader({
  backHref,
  backLabel,
  shareClub,
  shareSession,
  shareProfile,
  passesHref = '/me',
}: GuestHeaderProps) {
  const target = shareProfile ?? shareClub ?? shareSession
  const kind = shareProfile ? 'Profile' : shareClub ? 'Club' : 'Session'
  const shareButton = useRef<HTMLButtonElement>(null)
  const [copied, setCopied] = useState(false)
  const [manualLink, setManualLink] = useState('')

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2200)
    return () => window.clearTimeout(timer)
  }, [copied])

  async function share() {
    if (!target) return
    // Build a public URL from scratch, excluding ticket codes and checkout parameters.
    const path =
      'handle' in target
        ? '/h/' + encodeURIComponent(target.handle)
        : (shareClub ? '/communities/' : '/e/') + encodeURIComponent(target.slug)
    const url = new URL(path, window.location.origin).href
    if (navigator.share) {
      try {
        await navigator.share({ title: target.title, url })
        return
      } catch (error) {
        if (error && typeof error === 'object' && 'name' in error && error.name === 'AbortError')
          return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      setManualLink(url)
    }
  }

  return (
    <header className="bg-[#0A0A0A] pt-[env(safe-area-inset-top)] text-white">
      <nav
        aria-label={kind + ' navigation'}
        className="mx-auto grid min-h-14 w-full max-w-[1440px] grid-cols-[1fr_auto_1fr] items-center px-[5%] text-[13px] font-medium sm:min-h-[68px] sm:px-[4.4%] sm:text-sm"
      >
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center gap-1.5 justify-self-start hover:underline"
        >
          <ArrowLeft className="size-[17px]" aria-hidden /> {backLabel}
        </Link>
        <Link
          href="/"
          aria-label="SweatBuddies home"
          className="inline-flex min-h-11 items-center text-[21px] font-semibold leading-none tracking-[-0.06em] sm:text-[27px]"
        >
          sweat<span className="font-normal italic text-[#F4EB7A]">buddies</span>
        </Link>
        {target ? (
          <button
            type="button"
            ref={shareButton}
            onClick={share}
            aria-live="polite"
            className="inline-flex min-h-11 items-center gap-1.5 justify-self-end hover:underline"
          >
            {copied ? (
              <>
                <Check className="size-4" aria-hidden />
                Copied
              </>
            ) : (
              <>
                <Share2 className="size-4" aria-hidden />
                Share
              </>
            )}
          </button>
        ) : (
          <Link
            href={passesHref}
            className="inline-flex min-h-11 items-center justify-self-end hover:underline"
          >
            My passes
          </Link>
        )}
      </nav>
      <Dialog.Root
        open={Boolean(manualLink)}
        onOpenChange={(open) => {
          if (!open) setManualLink('')
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55" />
          <Dialog.Content
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              shareButton.current?.focus()
            }}
            className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-white p-6 text-black"
          >
            <Dialog.Title className="text-xl font-semibold tracking-tight">
              {'Share this ' + kind.toLowerCase()}
            </Dialog.Title>
            <Dialog.Description className="mb-4 mt-1 text-sm text-[#565751]">
              Copy the link and send it to a friend.
            </Dialog.Description>
            <input
              aria-label={kind + ' link'}
              readOnly
              value={manualLink}
              onFocus={(e) => e.target.select()}
              className="h-12 w-full rounded-xl border border-black/20 px-3 text-base"
            />
            <Dialog.Close className="mt-5 h-11 w-full rounded-full bg-[#F4EB7A] text-sm font-semibold">
              Done
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </header>
  )
}
