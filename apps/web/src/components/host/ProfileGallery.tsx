'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowUpRight, Images } from 'lucide-react'
import { PhotoViewer } from '@/components/PhotoViewer'
import type { ProfilePhoto } from '@/lib/public-host-profile'

export function ProfileGallery({
  photos,
  children,
}: {
  photos: ProfilePhoto[]
  children: ReactNode
}) {
  const [failed, setFailed] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const images = photos.filter((p) => !failed.includes(p.src))
  const current = Math.min(index, images.length - 1)
  const photo = images[current]
  const lead = images[0]
  const skip = (delta: number) => setIndex((current + delta + images.length) % images.length)
  const fail = (src: string) =>
    setFailed((previous) => (previous.includes(src) ? previous : [...previous, src]))

  return (
    <div
      className={`relative isolate flex w-full flex-col justify-end overflow-hidden bg-[#161713] text-white sm:rounded-[28px] ${lead ? 'min-h-[clamp(242px,70vw,345px)] lg:min-h-[360px]' : 'min-h-[200px] lg:min-h-[244px]'}`}
    >
      {lead && photo ? (
        <Dialog.Root>
          {/* Public cover URLs can come from a host upload or the preset library. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lead.src}
            alt=""
            fetchPriority="high"
            className="absolute inset-0 -z-20 size-full object-cover object-[50%_32%] lg:object-[50%_24%]"
            onError={() => fail(lead.src)}
          />
          <div
            aria-hidden
            className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgba(0,0,0,0.85),rgba(0,0,0,0.42)_32%,transparent_75%)]"
          />
          <Dialog.Trigger asChild>
            <button
              type="button"
              aria-label="View session photos"
              className="absolute right-3 top-3 flex min-h-11 items-center justify-center rounded-full p-1 outline-offset-1 sm:right-5 sm:top-5"
              onClick={() => setIndex(0)}
            >
              <span className="inline-flex items-center gap-2 rounded-full bg-black/65 px-3.5 py-2 text-[13px] font-medium text-white backdrop-blur-md hover:bg-black/80 sm:text-sm">
                <Images className="size-4" aria-hidden />
                {images.length} {images.length === 1 ? 'photo' : 'photos'}
              </span>
            </button>
          </Dialog.Trigger>
          <PhotoViewer
            title="Session photos"
            photo={photo}
            current={current}
            count={images.length}
            skip={skip}
            fail={fail}
          >
            <Link
              prefetch={false}
              href={`/e/${photo.slug}?from=profile`}
              className="mt-1 inline-flex min-h-11 items-center gap-2 text-[17px] font-semibold leading-snug tracking-tight text-[#F4EB7A] [overflow-wrap:anywhere] hover:underline sm:text-2xl"
            >
              {photo.title} <ArrowUpRight className="size-5 shrink-0" aria-hidden />
            </Link>
          </PhotoViewer>
        </Dialog.Root>
      ) : (
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_98%_0%,#6a6934,transparent_65%)]"
        />
      )}
      <div className={`px-[5%] pb-6 sm:px-8 sm:pb-8 lg:px-10 lg:pb-9 ${lead ? 'pt-24' : 'pt-12'}`}>
        {children}
      </div>
    </div>
  )
}
