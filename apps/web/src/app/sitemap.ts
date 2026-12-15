import type { MetadataRoute } from 'next'
import { getPublishedCommunities } from '@/lib/directory'
import { prisma } from '@/lib/prisma'

export const revalidate = 1800

const BASE_URL = 'https://www.sweatbuddies.co'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const liveCutoff = new Date(Date.now() - 2 * 60 * 60 * 1000)

  const [communities, hostedEvents, hosts] = await Promise.all([
    getPublishedCommunities().catch(() => []),
    prisma.hostedEvent
      .findMany({
        where: {
          status: 'PUBLISHED',
          listedOnMap: true,
          startsAt: { gte: liveCutoff },
        },
        select: { slug: true, updatedAt: true },
        orderBy: { startsAt: 'asc' },
        take: 500,
      })
      .catch(() => []),
    prisma.host
      .findMany({
        where: {
          handle: { not: null },
          events: {
            some: {
              status: 'PUBLISHED',
              listedOnMap: true,
              startsAt: { gte: liveCutoff },
            },
          },
        },
        select: { handle: true, updatedAt: true },
        take: 300,
      })
      .catch(() => []),
  ])

  const now = new Date()

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${BASE_URL}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${BASE_URL}/map`, lastModified: now, changeFrequency: 'hourly', priority: 0.95 },
    { url: `${BASE_URL}/this-week`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${BASE_URL}/host/new`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${BASE_URL}/host`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
  ]

  const eventRoutes: MetadataRoute.Sitemap = hostedEvents.map((ev) => ({
    url: `${BASE_URL}/e/${ev.slug}`,
    lastModified: new Date(ev.updatedAt),
    changeFrequency: 'daily',
    priority: 0.9,
  }))

  const hostRoutes: MetadataRoute.Sitemap = hosts
    .filter((h): h is { handle: string; updatedAt: Date } => Boolean(h.handle))
    .map((h) => ({
      url: `${BASE_URL}/h/${h.handle}`,
      lastModified: new Date(h.updatedAt),
      changeFrequency: 'weekly',
      priority: 0.8,
    }))

  const communityRoutes: MetadataRoute.Sitemap = communities.map((item) => ({
    url: `${BASE_URL}/communities/${item.slug}`,
    lastModified: new Date(item.updatedAt),
    changeFrequency: 'weekly',
    priority: 0.8,
  }))

  return [...staticRoutes, ...eventRoutes, ...hostRoutes, ...communityRoutes]
}
