import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { monitorCurationImport } from '@/lib/curation-imports'
import { isValidCronSecret } from '@/lib/cron-auth'
import { syncPlatformEvents } from '@/lib/ingest/sync-platforms'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

// Daily read of Meetup, Eventbrite, Luma and Tessera (Vercel Cron sends "Authorization: Bearer <CRON_SECRET>").
// It only writes when INGEST_EVENTS_LIVE=1 is set; until then every run is a rehearsal whose
// report shows what would have been published. Add ?dry=1 to force a rehearsal at any time.
// Searches for new organisers run on Mondays (Singapore time); add ?discover=1 to run them now.
export async function GET(request: NextRequest) {
  const header = request.headers.get('authorization') ?? ''
  const provided = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!isValidCronSecret(provided, process.env.CRON_SECRET ?? '')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const dryRun =
    request.nextUrl.searchParams.get('dry') === '1' || process.env.INGEST_EVENTS_LIVE !== '1'
  const discovery = request.nextUrl.searchParams.get('discover') === '1' ? true : undefined
  const report = await monitorCurationImport('platforms', dryRun, async () => {
    const result = await syncPlatformEvents({ dryRun, discovery })
    if (result.changed) revalidatePath('/this-week')
    return result
  })
  return NextResponse.json(report)
}
