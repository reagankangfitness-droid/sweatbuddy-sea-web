'use client'

import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight, CalendarDays, MapPin, Users, X } from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { findHostSessionTemplate } from '@/lib/host-session-templates'
import { formatSessionTime } from '@/lib/weekly-sessions'

export function SampleSession() {
  const example = findHostSessionTemplate('run')
  if (!example) return null

  return (
    <Dialog.Root>
      <Dialog.Trigger className="inline-flex min-h-11 items-center gap-1.5 text-[clamp(13px,1.45vw,15px)] font-medium tracking-tight underline-offset-4 hover:underline max-[370px]:text-xs">
        See an example <ArrowUpRight className="h-4 w-4" aria-hidden />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl bg-[#FAF9F5] p-5 text-[#0A0A0A] shadow-2xl sm:p-7">
          <div className="mb-5 flex items-center justify-between">
            <Dialog.Description className="text-sm font-medium text-[#525252]">
              Sample session · Guest preview
            </Dialog.Description>
            <Dialog.Close
              aria-label="Close example"
              className="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-black/5"
            >
              <X className="h-5 w-5" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="grid items-center gap-6 sm:grid-cols-2 sm:gap-8">
            <div className="relative aspect-[2/1] overflow-hidden rounded-2xl sm:aspect-square">
              <Image
                src={example.image}
                alt=""
                fill
                sizes="(min-width: 640px) 340px, 90vw"
                className="object-cover"
              />
            </div>
            <div>
              <Dialog.Title className="mb-5 text-balance text-3xl font-semibold leading-[1.05] tracking-[-0.045em] sm:text-4xl">
                {example.title}
              </Dialog.Title>
              <ul className="space-y-3 text-sm sm:text-base">
                <li className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4" aria-hidden /> Saturday ·{' '}
                  {formatSessionTime(example.startTime, example.endTime)}
                </li>
                <li className="flex items-center gap-2">
                  <MapPin className="h-4 w-4" aria-hidden /> Marina Barrage, Singapore
                </li>
                <li className="flex items-center gap-2">
                  <Users className="h-4 w-4" aria-hidden /> {example.capacity} spots · Free
                </li>
              </ul>
              <p className="mt-3 text-sm text-[#585953]">
                {example.paceOrLevel} · {example.sweatTags[0]}
              </p>
              <Link
                href={'/host/new?vibe=' + example.id}
                className="mt-6 inline-flex min-h-12 items-center gap-3 rounded-full bg-[#F4EB7A] px-5 text-sm font-semibold hover:bg-[#EBE063]"
              >
                Use this template <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
