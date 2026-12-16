import type { NextRequest } from 'next/server'
import sharp from 'sharp'
import { getCurrentHost } from '@/lib/host-auth'
import { prisma } from '@/lib/prisma'
import { checkApiRateLimit } from '@/lib/rate-limit'
import { canShowRecap, readRecapPhoto, recapPhotoError, recapPhotoSaved } from '@/lib/recap-photo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ id: string }> }

const maxFile = 4 * 1024 * 1024
const maxBody = maxFile + 64 * 1024
const tooLarge = () => recapPhotoError(413, 'Choose a photo up to 4 MB.')
const badPhoto = () => recapPhotoError(400, 'Choose a valid JPG, PNG or WebP photo.')

async function ownedSession(request: NextRequest, context: Context) {
  const host = await getCurrentHost(request)
  if (!host) return recapPhotoError(401, 'Sign in as the organiser to manage this photo.')

  const { id } = await context.params
  const event = await prisma.hostedEvent.findUnique({
    where: { id },
    select: { id: true, hostId: true, startsAt: true, endsAt: true, status: true },
  })
  if (!event || event.hostId !== host.id) return recapPhotoError(404, 'Session not found.')
  // The owner can still remove an existing photo if the session changes or is cancelled.
  if (request.method !== 'DELETE' && !canShowRecap(event)) {
    return recapPhotoError(404, 'Group photos are available after the session ends.')
  }
  return event
}

async function preparePhoto(request: NextRequest) {
  const contentType = request.headers.get('content-type')
  if (!request.body || !contentType?.startsWith('multipart/form-data')) return badPhoto()
  if (Number(request.headers.get('content-length')) > maxBody) return tooLarge()

  // Bound the entire multipart body even for uploads with no Content-Length.
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > maxBody) {
        await reader.cancel()
        return tooLarge()
      }
      chunks.push(value)
    }
    const fields = await new Response(new Uint8Array(Buffer.concat(chunks, total)), {
      headers: { 'Content-Type': contentType },
    }).formData()
    const files = fields.getAll('photo')
    const file = files[0]
    if (files.length !== 1 || !file || typeof file === 'string' || !file.size) return badPhoto()
    if (file.size > maxFile) return tooLarge()
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return badPhoto()

    const image = sharp(await file.arrayBuffer(), { limitInputPixels: 32_000_000 })
    const { format } = await image.metadata()
    if (file.type !== 'image/' + format) return badPhoto()
    // Rotate before discarding original metadata, including device and GPS data.
    return await image
      .rotate()
      .resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 85 })
      .toBuffer()
  } catch {
    return badPhoto()
  }
}

export async function GET(request: NextRequest, context: Context) {
  const event = await ownedSession(request, context)
  if (event instanceof Response) return event
  return readRecapPhoto(request, event.id)
}

export async function POST(request: NextRequest, context: Context) {
  const event = await ownedSession(request, context)
  if (event instanceof Response) return event
  const key = 'host:' + event.hostId
  const limit =
    (await checkApiRateLimit(request, 'upload', key)) ??
    (await checkApiRateLimit(request, 'uploadDaily', key))
  if (limit) return limit

  const jpeg = await preparePhoto(request)
  if (jpeg instanceof Response) return jpeg
  try {
    await prisma.eventRecapPhoto.upsert({
      where: { hostedEventId: event.id },
      update: { jpeg },
      create: { hostedEventId: event.id, jpeg },
      select: { hostedEventId: true },
    })
    return recapPhotoSaved()
  } catch {
    return recapPhotoError(503, 'Couldn’t save the group photo. Please try again later.')
  }
}

export async function DELETE(request: NextRequest, context: Context) {
  const event = await ownedSession(request, context)
  if (event instanceof Response) return event
  try {
    await prisma.eventRecapPhoto.deleteMany({ where: { hostedEventId: event.id } })
    return recapPhotoSaved()
  } catch {
    return recapPhotoError(503, 'Couldn’t remove the group photo. Please try again later.')
  }
}
