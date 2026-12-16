import { prisma } from '@/lib/prisma'

export type ClubClaimStatus = 'approved' | 'pending' | 'declined' | 'none'

/** For display only. Publishing still requires an approved community ownership grant. */
async function claimStatuses(email: string, slug?: string) {
  const statuses = new Map<string, ClubClaimStatus>()
  const address = email.trim().toLowerCase()
  if (!address) return statuses

  const claims = await prisma.directoryReport.findMany({
    where: {
      issueType: 'claim_club',
      reporterEmail: { equals: address, mode: 'insensitive' },
      ...(slug ? { communitySlug: slug } : {}),
    },
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    select: { communitySlug: true, status: true },
  })
  // Keep the newest decision per club, unless an explicit grant is still in force.
  // Map preserves the most recently updated club first, even for duplicate requests.
  for (const { communitySlug, status } of claims) {
    if (status === 'APPROVED') statuses.set(communitySlug, 'approved')
    else if (!statuses.has(communitySlug)) {
      if (status === 'OPEN') statuses.set(communitySlug, 'pending')
      else if (status === 'DISMISSED' || status === 'RESOLVED')
        statuses.set(communitySlug, 'declined')
    }
  }
  return statuses
}

export async function getClubClaimStatus(email: string, slug: string): Promise<ClubClaimStatus> {
  if (!slug.trim()) return 'none'
  return (await claimStatuses(email, slug)).get(slug) ?? 'none'
}

export async function getLatestSetupClub(email: string): Promise<{
  slug: string
  name: string
  status: 'pending' | 'approved'
} | null> {
  const statuses = await claimStatuses(email)
  const slugs = [...statuses.keys()].filter((slug) => statuses.get(slug) !== 'declined')
  if (!slugs.length) return null

  // A report can outlive a listing. Check the current directory name and visibility.
  const listings = await prisma.community.findMany({
    where: { slug: { in: slugs }, isActive: true, moderationStatus: 'LIVE' },
    select: { slug: true, name: true },
  })
  const bySlug = new Map(listings.map((listing) => [listing.slug, listing]))
  for (const slug of slugs) {
    const club = bySlug.get(slug)
    const status = statuses.get(slug)
    if (club && (status === 'pending' || status === 'approved')) return { ...club, status }
  }
  return null
}
