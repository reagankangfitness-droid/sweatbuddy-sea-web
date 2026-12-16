'use client'

import Link from 'next/link'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowRight, Camera, ImagePlus, RefreshCw, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

type EditorProps = {
  eventId: string
  hasPhoto: boolean
  cover?: { title: string; category: string; coverImage: string | null }
}
type Draft = { src: string; file: File }
const action =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold tracking-tight disabled:cursor-not-allowed disabled:opacity-50'
const primary = action + ' bg-[#F4EB7A] text-[#11120F] hover:bg-[#ECE36E]'
const secondary = action + ' border border-black/20 bg-white hover:border-black/50'

export function RecapPhotoEditor({ eventId, hasPhoto, cover }: EditorProps) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [photo, setPhoto] = useState(hasPhoto)
  const [revision, setRevision] = useState(0)
  const [broken, setBroken] = useState(false)
  const path = '/api/host/events/' + encodeURIComponent(eventId) + '/recap-photo'
  const src = photo ? path + (revision ? '?v=' + revision : '') : null
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        if (!busy) setOpen(value)
      }}
    >
      {cover ? (
        <div className="relative isolate aspect-[1.65] overflow-hidden rounded-[22px] bg-black/5 lg:aspect-[1.36] lg:rounded-[28px]">
          {src && !broken ? (
            // Authenticated requests must go directly to the photo route.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              alt="Group photo"
              src={src}
              onError={() => setBroken(true)}
              className="absolute inset-0 size-full object-cover"
            />
          ) : (
            <>
              <EventCoverVisual {...cover} size="poster" />
              <span className="absolute left-3 top-3 rounded-full bg-black/70 px-3 py-1.5 text-[12px] font-medium text-white lg:left-5 lg:top-5">
                Session cover
              </span>
            </>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/55 to-transparent" />
          <Dialog.Trigger
            type="button"
            className={
              action +
              ' absolute bottom-3 right-3 bg-white hover:bg-[#F4EB7A] lg:bottom-5 lg:left-5 lg:right-auto'
            }
          >
            <Camera className="size-[18px]" aria-hidden />
            {photo ? 'Manage photo' : 'Add group photo'}
          </Dialog.Trigger>
        </div>
      ) : (
        <section
          className="mb-5 grid grid-cols-[auto_1fr] items-center gap-3 rounded-[20px] border border-black/10 bg-white p-3.5 min-[480px]:grid-cols-[auto_1fr_auto] sm:mb-6 sm:gap-4 sm:p-4"
          aria-label="Session recap"
        >
          <div className="grid size-[52px] place-items-center overflow-hidden rounded-[14px] bg-[#F1F0EA] text-[#32332E]">
            {src && !broken ? (
              // This image needs the organiser's session cookie.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                alt="Group photo"
                src={src}
                onError={() => setBroken(true)}
                className="size-full object-cover"
              />
            ) : (
              <Camera className="size-[23px]" aria-hidden />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold leading-tight tracking-[-0.035em] sm:text-lg">
              <Link
                href={'/host/events/' + encodeURIComponent(eventId) + '/recap'}
                className="inline-flex items-center gap-1.5 hover:underline"
              >
                View recap <ArrowRight className="size-4" aria-hidden />
              </Link>
            </h2>
            <p className="mt-1 text-[13px] leading-snug text-[#55564F] sm:text-sm">
              {photo
                ? 'Group photo shared with checked-in guests.'
                : 'Add a photo to checked-in guests’ recaps.'}
            </p>
          </div>
          <Dialog.Trigger
            type="button"
            className={(photo ? secondary : primary) + ' max-[479px]:col-span-2'}
          >
            {photo ? 'Manage photo' : 'Add group photo'}
          </Dialog.Trigger>
        </section>
      )}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-[4px]" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-[71] mx-auto max-h-[95dvh] max-w-[540px] overflow-y-auto overscroll-contain rounded-t-[26px] bg-[#FAF9F6] px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-5 text-[#11120F] shadow-2xl sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-[28px] sm:p-7">
          <PhotoForm
            path={path}
            current={src}
            busy={busy}
            setBusy={setBusy}
            onSaved={(added) => {
              setPhoto(added)
              setBroken(false)
              setRevision((v) => v + 1)
              setOpen(false)
              toast.success(
                added ? 'Group photo saved to guest recaps.' : 'Photo removed from guest recaps.',
              )
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function PhotoForm({
  path,
  current,
  busy,
  setBusy,
  onSaved,
}: {
  path: string
  current: string | null
  busy: boolean
  setBusy: (value: boolean) => void
  onSaved: (added: boolean) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const keep = useRef<HTMLButtonElement>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [consent, setConsent] = useState(false)
  const [ready, setReady] = useState(false)
  const [remove, setRemove] = useState(false)
  const [error, setError] = useState('')
  const [failed, setFailed] = useState(false)
  const src = draft?.src ?? current
  useEffect(
    () => () => {
      if (draft) URL.revokeObjectURL(draft.src)
    },
    [draft],
  )

  useEffect(() => {
    if (remove) keep.current?.focus()
  }, [remove])

  function select(file: File) {
    setConsent(false)
    setReady(false)
    setFailed(false)
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      !file.size ||
      file.size > 4 * 1024 * 1024
    ) {
      setDraft(null)
      setError('Choose a JPG, PNG or WebP photo up to 4 MB.')
      return
    }
    setDraft({ src: URL.createObjectURL(file), file })
    setError('')
  }

  async function save() {
    if (busy || (remove ? !current : !draft || !ready || !consent)) return
    setBusy(true)
    setError('')
    try {
      const body = new FormData()
      if (draft) body.append('photo', draft.file)
      const response = await fetch(path, remove ? { method: 'DELETE' } : { method: 'POST', body })
      const result = await response.json().catch(() => null)
      if (!response.ok || result?.ok !== true) {
        setError(result?.error || 'We couldn’t update the photo. Try again.')
        return
      }
      onSaved(!remove)
    } catch {
      setError('Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Dialog.Title
          aria-live="polite"
          className="text-[26px] font-semibold leading-tight tracking-[-0.045em] sm:text-[30px]"
        >
          {remove ? 'Remove group photo?' : current ? 'Group photo' : 'Add group photo'}
        </Dialog.Title>
        <Dialog.Close
          type="button"
          disabled={busy}
          aria-label="Close"
          className="-my-1.5 -mr-2 inline-grid size-11 shrink-0 place-items-center rounded-full hover:bg-black/5"
        >
          <X className="size-[22px]" aria-hidden />
        </Dialog.Close>
      </div>
      <Dialog.Description className="mt-2 text-pretty text-[14px] leading-snug text-[#55564F] sm:text-[15px]">
        {remove
          ? 'This removes the photo from every guest’s recap. Guests may still have copies they saved.'
          : 'Checked-in guests can view and save this photo in their session recap.'}
      </Dialog.Description>
      <input
        ref={input}
        type="file"
        aria-label="Group photo file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        disabled={busy}
        onChange={(e) => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (file) select(file)
        }}
      />
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          alt={draft ? 'Selected group photo' : 'Current group photo'}
          src={src}
          onLoad={() => setReady(true)}
          onError={() => {
            setFailed(true)
            setReady(false)
            setError(
              draft
                ? 'This photo couldn’t be opened. Choose another one.'
                : 'The current photo couldn’t load.',
            )
          }}
          className="mt-5 max-h-[42dvh] w-full rounded-[18px] bg-[#EAE9E3] object-contain"
        />
      ) : !src ? (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="mt-5 flex min-h-48 w-full flex-col items-center justify-center gap-1.5 rounded-[18px] border border-dashed border-black/25 bg-white text-sm hover:border-black/50"
        >
          <span className="mb-2 grid size-12 place-items-center rounded-full bg-[#F4EB7A]">
            <ImagePlus className="size-6" aria-hidden />
          </span>
          <span className="text-base font-semibold tracking-tight">Choose photo</span>
          <span className="text-[13px] text-[#55564F]">JPG, PNG or WebP up to 4 MB</span>
        </button>
      ) : null}
      {error && (
        <p role="alert" className="mt-3 text-sm text-[#9A3026]">
          {error}
        </p>
      )}
      {remove ? (
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <button
            ref={keep}
            type="button"
            className={secondary + ' flex-1'}
            disabled={busy}
            onClick={() => {
              setRemove(false)
              setError('')
            }}
          >
            Keep photo
          </button>
          <button
            type="button"
            className={action + ' flex-1 bg-[#9A3026] text-white'}
            disabled={busy}
            onClick={save}
          >
            {busy ? 'Removing…' : 'Remove from recaps'}
          </button>
        </div>
      ) : draft ? (
        <>
          {!failed && (
            <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-2.5 text-sm leading-snug">
              <input
                type="checkbox"
                className="mt-0.5 size-[18px] shrink-0 accent-[#11120F]"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                disabled={busy}
              />
              Everyone pictured agreed to share this photo with the group.
            </label>
          )}
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={busy}
              className={secondary}
              onClick={() => input.current?.click()}
            >
              Choose another
            </button>
            <button
              type="button"
              disabled={busy || !consent || !ready}
              className={primary}
              onClick={save}
            >
              {busy ? 'Saving…' : 'Save photo'}
            </button>
          </div>
        </>
      ) : current ? (
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          <button type="button" className={primary} onClick={() => input.current?.click()}>
            <RefreshCw className="size-4" aria-hidden />
            Replace photo
          </button>
          <button
            type="button"
            className={action + ' text-[#9A3026] hover:bg-black/5'}
            onClick={() => {
              setError('')
              setRemove(true)
            }}
          >
            <Trash2 className="size-4" aria-hidden />
            Remove photo
          </button>
        </div>
      ) : null}
    </>
  )
}
