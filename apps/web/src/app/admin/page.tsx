import { redirect } from 'next/navigation'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { getAllAdminCommunities } from '@/lib/directory'
import { prisma } from '@/lib/prisma'
import { AdminWorkspace } from '@/components/admin/AdminWorkspace'

export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    redirect('/admin/login')
  }

  const [communities, nominations, reports] = await Promise.all([
    getAllAdminCommunities(),
    prisma.communityNomination.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.directoryReport.findMany({
      where: { status: 'OPEN' },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  ])

  const serializedNominations = nominations.map((item) => ({
    id: item.id,
    communityName: item.communityName,
    category: item.category ?? 'running',
    sourceUrl: item.sourceUrl,
    note: item.note ?? '',
    submitterName: item.submitterName ?? '',
    submitterEmail: item.submitterEmail ?? '',
    createdAt: item.createdAt.toISOString(),
  }))

  const serializedReports = reports.map((item) => ({
    id: item.id,
    communitySlug: item.communitySlug,
    communityName: item.communityName,
    issueType: item.issueType,
    details: item.details ?? '',
    reporterEmail: item.reporterEmail ?? '',
    createdAt: item.createdAt.toISOString(),
  }))

  return (
    <AdminWorkspace
      initialCommunities={communities}
      initialNominations={serializedNominations}
      initialReports={serializedReports}
    />
  )
}
