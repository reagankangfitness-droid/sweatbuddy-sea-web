'use client'

import { useRef, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

export function PhotoViewer({
  title,
  photo,
  current,
  count,
  skip,
  fail,
  children,
}: {
  title: string
  photo: { src: string; title: string; date?: string }
  current: number
  count: number
  skip: (delta: number) => void
  fail: (src: string) => void
  children: ReactNode
}) {
  const start = useRef<{ x: number; y: number } | null>(null)
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[60] bg-[#10110F]" />
      <Dialog.Content
        className="fixed inset-0 z-[61] mx-auto flex h-dvh w-full max-w-[1220px] flex-col items-center overflow-y-auto bg-[#10110F] px-[5%] pb-[max(20px,env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] text-white outline-none"
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault()
            skip(e.key === 'ArrowRight' ? 1 : -1)
          }
        }}
      >
        <div className="flex min-h-[68px] w-full items-center justify-between gap-4">
          <Dialog.Title className="text-lg font-semibold tracking-tight">{title}</Dialog.Title>
          <Dialog.Close
            aria-label="Close photos"
            className="-mr-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-white/10"
          >
            <X className="size-6" aria-hidden />
          </Dialog.Close>
        </div>
        <Dialog.Description className="sr-only">
          {count > 1 ? 'Swipe or use the arrow keys to browse photos.' : photo.title}
        </Dialog.Description>
        <div
          className="relative flex min-h-[140px] w-full flex-1 items-center justify-center overflow-hidden rounded-2xl"
          onTouchStart={(e) => {
            const touch = e.touches[0]
            start.current = e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null
          }}
          onTouchEnd={(e) => {
            const touch = e.changedTouches[0]
            if (!start.current || !touch) return
            const dx = touch.clientX - start.current.x
            const dy = touch.clientY - start.current.y
            start.current = null
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) skip(dx < 0 ? 1 : -1)
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={photo.src}
            src={photo.src}
            alt={`Cover for ${photo.title}`}
            onError={() => fail(photo.src)}
            className="absolute inset-0 size-full object-contain"
          />
        </div>
        <div className="flex w-full items-center justify-between gap-3 pt-5">
          <div className="min-w-0" aria-live="polite" aria-atomic="true">
            <p className="text-sm text-white/70">
              {current + 1} / {count}
              {photo.date ? ' · ' + photo.date : ''}
            </p>
            {children}
          </div>
          {count > 1 && (
            <div className="flex shrink-0 gap-2">
              {([-1, 1] as const).map((delta) => (
                <button
                  key={delta}
                  type="button"
                  aria-label={delta < 0 ? 'Previous photo' : 'Next photo'}
                  onClick={() => skip(delta)}
                  className="flex size-11 items-center justify-center rounded-full border border-white/40 hover:bg-white/15"
                >
                  {delta < 0 ? <ChevronLeft aria-hidden /> : <ChevronRight aria-hidden />}
                </button>
              ))}
            </div>
          )}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  )
}
