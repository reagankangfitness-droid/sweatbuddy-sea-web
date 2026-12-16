'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowUpRight, Expand, Images } from 'lucide-react'
import { PhotoViewer } from '@/components/PhotoViewer'
import type { ClubPhoto } from '@/lib/club-page'
import { useClubSessionHref } from './ClubDirectoryBack'

export function ClubGallery({
  photos,
  slug,
  category,
}: {
  photos: ClubPhoto[]
  slug: string
  category: string
}) {
  const [failed, setFailed] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement | null>(null)
  const sessionHref = useClubSessionHref(slug)
  const images = photos.filter((p) => !failed.includes(p.src))
  const current = Math.min(index, images.length - 1)
  const photo = images[current]
  const fail = (src: string) => setFailed((list) => (list.includes(src) ? list : [...list, src]))
  const skip = (step: number) => setIndex((current + step + images.length) % images.length)
  const mosaic = images.length > 1
  if (!photo)
    return (
      <div className="mx-[5%] mt-7 w-fit rounded-full bg-[#EFEDE3] px-3.5 py-2 text-sm font-semibold sm:mx-0 sm:mt-3">
        {category}
      </div>
    )
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) requestAnimationFrame(() => opener.current?.focus({ preventScroll: true }))
      }}
    >
      <section
        aria-label="Club photography"
        className={`relative grid h-[clamp(202px,61vw,328px)] gap-2 overflow-hidden bg-[#FAF9F6] sm:h-[clamp(300px,33vw,400px)] sm:rounded-[26px] ${mosaic ? 'sm:grid-cols-[2fr_1fr] sm:grid-rows-2' : ''}`}
      >
        {images.slice(0, 3).map((image, i) => (
          <button
            type="button"
            key={image.src}
            aria-label={i === 0 ? 'View club photos' : 'View photo of ' + image.title}
            aria-haspopup="dialog"
            onClick={(e) => {
              opener.current = e.currentTarget
              setIndex(i)
              setOpen(true)
            }}
            className={`group relative overflow-hidden bg-[#E9E8DF] focus-visible:outline-offset-[-4px] ${i === 0 ? (mosaic ? 'sm:row-span-2' : '') : 'hidden sm:block'} ${i === 1 && images.length === 2 ? 'sm:row-span-2' : ''}`}
          >
            {/* The remaining, full-size images are loaded on demand by the viewer. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={image.src}
              alt=""
              fetchPriority={i === 0 ? 'high' : 'auto'}
              loading={i === 0 ? 'eager' : 'lazy'}
              onError={() => fail(image.src)}
              className={`absolute inset-0 size-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.025] ${mosaic ? 'object-[50%_38%]' : 'object-[50%_15%]'}`}
            />
            {(i === 0 || i === Math.min(images.length, 3) - 1) && (
              <span
                className={`absolute bottom-3.5 right-[5%] items-center gap-2 rounded-full bg-black/70 px-3.5 py-2 text-[13px] font-medium text-white backdrop-blur-md sm:bottom-4 sm:right-4 ${i === 0 ? (mosaic ? 'inline-flex sm:hidden' : 'inline-flex') : 'hidden sm:inline-flex'}`}
              >
                {mosaic ? (
                  <>
                    <Images className="size-4" aria-hidden />
                    {images.length} photos
                  </>
                ) : (
                  <>
                    <Expand className="size-4" aria-hidden />
                    View photo
                  </>
                )}
              </span>
            )}
          </button>
        ))}
        <span
          className={`pointer-events-none absolute left-[5%] rounded-full bg-black/70 px-3.5 py-1.5 text-[13px] font-medium text-white backdrop-blur-md sm:left-5 ${photos.length === 1 ? 'bottom-3.5 sm:bottom-4 lg:hidden' : 'top-4 sm:top-5'}`}
        >
          {category}
        </span>
        {images[0].credit && (
          <a
            href={images[0].credit.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`absolute bottom-3.5 left-[5%] min-h-[34px] max-w-[52%] items-center rounded-full bg-black/70 px-3 text-[11px] font-medium text-white hover:underline sm:bottom-4 sm:left-5 ${photos.length === 1 ? 'hidden lg:flex' : 'flex'}`}
          >
            <span className="truncate">Photo by {images[0].credit.label}</span>
          </a>
        )}
      </section>
      <PhotoViewer
        title="Club photos"
        photo={photo}
        current={current}
        count={images.length}
        skip={skip}
        fail={fail}
      >
        {photo.eventSlug ? (
          <Link
            prefetch={false}
            href={sessionHref(photo.eventSlug)}
            onClick={() => setOpen(false)}
            className="mt-1 inline-flex min-h-11 items-center gap-2 text-[17px] font-semibold leading-snug tracking-tight text-[#F4EB7A] [overflow-wrap:anywhere] hover:underline sm:text-2xl"
          >
            {photo.title}
            <ArrowUpRight className="size-5 shrink-0" aria-hidden />
          </Link>
        ) : (
          <div className="pt-1">
            <span className="text-xl font-semibold tracking-tight sm:text-2xl">{photo.title}</span>
            {photo.credit && (
              <a
                href={photo.credit.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block py-2 text-sm text-[#F4EB7A] hover:underline"
              >
                Photo by {photo.credit.label}
              </a>
            )}
          </div>
        )}
      </PhotoViewer>
    </Dialog.Root>
  )
}
