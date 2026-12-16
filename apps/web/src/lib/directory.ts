import { prisma } from '@/lib/prisma'
import {
  normalizeCategorySlug,
  REGION_BY_SLUG,
  SINGAPORE_CENTER,
} from '@/lib/directory-constants'

export interface DirectoryCommunity {
  id: string
  slug: string
  name: string
  description: string
  category: string
  region: string
  usualArea: string
  meetingPoint: string | null
  usualSchedule: string
  scheduleDays: string[]
  scheduleTimeOfDay: string[]
  paceOrLevel: string | null
  priceType: string
  priceDetails: string | null
  beginnerFriendly: boolean
  soloFriendly: boolean
  bestFor: string | null
  whatToExpect: string | null
  vibeTags: string[]
  joinPlatform: string
  primaryJoinUrl: string
  websiteUrl: string | null
  instagramHandle: string | null
  stravaUrl: string | null
  telegramUrl: string | null
  whatsappUrl: string | null
  sourceUrl: string | null
  sourceLabel: string
  lastVerifiedAt: string | null
  coverImage: string | null
  latitude: number
  longitude: number
  isActive: boolean
  moderationStatus: string
  updatedAt: string
}

export interface DirectoryFilterParams {
  q?: string | null
  category?: string | null
  region?: string | null
  when?: string | null
  beginner?: boolean
  solo?: boolean
  free?: boolean
}

function resolveCoordinates(
  latitude: number | null,
  longitude: number | null,
  region: string | null,
  slug: string,
): { latitude: number; longitude: number } {
  if (
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude > 1.1 &&
    latitude < 1.5 &&
    longitude > 103.5 &&
    longitude < 104.2
  ) {
    return { latitude, longitude }
  }

  const base = (region && REGION_BY_SLUG[region]) || {
    lat: SINGAPORE_CENTER.lat,
    lng: SINGAPORE_CENTER.lng,
  }

  // Deterministic subtle spread so pins in the same area never stack identically
  let hash = 0
  for (let i = 0; i < slug.length; i += 1) {
    hash = (hash * 31 + slug.charCodeAt(i)) % 997
  }
  const latOffset = ((hash % 19) - 9) * 0.0014
  const lngOffset = ((Math.floor(hash / 19) % 19) - 9) * 0.0016
  return {
    latitude: Number((base.lat + latOffset).toFixed(5)),
    longitude: Number((base.lng + lngOffset).toFixed(5)),
  }
}

function buildPrimaryJoinUrl(row: {
  communityLink: string | null
  websiteUrl: string | null
  instagramHandle: string | null
  telegramUrl: string | null
  whatsappUrl: string | null
  stravaUrl: string | null
  sourceUrl: string | null
}): string {
  if (row.communityLink?.trim()) return row.communityLink.trim()
  if (row.websiteUrl?.trim()) return row.websiteUrl.trim()
  if (row.telegramUrl?.trim()) return row.telegramUrl.trim()
  if (row.whatsappUrl?.trim()) return row.whatsappUrl.trim()
  if (row.stravaUrl?.trim()) return row.stravaUrl.trim()
  if (row.instagramHandle?.trim()) {
    const clean = row.instagramHandle.trim().replace(/^@/, '')
    return `https://www.instagram.com/${clean}/`
  }
  if (row.sourceUrl?.trim()) return row.sourceUrl.trim()
  return 'https://www.sweatbuddies.co'
}

type RawCommunityRow = {
  id: string
  slug: string
  name: string
  description: string | null
  category: string
  region: string | null
  usualArea: string | null
  meetingPoint: string | null
  usualSchedule: string | null
  scheduleDays: string[]
  scheduleTimeOfDay: string[]
  paceOrLevel: string | null
  priceType: string | null
  priceDetails: string | null
  beginnerFriendly: boolean
  soloFriendly: boolean
  bestFor: string | null
  whatToExpect: string | null
  vibeTags: string[]
  joinPlatform: string | null
  communityLink: string | null
  websiteUrl: string | null
  instagramHandle: string | null
  stravaUrl: string | null
  telegramUrl: string | null
  whatsappUrl: string | null
  sourceUrl: string | null
  sourceLabel: string | null
  lastVerifiedAt: Date | null
  coverImage: string | null
  latitude: number | null
  longitude: number | null
  isActive: boolean
  moderationStatus: string
  updatedAt: Date
}

function serializeCommunity(row: RawCommunityRow): DirectoryCommunity {
  const category = normalizeCategorySlug(row.category)
  const region = row.region?.trim() || 'central'
  const coords = resolveCoordinates(row.latitude, row.longitude, region, row.slug)

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description:
      row.description?.trim() ||
      `A Singapore ${category.replace('-', ' ')} community with regular group sessions.`,
    category,
    region,
    usualArea: row.usualArea?.trim() || 'Singapore',
    meetingPoint: row.meetingPoint?.trim() || null,
    usualSchedule: row.usualSchedule?.trim() || 'Check official page for weekly schedule',
    scheduleDays: Array.isArray(row.scheduleDays) ? row.scheduleDays : [],
    scheduleTimeOfDay: Array.isArray(row.scheduleTimeOfDay) ? row.scheduleTimeOfDay : [],
    paceOrLevel: row.paceOrLevel?.trim() || null,
    priceType: row.priceType?.trim() || 'unknown',
    priceDetails: row.priceDetails?.trim() || null,
    beginnerFriendly: Boolean(row.beginnerFriendly),
    soloFriendly: Boolean(row.soloFriendly),
    bestFor: row.bestFor?.trim() || null,
    whatToExpect: row.whatToExpect?.trim() || null,
    vibeTags: Array.isArray(row.vibeTags) ? row.vibeTags : [],
    joinPlatform: row.joinPlatform?.trim() || 'website',
    primaryJoinUrl: buildPrimaryJoinUrl(row),
    websiteUrl: row.websiteUrl?.trim() || null,
    instagramHandle: row.instagramHandle?.trim() || null,
    stravaUrl: row.stravaUrl?.trim() || null,
    telegramUrl: row.telegramUrl?.trim() || null,
    whatsappUrl: row.whatsappUrl?.trim() || null,
    sourceUrl: row.sourceUrl?.trim() || null,
    sourceLabel: row.sourceLabel?.trim() || 'Official page',
    lastVerifiedAt: row.lastVerifiedAt ? row.lastVerifiedAt.toISOString() : null,
    // No stock fallback: a missing photo renders as a plain tile (CommunityCover).
    coverImage: row.coverImage?.trim() || null,
    latitude: coords.latitude,
    longitude: coords.longitude,
    isActive: row.isActive,
    moderationStatus: String(row.moderationStatus),
    updatedAt: row.updatedAt.toISOString(),
  }
}

const COMMUNITY_SELECT = {
  id: true,
  slug: true,
  name: true,
  description: true,
  category: true,
  region: true,
  usualArea: true,
  meetingPoint: true,
  usualSchedule: true,
  scheduleDays: true,
  scheduleTimeOfDay: true,
  paceOrLevel: true,
  priceType: true,
  priceDetails: true,
  beginnerFriendly: true,
  soloFriendly: true,
  bestFor: true,
  whatToExpect: true,
  vibeTags: true,
  joinPlatform: true,
  communityLink: true,
  websiteUrl: true,
  instagramHandle: true,
  stravaUrl: true,
  telegramUrl: true,
  whatsappUrl: true,
  sourceUrl: true,
  sourceLabel: true,
  lastVerifiedAt: true,
  coverImage: true,
  latitude: true,
  longitude: true,
  isActive: true,
  moderationStatus: true,
  updatedAt: true,
} as const

export async function getPublishedCommunities(): Promise<DirectoryCommunity[]> {
  try {
    const rows = await prisma.community.findMany({
      where: {
        isActive: true,
        moderationStatus: 'LIVE',
      },
      select: COMMUNITY_SELECT,
      orderBy: [{ lastVerifiedAt: 'desc' }, { name: 'asc' }],
      take: 250,
    })

    // Listings with a real photo first; "photo coming soon" tiles go last (stable sort keeps the DB order otherwise).
    return rows.map(serializeCommunity).sort((a, b) => Number(!a.coverImage) - Number(!b.coverImage))
  } catch (error) {
    console.error('[directory] Failed to load published communities:', error)
    return []
  }
}

export async function getAllAdminCommunities(): Promise<DirectoryCommunity[]> {
  const rows = await prisma.community.findMany({
    select: COMMUNITY_SELECT,
    orderBy: [{ updatedAt: 'desc' }, { name: 'asc' }],
    take: 500,
  })
  return rows.map(serializeCommunity)
}

export async function getCommunityBySlug(slug: string): Promise<DirectoryCommunity | null> {
  try {
    const row = await prisma.community.findFirst({
      where: {
        slug,
        isActive: true,
        moderationStatus: 'LIVE',
      },
      select: COMMUNITY_SELECT,
    })
    return row ? serializeCommunity(row) : null
  } catch (error) {
    console.error(`[directory] Failed to load community ${slug}:`, error)
    return null
  }
}

export async function getSimilarCommunities(
  community: DirectoryCommunity,
  limit = 3,
): Promise<DirectoryCommunity[]> {
  try {
    const rows = await prisma.community.findMany({
      where: {
        isActive: true,
        moderationStatus: 'LIVE',
        slug: { not: community.slug },
        OR: [{ category: community.category }, { region: community.region }],
      },
      select: COMMUNITY_SELECT,
      orderBy: [{ lastVerifiedAt: 'desc' }, { name: 'asc' }],
      take: limit * 2,
    })

    const serialized = rows.map(serializeCommunity)
    const sameCategory = serialized.filter((item) => item.category === community.category)
    const otherCategory = serialized.filter((item) => item.category !== community.category)
    return [...sameCategory, ...otherCategory].slice(0, limit)
  } catch (error) {
    console.error('[directory] Failed to load similar communities:', error)
    return []
  }
}

export function filterCommunities(
  communities: DirectoryCommunity[],
  filters: DirectoryFilterParams,
): DirectoryCommunity[] {
  const q = (filters.q ?? '').trim().toLowerCase()
  const category = filters.category?.trim().toLowerCase() || null
  const region = filters.region?.trim().toLowerCase() || null
  const when = filters.when?.trim().toLowerCase() || null

  return communities.filter((item) => {
    if (category && item.category !== category) return false
    if (region && item.region !== region) return false
    if (when && !item.scheduleTimeOfDay.includes(when)) return false
    if (filters.beginner && !item.beginnerFriendly) return false
    if (filters.solo && !item.soloFriendly) return false
    if (filters.free && item.priceType !== 'free') return false

    if (q) {
      const haystack = [
        item.name,
        item.description,
        item.category,
        item.usualArea,
        item.meetingPoint ?? '',
        item.usualSchedule,
        item.paceOrLevel ?? '',
        item.bestFor ?? '',
        ...item.vibeTags,
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(q)) return false
    }

    return true
  })
}

export function formatVerifiedMonth(iso: string | null): string {
  if (!iso) return 'Recently checked'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Recently checked'
  return `Verified ${date.toLocaleDateString('en-SG', { month: 'short', year: 'numeric' })}`
}

export function formatVerifiedFullDate(iso: string | null): string {
  if (!iso) return 'recently'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'recently'
  return date.toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' })
}
