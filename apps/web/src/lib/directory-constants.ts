export interface DirectoryCategory {
  slug: string
  label: string
  shortLabel: string
  description: string
  fallbackImage: string
}

export const DIRECTORY_CATEGORIES: DirectoryCategory[] = [
  {
    slug: 'running',
    label: 'Running',
    shortLabel: 'Running',
    description: 'Independent run clubs, parkruns, trail packs, and social 5K crews.',
    fallbackImage: '/banner/run-club.jpg',
  },
  {
    slug: 'racquet-sports',
    label: 'Racquet Sports',
    shortLabel: 'Racquet sports',
    description: 'Community-run pickleball, padel mixers, social badminton, and open tennis.',
    fallbackImage: '/images/community-bonds.jpg',
  },
  {
    slug: 'social-fitness',
    label: 'Social Fitness',
    shortLabel: 'Social fitness',
    description: 'Independent outdoor workouts, calisthenics, cold-plunge & sweat collectives.',
    fallbackImage: '/images/connect-people.webp',
  },
  {
    slug: 'pilates',
    label: 'Pilates',
    shortLabel: 'Pilates',
    description: 'Independent and outdoor park mat Pilates, mobility, and community socials.',
    fallbackImage: '/images/hero-2.jpg',
  },
]

export const CATEGORY_BY_SLUG: Record<string, DirectoryCategory> = Object.fromEntries(
  DIRECTORY_CATEGORIES.map((category) => [category.slug, category]),
)

export function normalizeCategorySlug(raw: string | null | undefined): string {
  const value = (raw ?? '').trim().toLowerCase()
  if (!value) return 'running'
  if (CATEGORY_BY_SLUG[value]) return value
  if (value.includes('run') || value.includes('trail') || value.includes('track') || value.includes('jog')) {
    return 'running'
  }
  if (
    value.includes('racquet') ||
    value.includes('racket') ||
    value.includes('pickle') ||
    value.includes('padel') ||
    value.includes('tennis') ||
    value.includes('badminton') ||
    value.includes('squash')
  ) {
    return 'racquet-sports'
  }
  if (value.includes('pilate') || value.includes('mat') || value.includes('sculpt') || value.includes('mobility')) {
    return 'pilates'
  }
  return 'social-fitness'
}

export function getCategoryLabel(slug: string): string {
  return CATEGORY_BY_SLUG[normalizeCategorySlug(slug)]?.label ?? 'Community'
}

export function getCategoryFallbackImage(slug: string): string {
  return CATEGORY_BY_SLUG[normalizeCategorySlug(slug)]?.fallbackImage ?? '/banner/run-club.jpg'
}

export interface SingaporeRegion {
  slug: string
  label: string
  lat: number
  lng: number
}

export const SINGAPORE_REGIONS: SingaporeRegion[] = [
  { slug: 'central', label: 'Central & CBD', lat: 1.2845, lng: 103.8515 },
  { slug: 'marina-bay', label: 'Marina Bay & Kallang', lat: 1.2935, lng: 103.8685 },
  { slug: 'east', label: 'East Coast', lat: 1.3048, lng: 103.9182 },
  { slug: 'central-nature', label: 'MacRitchie & Bukit Timah', lat: 1.3446, lng: 103.8198 },
  { slug: 'west', label: 'West & Jurong', lat: 1.3329, lng: 103.7436 },
  { slug: 'north-east', label: 'Bishan, Punggol & North-East', lat: 1.3644, lng: 103.8878 },
  { slug: 'islandwide', label: 'Islandwide / Rotating', lat: 1.3521, lng: 103.8198 },
]

export const REGION_BY_SLUG: Record<string, SingaporeRegion> = Object.fromEntries(
  SINGAPORE_REGIONS.map((region) => [region.slug, region]),
)

export function getRegionLabel(slug: string | null | undefined): string {
  if (!slug) return 'Singapore'
  return REGION_BY_SLUG[slug]?.label ?? slug
}

export const TIME_OF_DAY_OPTIONS = [
  { slug: 'morning', label: 'Weekday mornings' },
  { slug: 'evening', label: 'Weekday evenings' },
  { slug: 'weekend', label: 'Weekends' },
] as const

export const DAY_OPTIONS = [
  { slug: 'mon', label: 'Mon' },
  { slug: 'tue', label: 'Tue' },
  { slug: 'wed', label: 'Wed' },
  { slug: 'thu', label: 'Thu' },
  { slug: 'fri', label: 'Fri' },
  { slug: 'sat', label: 'Sat' },
  { slug: 'sun', label: 'Sun' },
] as const

export const JOIN_PLATFORM_LABELS: Record<string, string> = {
  website: 'Website',
  instagram: 'Instagram',
  telegram: 'Telegram',
  whatsapp: 'WhatsApp',
  strava: 'Strava',
  meetup: 'Meetup',
  reclub: 'Reclub',
  heylo: 'Heylo',
  luma: 'Luma',
}

export function formatJoinPlatform(platform: string | null | undefined): string {
  const key = (platform ?? '').trim().toLowerCase()
  return JOIN_PLATFORM_LABELS[key] ?? 'Official page'
}

export function formatPriceBadge(priceType: string | null | undefined): string {
  const value = (priceType ?? '').trim().toLowerCase()
  if (value === 'free') return 'Free'
  if (value === 'paid') return 'Paid'
  if (value === 'free_paid' || value === 'freemium') return 'Free & paid options'
  return 'Check details'
}

export const SINGAPORE_CENTER = { lat: 1.318, lng: 103.845 }
