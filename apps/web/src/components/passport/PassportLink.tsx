import Link from 'next/link'
import { BookOpen, ChevronRight } from 'lucide-react'
import type { PassportRole, PassportStamp } from '@/lib/irl-passport'
import { passportPath } from './passport-format'
import { PassportStampArt } from './PassportStampArt'

export function PassportLink({
  role,
  stamp,
  className = '',
}: {
  role: PassportRole
  stamp?: Pick<PassportStamp, 'id' | 'category' | 'title' | 'startsAt'>
  className?: string
}) {
  return (
    <Link
      prefetch={false}
      href={passportPath(role, undefined, stamp?.id)}
      className={
        'group flex min-h-[68px] items-center gap-3 rounded-[18px] border border-black/10 bg-white px-3.5 py-3 hover:border-black/35 sm:px-4 ' +
        className
      }
    >
      {stamp ? (
        <span className="-my-1 size-[55px] shrink-0">
          <PassportStampArt {...stamp} />
        </span>
      ) : (
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#F4EB7A]">
          <BookOpen className="size-[19px]" aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-semibold leading-tight tracking-[-.04em]">
          {stamp ? 'View passport stamp' : 'IRL Passport'}
        </span>
        <span className="mt-0.5 block text-[13px] leading-snug text-[#5B5C55]">
          {stamp
            ? 'Open your IRL Passport'
            : role === 'hosted'
              ? 'Your hosting hours and returning guests'
              : 'Your stamps and time together'}
        </span>
      </span>
      <ChevronRight
        className="size-[18px] shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5"
        aria-hidden
      />
    </Link>
  )
}
