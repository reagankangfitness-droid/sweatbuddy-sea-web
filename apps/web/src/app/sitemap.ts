import type { MetadataRoute } from 'next'
import { getPublishedCommunities } from '@/lib/directory'

export const revalidate = 3600

const BASE_URL = 'https://www.sweatbuddies.co'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const communities = await getPublishedCommunities()

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${BASE_URL}/`, lastModified: new Date(), changeFrequency: 'daily', priority: 1 },
    { url: `${BASE_URL}/this-week`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.9 },
    { url: `${BASE_URL}/saved`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.4 },
    { url: `${BASE_URL}/submit`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.6 },
  ]

  const communityRoutes: MetadataRoute.Sitemap = communities.map((item) => ({
    url: `${BASE_URL}/communities/${item.slug}`,
    lastModified: new Date(item.updatedAt),
    changeFrequency: 'weekly',
    priority: 0.85,
  }))

  return [...staticRoutes, ...communityRoutes]
}
