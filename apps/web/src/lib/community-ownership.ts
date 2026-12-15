import { prisma } from '@/lib/prisma'

/**
 * Only an explicit administrator approval grants directory-club attribution.
 * Ordinary RESOLVED reports and legacy User claims are not Host ownership proof.
 * Host email comes from the signed-in account, never a submitted form field.
 */
export async function hasApprovedCommunityOwnership(
  host: { email: string } | null,
  communitySlug: string,
): Promise<boolean> {
  if (!host || !communitySlug) return false
  const grant = await prisma.directoryReport.findFirst({
    where: {
      communitySlug,
      issueType: 'claim_club',
      status: 'APPROVED',
      reporterEmail: { equals: host.email.trim().toLowerCase(), mode: 'insensitive' },
    },
    select: { id: true },
  })
  return Boolean(grant)
}

export async function getOwnedCommunityOptions(host: { email: string } | null) {
  if (!host) return []
  const grants = await prisma.directoryReport.findMany({
    where: {
      issueType: 'claim_club',
      status: 'APPROVED',
      reporterEmail: { equals: host.email.trim().toLowerCase(), mode: 'insensitive' },
    },
    select: { communitySlug: true },
  })
  if (grants.length === 0) return []
  return prisma.community.findMany({
    where: {
      slug: { in: grants.map((grant) => grant.communitySlug) },
      isActive: true,
      moderationStatus: 'LIVE',
    },
    select: { slug: true, name: true },
    orderBy: { name: 'asc' },
    take: 250,
  })
}

export function communityOwnershipKey(email: string, communitySlug: string): string {
  return JSON.stringify([email.trim().toLowerCase(), communitySlug])
}

/** Recheck grants when rendering, including older events and revoked claims. */
export async function getApprovedCommunityOwnershipKeys(emails: string[]): Promise<Set<string>> {
  const normalized = [...new Set(emails.map((email) => email.trim().toLowerCase()))]
  if (normalized.length === 0) return new Set()
  const grants = await prisma.directoryReport.findMany({
    where: {
      issueType: 'claim_club',
      status: 'APPROVED',
      OR: normalized.map((email) => ({
        reporterEmail: { equals: email, mode: 'insensitive' as const },
      })),
    },
    select: { communitySlug: true, reporterEmail: true },
  })
  return new Set(
    grants.flatMap((grant) =>
      grant.reporterEmail ? [communityOwnershipKey(grant.reporterEmail, grant.communitySlug)] : [],
    ),
  )
}
