import { prisma } from '@/lib/prisma'
import type { CurationRun } from '@/lib/curation-types'
import type { PlatformReport } from '@/lib/ingest/sync-platforms'
import type { SyncReport } from '@/lib/ingest/sync-telegram'

type Report = PlatformReport | SyncReport
type Summary = Record<string, number>

// Never persist the underlying calendar URLs, post text, names, or provider errors.
const providers = ['meetup', 'eventbrite', 'luma', 'tessera'] as const
const metrics = new Set([
  'sources',
  'errors',
  'found',
  'live',
  'drafts',
  'updated',
  'retired',
  'confirmed',
  'skipped',
  'posts',
  'extractions',
  'created',
  'unreadable',
  'postErrors',
  'deferred',
  'discovery',
  ...providers.flatMap((p) => [p + 'Read', p + 'Found', p + 'Errors']),
])

function safeCounts(value: unknown): Summary | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const summary: Summary = {}
  for (const [name, count] of Object.entries(value)) {
    if (
      metrics.has(name) &&
      typeof count === 'number' &&
      Number.isSafeInteger(count) &&
      count >= 0
    ) {
      summary[name] = count
    }
  }
  return summary
}

function summarize(report: Report): Summary {
  if ('listings' in report) {
    const stats: Summary = {
      sources: report.listings.length,
      errors: 0,
      found: 0,
      live: report.live.length,
      drafts: report.drafts.length,
      updated: report.updated.length,
      retired: report.retired.length,
      confirmed: report.confirmed,
      skipped: report.skipped.length,
      discovery: Number(report.discovery),
    }
    for (const listing of report.listings) {
      const error = Number(Boolean(listing.error))
      stats.errors += error
      stats.found += listing.found
      const provider = providers.find(
        (p) =>
          listing.label.startsWith(p) ||
          (p === 'tessera' && listing.label.startsWith('yourtessera.')),
      )
      if (!provider) continue
      stats[provider + 'Read'] = (stats[provider + 'Read'] ?? 0) + 1
      stats[provider + 'Errors'] = (stats[provider + 'Errors'] ?? 0) + error
      stats[provider + 'Found'] = (stats[provider + 'Found'] ?? 0) + listing.found
    }
    return stats
  }
  const stats = {
    sources: report.channels.length,
    errors: 0,
    posts: 0,
    extractions: report.extractions,
    created: 0,
    updated: 0,
    retired: 0,
    unreadable: 0,
    postErrors: 0,
    deferred: 0,
  }
  for (const channel of report.channels) {
    stats.errors += Number(Boolean(channel.error))
    stats.posts += channel.posts
    stats.created += channel.created
    stats.updated += channel.updated
    stats.retired += channel.archived
    // Per-post failures do not fail the channel. Count the reader's control notes only.
    for (const note of channel.notes) {
      if (note.startsWith('! ')) stats.postErrors++
      if (note.startsWith('No readable posts:')) stats.unreadable++
      if (note.startsWith('Reached the per-run reading limit')) stats.deferred++
    }
  }
  return stats
}

function outcome(counts: Summary): CurationRun['status'] {
  if (counts.sources > 0 && counts.errors === counts.sources) return 'FAILED'
  if (counts.errors || counts.postErrors || counts.unreadable || counts.deferred) return 'PARTIAL'
  return 'SUCCESS'
}

// Log before reading so a hard timeout still leaves a visible, unfinished attempt.
// Monitoring must never retry the import or alter its return value or failure.
export async function monitorCurationImport<T extends Report>(
  source: CurationRun['source'],
  dryRun: boolean,
  read: () => Promise<T>,
): Promise<T> {
  let id: string | undefined
  try {
    const run = await prisma.curationImportRun.create({
      data: { source, dryRun, status: 'RUNNING', startedAt: new Date() },
      select: { id: true },
    })
    id = run.id
  } catch {
    console.warn('[curation] Import history unavailable', source)
  }

  let report: T | undefined
  try {
    report = await read()
    return report
  } finally {
    if (id) {
      try {
        const summary = report ? summarize(report) : undefined
        const status = summary ? outcome(summary) : 'FAILED'
        await prisma.curationImportRun.update({
          where: { id },
          data: { status, summary, finishedAt: new Date() },
        })
      } catch {
        console.warn('[curation] Could not finalize import history', source)
      }
    }
  }
}

export async function getCurationImportHistory(): Promise<CurationRun[]> {
  // Bound each stream independently so a burst of dry runs cannot crowd out the other job.
  const history = await Promise.all(
    (['platforms', 'telegram'] as const).map(async (source) => {
      const records = await prisma.curationImportRun.findMany({
        where: { source },
        orderBy: { startedAt: 'desc' },
        take: 42,
      })
      return records.map((run): CurationRun => {
        const status = run.status
        if (
          status !== 'RUNNING' &&
          status !== 'SUCCESS' &&
          status !== 'PARTIAL' &&
          status !== 'FAILED'
        ) {
          throw new Error('Unrecognised import status')
        }
        return {
          id: run.id,
          source,
          status,
          dryRun: run.dryRun,
          startedAt: run.startedAt.toISOString(),
          finishedAt: run.finishedAt?.toISOString() ?? null,
          summary: safeCounts(run.summary),
        }
      })
    }),
  )
  return history.flat().sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}
