import { CURATED_COVER_PRESETS } from '@/lib/sg-spots'

export type PosterFontStyle = 'sans' | 'editorial' | 'mono'

export interface PosterTheme {
  id: string
  label: string
  mode: 'gradient' | 'swiss'
  ink: 'dark' | 'light'
  cssBackground: string
  ogBackground: string
  accentBadgeBg: string
  accentBadgeText: string
  swatch: string
  defaultFont: PosterFontStyle
}

export const POSTER_THEMES: PosterTheme[] = [
  {
    id: 'clubhouse-olive',
    label: 'Clubhouse Olive',
    mode: 'gradient',
    ink: 'light',
    cssBackground:
      'radial-gradient(115% 95% at 15% 15%, #7C795C 0%, #6B684E 52%, #3D3B2C 100%)',
    ogBackground: 'linear-gradient(135deg, #7C795C 0%, #6B684E 58%, #3B392A 100%)',
    accentBadgeBg: '#F4EB7A',
    accentBadgeText: '#171612',
    swatch: 'linear-gradient(135deg, #6B684E 60%, #F4EB7A 60%)',
    defaultFont: 'sans',
  },
  {
    id: 'marina-sunrise',
    label: 'Sunrise Glow',
    mode: 'gradient',
    ink: 'dark',
    cssBackground:
      'radial-gradient(120% 95% at 12% 10%, #FDE68A 0%, #FDBA74 38%, #F9A8D4 78%, #FAF9F6 100%)',
    ogBackground: 'linear-gradient(135deg, #FDE68A 0%, #FDBA74 45%, #FBCFE8 100%)',
    accentBadgeBg: 'rgba(10, 10, 10, 0.1)',
    accentBadgeText: '#0A0A0A',
    swatch: 'linear-gradient(135deg, #FDE68A, #FDBA74, #F9A8D4)',
    defaultFont: 'editorial',
  },
  {
    id: 'swiss-flyer',
    label: 'Swiss Flyer',
    mode: 'swiss',
    ink: 'dark',
    cssBackground:
      'linear-gradient(180deg, #FAF9F6 0%, #F2EFE9 100%)',
    ogBackground: 'linear-gradient(180deg, #FAF9F6 0%, #EFECE4 100%)',
    accentBadgeBg: '#0A0A0A',
    accentBadgeText: '#FFFFFF',
    swatch: 'linear-gradient(135deg, #FAF9F6 55%, #0A0A0A 55%)',
    defaultFont: 'mono',
  },
  {
    id: 'night-track',
    label: 'Night Track',
    mode: 'gradient',
    ink: 'light',
    cssBackground:
      'radial-gradient(95% 85% at 85% 15%, rgba(16, 185, 129, 0.42) 0%, rgba(15, 23, 42, 0.85) 52%, #0A0A0A 100%)',
    ogBackground: 'linear-gradient(135deg, #064E3B 0%, #0F172A 52%, #0A0A0A 100%)',
    accentBadgeBg: 'rgba(255, 255, 255, 0.16)',
    accentBadgeText: '#FFFFFF',
    swatch: 'linear-gradient(135deg, #10B981, #0F172A, #0A0A0A)',
    defaultFont: 'mono',
  },
  {
    id: 'matcha-studio',
    label: 'Matcha Studio',
    mode: 'gradient',
    ink: 'dark',
    cssBackground:
      'radial-gradient(110% 100% at 15% 15%, #D9F99D 0%, #BBF7D0 42%, #FAF9F6 95%)',
    ogBackground: 'linear-gradient(135deg, #ECFCCB 0%, #BBF7D0 55%, #F5F5F0 100%)',
    accentBadgeBg: 'rgba(10, 10, 10, 0.1)',
    accentBadgeText: '#0A0A0A',
    swatch: 'linear-gradient(135deg, #D9F99D, #BBF7D0, #FAF9F6)',
    defaultFont: 'editorial',
  },
  {
    id: 'ecp-golden',
    label: 'Golden Hour',
    mode: 'gradient',
    ink: 'dark',
    cssBackground:
      'radial-gradient(115% 100% at 85% 12%, #BAE6FD 0%, #FED7AA 48%, #FEF3C7 100%)',
    ogBackground: 'linear-gradient(135deg, #BAE6FD 0%, #FED7AA 52%, #FEF3C7 100%)',
    accentBadgeBg: 'rgba(10, 10, 10, 0.1)',
    accentBadgeText: '#0A0A0A',
    swatch: 'linear-gradient(135deg, #BAE6FD, #FED7AA, #FEF3C7)',
    defaultFont: 'sans',
  },
  {
    id: 'monochrome-grain',
    label: 'Noir Editorial',
    mode: 'gradient',
    ink: 'light',
    cssBackground:
      'radial-gradient(90% 80% at 20% 15%, #3F3F46 0%, #18181B 48%, #09090B 100%)',
    ogBackground: 'linear-gradient(135deg, #27272A 0%, #111113 55%, #09090B 100%)',
    accentBadgeBg: 'rgba(255, 255, 255, 0.14)',
    accentBadgeText: '#FFFFFF',
    swatch: 'linear-gradient(135deg, #52525B, #18181B, #09090B)',
    defaultFont: 'sans',
  },
  {
    id: 'terracotta-clay',
    label: 'Terracotta Clay',
    mode: 'gradient',
    ink: 'light',
    cssBackground:
      'radial-gradient(110% 95% at 15% 15%, #FB923C 0%, #C2410C 52%, #431407 100%)',
    ogBackground: 'linear-gradient(135deg, #FB923C 0%, #C2410C 55%, #431407 100%)',
    accentBadgeBg: 'rgba(255, 255, 255, 0.18)',
    accentBadgeText: '#FFFFFF',
    swatch: 'linear-gradient(135deg, #FB923C, #C2410C, #431407)',
    defaultFont: 'editorial',
  },
  {
    id: 'coastal-mist',
    label: 'Harbour Mist',
    mode: 'gradient',
    ink: 'dark',
    cssBackground:
      'radial-gradient(120% 95% at 85% 15%, #C7D2FE 0%, #E0F2FE 48%, #FAF9F6 100%)',
    ogBackground: 'linear-gradient(135deg, #C7D2FE 0%, #E0F2FE 55%, #FAF9F6 100%)',
    accentBadgeBg: 'rgba(10, 10, 10, 0.09)',
    accentBadgeText: '#0A0A0A',
    swatch: 'linear-gradient(135deg, #C7D2FE, #E0F2FE, #FAF9F6)',
    defaultFont: 'sans',
  },
]

const THEME_BY_ID = new Map(POSTER_THEMES.map((t) => [t.id, t]))

export const POSTER_FONT_OPTIONS: Array<{ id: PosterFontStyle; label: string }> = [
  { id: 'sans', label: 'Clean' },
  { id: 'editorial', label: 'Editorial' },
  { id: 'mono', label: 'Track Mono' },
]

export function encodePosterCover(
  themeId: string,
  fontStyle?: PosterFontStyle,
): string {
  const theme = THEME_BY_ID.get(themeId) ?? POSTER_THEMES[0]
  const font = fontStyle ?? theme.defaultFont
  return `poster:${theme.id}:${font}`
}

export function isPosterCover(value: string | null | undefined): boolean {
  return Boolean(value && value.trim().startsWith('poster:'))
}

export function parsePosterCover(
  value: string | null | undefined,
): { theme: PosterTheme; fontStyle: PosterFontStyle } | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed.startsWith('poster:')) return null
  const parts = trimmed.split(':')
  const themeId = parts[1] ?? ''
  const theme = THEME_BY_ID.get(themeId)
  if (!theme) return null
  const rawFont = parts[2]
  const fontStyle: PosterFontStyle =
    rawFont === 'sans' || rawFont === 'editorial' || rawFont === 'mono'
      ? rawFont
      : theme.defaultFont
  return { theme, fontStyle }
}

/**
 * Cycle cleanly through Poster Studio themes + curated SG sport photos when
 * the host clicks the 1-tap Shuffle button.
 */
export function getNextShuffledCover(currentCover: string, category: string): string {
  const categoryPhotos = CURATED_COVER_PRESETS.filter(
    (p) => p.category === category.toLowerCase(),
  ).map((p) => p.src)
  const fallbackPhotos = CURATED_COVER_PRESETS.slice(0, 4).map((p) => p.src)
  const photoPool = categoryPhotos.length > 0 ? categoryPhotos : fallbackPhotos

  const posterPool = POSTER_THEMES.map((t) => encodePosterCover(t.id, t.defaultFont))

  // Interleave posters and curated photos so every Shuffle click feels fresh
  const deck: string[] = []
  const maxLen = Math.max(posterPool.length, photoPool.length)
  for (let i = 0; i < maxLen; i++) {
    if (posterPool[i]) deck.push(posterPool[i])
    if (photoPool[i]) deck.push(photoPool[i])
  }

  const currentIdx = deck.findIndex((item) => item === currentCover)
  if (currentIdx === -1) return posterPool[0]
  return deck[(currentIdx + 1) % deck.length]
}
