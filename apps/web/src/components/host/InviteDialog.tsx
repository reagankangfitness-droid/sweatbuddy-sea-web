'use client'

import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, Download, Share2, X } from 'lucide-react'
import { toast } from 'sonner'

export function InviteDialog({
  title,
  description,
  close,
  children,
  story = false,
}: {
  title: string
  description: string
  close: () => void
  children: ReactNode
  story?: boolean
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-[4px]" />
        <Dialog.Content
          className={`fixed inset-x-0 bottom-0 z-[71] mx-auto max-h-[96dvh] overflow-y-auto overscroll-contain rounded-t-[26px] bg-[#FAF9F6] px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-5 text-left text-[#11120F] shadow-2xl sm:bottom-auto sm:top-1/2 sm:max-h-[94dvh] sm:-translate-y-1/2 sm:rounded-[28px] sm:p-7 ${story ? 'max-w-[750px]' : 'max-w-[480px]'}`}
        >
          <div className="flex items-center justify-between gap-2">
            <Dialog.Title className="text-[25px] font-semibold leading-tight tracking-[-0.048em] sm:text-[30px]">
              {title}
            </Dialog.Title>
            <Dialog.Close
              type="button"
              aria-label="Close"
              className="-my-1.5 -mr-2 inline-grid size-11 shrink-0 place-items-center rounded-full hover:bg-black/5"
            >
              <X className="size-[22px]" aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="mt-2 text-pretty text-[14px] leading-[1.4] text-[#54564E] sm:text-[15px]">
            {description}
          </Dialog.Description>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function CopyButton({
  value,
  label,
  className,
}: {
  value: string
  label: string
  className: string
}) {
  const [result, setResult] = useState<'copied' | 'manual' | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  async function copy() {
    window.clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(value)
      setResult('copied')
      timer.current = window.setTimeout(() => setResult(null), 2000)
    } catch {
      setResult('manual')
    }
  }
  return (
    <>
      <button type="button" onClick={copy} className={className} aria-live="polite">
        {result === 'copied' ? (
          <>
            <Check className="size-[18px]" aria-hidden />
            Copied
          </>
        ) : (
          <>
            <Copy className="size-[17px]" aria-hidden />
            {label}
          </>
        )}
      </button>
      {result === 'manual' && (
        <InviteDialog
          title={label}
          description="Select the text below and copy it from your device’s menu."
          close={() => setResult(null)}
        >
          <textarea
            readOnly
            aria-label="Text to copy"
            rows={value.includes('\n') ? 9 : 3}
            value={value}
            onFocus={(e) => e.target.select()}
            onClick={(e) => e.currentTarget.select()}
            className="mt-4 block w-full resize-none rounded-2xl border border-black/20 bg-white p-4 text-base"
          />
        </InviteDialog>
      )}
    </>
  )
}

export const yellowAction =
  'inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#F4EB7A] px-5 text-[16px] font-semibold tracking-[-0.02em] text-black hover:bg-[#EDE269] disabled:opacity-50'
const whiteAction =
  'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-black/20 bg-white px-3 text-[14px] font-semibold tracking-tight hover:border-black'

type GeneratedStory = {
  style: string
  file: File
  src: string
  shareable: boolean
  fallback: boolean
}

export function StoryDialog({
  slug,
  url,
  close,
  preview,
  poster,
}: {
  slug: string
  url: string
  close: () => void
  preview: boolean
  poster: boolean
}) {
  const [style, setStyle] = useState('photo')
  const [result, setResult] = useState<GeneratedStory | null>(null)
  const [error, setError] = useState(false)
  const [attempt, retry] = useState(0)
  const ready = result?.style === style ? result : null
  useEffect(() => {
    const ctrl = new AbortController()
    let src: string | undefined
    async function load() {
      try {
        const res = await fetch(
          '/api/events/' + encodeURIComponent(slug) + '/story?style=' + style,
          { signal: ctrl.signal, cache: 'no-store' },
        )
        if (!res.ok || !res.headers.get('content-type')?.startsWith('image/png')) throw new Error()
        const blob = await res.blob()
        if (ctrl.signal.aborted) return
        const file = new File([blob], slug + '-' + style + '-story.png', { type: 'image/png' })
        src = URL.createObjectURL(file)
        const img = new Image()
        img.src = src
        await img.decode()
        if (ctrl.signal.aborted) return
        let shareable = false
        try {
          shareable = !preview && !!navigator.canShare?.({ files: [file] })
        } catch {
          /* Download is always available. */
        }
        setResult({
          file,
          style,
          src,
          shareable,
          fallback: res.headers.get('x-invite-cover') === 'fallback',
        })
      } catch {
        if (!ctrl.signal.aborted) setError(true)
      }
    }
    void load()
    return () => {
      ctrl.abort()
      if (src) URL.revokeObjectURL(src)
    }
  }, [style, slug, preview, attempt])
  async function share() {
    if (!ready) return
    try {
      await navigator.share({ files: [ready.file] })
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError')
        toast.error('Save the image instead, then add it to your story.')
    }
  }
  return (
    <InviteDialog
      story
      title="Instagram Story"
      close={close}
      description="Save the image, then add it to your story. Copy the RSVP link for Instagram’s Link sticker."
    >
      <div className="mt-4 grid min-w-0 gap-4 sm:grid-cols-[minmax(0,1.06fr)_minmax(0,1fr)] sm:items-center sm:gap-7">
        <div className="relative mx-auto flex aspect-[9/16] h-[min(48dvh,460px)] max-w-full items-center justify-center overflow-hidden rounded-[18px] bg-[#EAE9E1] sm:h-auto sm:w-full sm:max-w-[min(310px,37dvh)]">
          {ready ? (
            // The preview and download share the very same PNG.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={ready.src}
              alt="Story preview with session details and the RSVP QR code"
              className="absolute inset-0 size-full object-contain"
            />
          ) : error ? (
            <div role="alert" className="px-5 text-center text-sm">
              <p>We couldn’t create the image.</p>
              <button
                type="button"
                onClick={() => {
                  setError(false)
                  retry(attempt + 1)
                }}
                className="min-h-11 font-semibold underline underline-offset-4"
              >
                Try again
              </button>
            </div>
          ) : (
            <p role="status" className="px-3 text-center text-sm text-[#595951]">
              Preparing image…
            </p>
          )}
        </div>
        <div className="min-w-0">
          <p className="mb-2 hidden text-sm font-semibold sm:block">Story layout</p>
          <div
            className="flex gap-1 rounded-full bg-[#EBEAE3] p-1"
            role="group"
            aria-label="Story layout"
          >
            {(['photo', 'flyer'] as const).map((id) => (
              <button
                type="button"
                key={id}
                aria-pressed={style === id}
                onClick={() => {
                  if (style !== id) {
                    setStyle(id)
                    setResult(null)
                    setError(false)
                  }
                }}
                className="min-h-10 flex-1 rounded-full text-sm font-semibold tracking-tight text-[#595B54] aria-pressed:bg-white aria-pressed:text-[#10110F] aria-pressed:shadow-sm"
              >
                {id === 'photo' ? (poster ? 'Poster' : 'Photo') : 'Flyer'}
              </button>
            ))}
          </div>
          {ready?.fallback && (
            <p role="status" className="mt-2 text-[13px] text-[#5E5F58]">
              The cover couldn’t load. We used a graphic background.
            </p>
          )}
          <div className="mt-3 grid gap-2 sm:mt-5 sm:gap-3">
            {ready ? (
              <a href={ready.src} download={ready.file.name} className={yellowAction}>
                <Download className="size-[18px]" aria-hidden />
                Save story image
              </a>
            ) : (
              <button type="button" disabled className={yellowAction}>
                Save story image
              </button>
            )}
            <div className="flex gap-2 sm:flex-col">
              {ready?.shareable && (
                <button type="button" className={whiteAction} onClick={share}>
                  <Share2 className="size-4" aria-hidden />
                  Share image
                </button>
              )}
              <CopyButton value={url} label="Copy RSVP link" className={whiteAction} />
            </div>
          </div>
          <p className="mt-3 text-center text-xs text-[#63655C]">
            PNG · 1080 × 1920{preview ? ' · Local preview' : ''}
          </p>
        </div>
      </div>
    </InviteDialog>
  )
}
