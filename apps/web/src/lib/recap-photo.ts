import { prisma } from '@/lib/prisma'
import { hasHostedEventEnded } from '@/lib/hosted-event-time'

const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  Vary: 'Cookie',
}

export function recapPhotoError(status: number, error: string) {
  return Response.json({ error }, { status, headers: privateHeaders })
}

export function recapPhotoSaved() {
  return Response.json({ ok: true }, { headers: privateHeaders })
}

export function canShowRecap(event: { status: string; startsAt: Date; endsAt: Date | null }) {
  return (event.status === 'PUBLISHED' || event.status === 'ARCHIVED') && hasHostedEventEnded(event)
}

// Only call after checking the host's ownership or the attendee's check-in.
// Select the key alone so page renders never load or serialize the photo.
export async function hasRecapPhoto(hostedEventId: string): Promise<boolean> {
  try {
    return !!(await prisma.eventRecapPhoto.findUnique({
      where: { hostedEventId },
      select: { hostedEventId: true },
    }))
  } catch {
    // A missing photo table during rollout must not prevent access to a pass or roster.
    return false
  }
}

export async function readRecapPhoto(request: Request, hostedEventId: string) {
  try {
    const photo = await prisma.eventRecapPhoto.findUnique({
      where: { hostedEventId },
      select: { jpeg: true },
    })
    if (!photo) return recapPhotoError(404, 'Group photo not found.')
    const download = new URL(request.url).searchParams.get('download') === '1'
    return new Response(new Uint8Array(photo.jpeg), {
      headers: {
        ...privateHeaders,
        'Content-Type': 'image/jpeg',
        'Content-Disposition':
          (download ? 'attachment' : 'inline') + '; filename="sweatbuddies-group.jpg"',
      },
    })
  } catch {
    return recapPhotoError(503, 'Group photos are temporarily unavailable.')
  }
}
