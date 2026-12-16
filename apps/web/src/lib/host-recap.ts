import { VIBE_TAG_OPTIONS } from '@/lib/host-trust-shared'
import { prisma } from '@/lib/prisma'

export type HostRecapStats = {
  booked: number
  attended: number
  responses: number
  wouldReturn: number
  tags: Array<{ slug: string; label: string; count: number }>
}

type RecapRow = {
  status: string
  checkedInAt: Date | string | null
  feedback: { wouldJoinAgain: boolean; vibeTags: string[] } | null
}

export function summariseRecap(rows: readonly RecapRow[]): HostRecapStats {
  let booked = 0
  let attended = 0
  let responses = 0
  let wouldReturn = 0
  const counts = new Map<string, number>()

  for (const row of rows) {
    if (row.status !== 'CONFIRMED') continue
    booked++
    if (!row.checkedInAt) continue
    attended++
    if (!row.feedback) continue
    responses++
    if (row.feedback.wouldJoinAgain) wouldReturn++
    for (const slug of new Set(row.feedback.vibeTags)) {
      counts.set(slug, (counts.get(slug) ?? 0) + 1)
    }
  }

  // Only show recognised tags. Tied counts keep the feedback form's order.
  const tags = VIBE_TAG_OPTIONS.map(({ slug, label }) => ({
    slug,
    label,
    count: counts.get(slug) ?? 0,
  }))
    .filter((tag) => tag.count > 0)
    .sort((a, b) => b.count - a.count)
  return { booked, attended, responses, wouldReturn, tags }
}

/** Call only after verifying the current organiser owns this event. */
export async function getHostRecapStats(eventId: string): Promise<HostRecapStats> {
  const rows = await prisma.eventRsvp.findMany({
    where: { hostedEventId: eventId, status: 'CONFIRMED' },
    select: {
      status: true,
      checkedInAt: true,
      feedback: { select: { wouldJoinAgain: true, vibeTags: true } },
    },
  })
  return summariseRecap(rows)
}
