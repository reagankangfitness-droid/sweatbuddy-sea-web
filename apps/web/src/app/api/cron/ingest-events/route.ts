import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { isValidCronSecret } from '@/lib/cron-auth'
import { syncPlatformEvents } from '@/lib/ingest/sync-platforms'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

// Daily read of Meetup, Eventbrite, Luma and Tessera (Vercel Cron sends "Authorization: Bearer <CRON_SECRET>").
// Add ?dry=1 to see what a run would publish without writing anything.
export async function GET(request: NextRequest) {
  const header = request.headers.get('authorization') ?? ''
  const provided = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!isValidCronSecret(provided, process.env.CRON_SECRET ?? '')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const dryRun = request.nextUrl.searchParams.get('dry') === '1'
  const report = await syncPlatformEvents({ dryRun })
  if (report.changed) revalidatePath('/this-week')
  return NextResponse.json(report)
}
