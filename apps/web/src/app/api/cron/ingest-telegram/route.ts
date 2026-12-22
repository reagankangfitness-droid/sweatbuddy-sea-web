import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { monitorCurationImport } from '@/lib/curation-imports'
import { isValidCronSecret } from '@/lib/cron-auth'
import { syncTelegramEvents } from '@/lib/ingest/sync-telegram'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

// Called on a schedule (Vercel Cron sends "Authorization: Bearer <CRON_SECRET>").
// Add ?dry=1 to see what a run would publish without changing any sessions.
export async function GET(request: NextRequest) {
  const header = request.headers.get('authorization') ?? ''
  const provided = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!isValidCronSecret(provided, process.env.CRON_SECRET ?? '')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const dryRun = request.nextUrl.searchParams.get('dry') === '1'
  const report = await monitorCurationImport('telegram', dryRun, async () => {
    const result = await syncTelegramEvents({ dryRun })
    if (result.changed) revalidatePath('/this-week')
    return result
  })
  return NextResponse.json(report)
}
