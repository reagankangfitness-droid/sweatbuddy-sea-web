import Image from 'next/image'
import { getCategoryLabel } from '@/lib/directory-constants'

interface CommunityCoverProps {
  src: string | null
  name: string
  category: string
  sizes: string
  priority?: boolean
  className?: string
  /** `thumb` drops the caption for tiny previews (map popover). */
  variant?: 'card' | 'hero' | 'thumb'
}

/**
 * Renders a community's real cover photo, or an honest plain tile when we
 * don't have an authentic photo yet — never a generic stock image that could
 * be mistaken for the community itself.
 */
export function CommunityCover({
  src,
  name,
  category,
  sizes,
  priority = false,
  className = 'object-cover',
  variant = 'card',
}: CommunityCoverProps) {
  if (src) {
    return <Image src={src} alt={name} fill priority={priority} sizes={sizes} className={className} />
  }

  const initials = name
    .replace(/\(.*?\)/g, '')
    .split(/\s+/)
    .filter((word) => /^[A-Za-z0-9]/.test(word))
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('')

  return (
    <div
      role="img"
      aria-label={`${name} — no photo yet`}
      className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#F6F6F5] text-center"
    >
      <span
        className={`font-semibold tracking-tight text-[#0A0A0A]/80 ${
          variant === 'hero' ? 'text-6xl sm:text-7xl' : variant === 'thumb' ? 'text-xl' : 'text-4xl'
        }`}
      >
        {initials || '·'}
      </span>
      {variant !== 'thumb' && (
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#737373]">
          {variant === 'hero' ? `${getCategoryLabel(category)} · ` : ''}Photo coming soon
        </span>
      )}
    </div>
  )
}
