'use client'

import * as Dialog from '@radix-ui/react-dialog'
import { Download, Share, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { renderShareCard, shareCopy, type ShareTotals } from './passport-share-card'

type Card = { src: string; file: File; shareable: boolean }

function SharePreview({ totals }: { totals: ShareTotals }) {
  const [card, setCard] = useState<Card | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [shareError, setShareError] = useState(false)
  const { role, month, minutes, sessions, people, clubs } = totals

  useEffect(() => {
    let cancelled = false
    let src: string | undefined
    async function generate() {
      const copy = shareCopy({ role, month, minutes, sessions, people, clubs })
      const image = await renderShareCard(copy)
      if (cancelled) return
      const file = new File([image], 'irl-passport-' + role + '-' + month + '.png', {
        type: 'image/png',
      })
      src = URL.createObjectURL(file)
      let shareable = false
      try {
        shareable =
          typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [file] })
      } catch {
        // Some browsers refuse file sharing. Saving the PNG still works.
      }
      setCard({ src, file, shareable })
    }
    void generate().catch(() => {
      if (!cancelled) setFailed(true)
    })
    return () => {
      cancelled = true
      if (src) URL.revokeObjectURL(src)
    }
  }, [role, month, minutes, sessions, people, clubs, attempt])

  async function share() {
    if (!card?.shareable) return
    setShareError(false)
    try {
      await navigator.share({ files: [card.file] })
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') setShareError(true)
    }
  }

  return (
    <>
      <div className="mt-3 flex aspect-[10/7] items-center justify-center overflow-hidden rounded-[18px] bg-[#EDECE5]">
        {card ? (
          // The preview shows exactly the local PNG the user can save or send.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={card.src} alt={shareCopy(totals).description} className="size-full" />
        ) : failed ? (
          <div className="px-4 text-center text-sm" role="alert">
            <p>We couldn’t create your card.</p>
            <button
              type="button"
              className="min-h-11 font-semibold underline underline-offset-4"
              onClick={() => {
                setFailed(false)
                setAttempt((n) => n + 1)
              }}
            >
              Try again
            </button>
          </div>
        ) : (
          <p role="status" className="text-sm text-[#54564E]">
            Preparing your card…
          </p>
        )}
      </div>
      <Dialog.Description className="mt-3 text-pretty text-sm leading-snug text-[#54564E]">
        Only your monthly totals and estimated time appear on this card. Your name, photos, stamps
        and locations stay private.
      </Dialog.Description>
      {card && (
        <div className="mt-5 flex flex-wrap gap-2 text-sm font-semibold tracking-tight">
          <a
            href={card.src}
            download={card.file.name}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#F4EB7A] px-3 text-[#10110F] hover:bg-[#EDE269]"
          >
            <Download className="size-[17px]" aria-hidden />
            Save image
          </a>
          {card.shareable && (
            <button
              type="button"
              onClick={share}
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-black/20 bg-white px-3 hover:border-black"
            >
              <Share className="size-[17px]" aria-hidden />
              Share image
            </button>
          )}
        </div>
      )}
      {shareError && (
        <p className="mt-3 text-sm" role="alert">
          Sharing didn’t work. Save the image to share it from your device.
        </p>
      )}
    </>
  )
}

export function PassportShare(totals: ShareTotals) {
  if (totals.sessions < 1) return null
  const { role, month, minutes, sessions, people, clubs } = totals
  return (
    <Dialog.Root>
      <Dialog.Trigger type="button" className="inline-flex min-h-11 shrink-0 items-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-black/15 px-3 py-2 text-[13px] font-medium leading-tight tracking-tight hover:bg-black/5">
          <Share aria-hidden className="size-4" /> Share
        </span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-[4px]" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-[71] mx-auto max-h-[96dvh] max-w-[480px] overflow-y-auto overscroll-contain rounded-t-[26px] bg-[#FAF9F6] px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-4 text-left text-[#10110F] shadow-2xl sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-[28px] sm:p-7">
          <div className="flex items-center justify-between gap-2">
            <Dialog.Title className="text-[25px] font-semibold leading-tight tracking-[-0.048em] sm:text-[30px]">
              Share preview
            </Dialog.Title>
            <Dialog.Close
              type="button"
              aria-label="Close"
              className="-mr-2 inline-grid size-11 place-items-center rounded-full hover:bg-black/5"
            >
              <X className="size-[22px]" aria-hidden />
            </Dialog.Close>
          </div>
          <SharePreview
            key={[role, month, minutes, sessions, people, clubs].join('/')}
            totals={totals}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
