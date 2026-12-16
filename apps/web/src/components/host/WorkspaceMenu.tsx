'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Ellipsis, Pencil } from 'lucide-react'
import { DuplicateEventButton } from './DuplicateEventButton'

export function WorkspaceMenu({
  label,
  trigger,
  children,
}: {
  label: string
  trigger: ReactNode
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])

  return (
    <div
      ref={root}
      className="relative shrink-0"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.preventDefault()
          setOpen(false)
          toggle.current?.focus()
        }
      }}
    >
      <button
        type="button"
        ref={toggle}
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full text-sm font-medium hover:opacity-75"
      >
        {trigger}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-1 w-[min(248px,82vw)] rounded-2xl border border-black/10 bg-white p-1.5 text-left text-sm font-medium text-[#161713] shadow-[0_10px_40px_#16171320] [&_a]:flex [&_a]:min-h-11 [&_a]:items-center [&_a]:gap-2.5 [&_a]:rounded-xl [&_a]:px-3 [&_a:hover]:bg-black/5 [&_button]:min-h-11 [&_button]:w-full [&_button]:justify-start [&_button]:gap-2.5 [&_button]:rounded-xl [&_button]:border-none [&_button]:px-3 [&_button]:text-sm [&_button]:text-inherit [&_button:hover]:bg-black/5">
          {children}
        </div>
      )}
    </div>
  )
}

export function SessionMenu({ id, slug, title }: { id: string; slug: string; title: string }) {
  return (
    <WorkspaceMenu
      label={`Session actions for ${title}`}
      trigger={<Ellipsis className="size-5" aria-hidden />}
    >
      <Link href={`/e/${slug}`} target="_blank">
        <ArrowUpRight className="size-4" aria-hidden /> View guest page
      </Link>
      <Link href={`/host/events/${id}/edit`}>
        <Pencil className="size-4" aria-hidden /> Edit session
      </Link>
      <DuplicateEventButton eventId={id} label="Duplicate for next week" />
    </WorkspaceMenu>
  )
}
