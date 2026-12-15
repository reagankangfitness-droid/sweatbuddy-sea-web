import { NextRequest, NextResponse } from 'next/server'
import { getCurrentHost } from '@/lib/host-auth'
import { checkApiRateLimit } from '@/lib/rate-limit'
import { UTApi } from 'uploadthing/server'

export const runtime = 'nodejs'

const MAX_BYTES = 4 * 1024 * 1024 // 4 MB
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

function hasValidImageSignature(bytes: Uint8Array, mime: string): boolean {
  if (bytes.length < 12) return false
  if (mime === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  }
  if (mime === 'image/png') {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
  }
  if (mime === 'image/webp') {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    )
  }
  return false
}

export async function POST(request: NextRequest) {
  try {
    const host = await getCurrentHost(request)
    if (!host)
      return NextResponse.json({ error: 'Sign in to upload a cover photo.' }, { status: 401 })
    const burstLimit = await checkApiRateLimit(request, 'upload', `host:${host.id}`)
    if (burstLimit) return burstLimit
    const dailyLimit = await checkApiRateLimit(request, 'uploadDaily', `host:${host.id}`)
    if (dailyLimit) return dailyLimit
    if (!process.env.UPLOADTHING_TOKEN) {
      return NextResponse.json(
        { error: 'Photo uploads are not configured on this environment.' },
        { status: 503 },
      )
    }

    const contentType = request.headers.get('content-type') || ''
    if (!contentType.includes('multipart/form-data')) {
      return NextResponse.json(
        { error: 'Upload a JPG, PNG, or WebP image using multipart/form-data.' },
        { status: 400 },
      )
    }

    // Bound the complete request before multipart parsing, including extra fields.
    const maxBodyBytes = MAX_BYTES + 64 * 1024
    const declaredLength = Number(request.headers.get('content-length'))
    if (declaredLength > maxBodyBytes) {
      return NextResponse.json({ error: 'Photo must be under 4 MB.' }, { status: 413 })
    }
    if (!request.body) {
      return NextResponse.json({ error: 'Please select an image file to upload.' }, { status: 400 })
    }
    const reader = request.body.getReader()
    const chunks: Uint8Array[] = []
    let total = 0
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > maxBodyBytes) {
        await reader.cancel()
        return NextResponse.json({ error: 'Photo must be under 4 MB.' }, { status: 413 })
      }
      chunks.push(value)
    }
    const bytes = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.byteLength
    }
    const boundedRequest = new Request(request.url, {
      method: 'POST',
      headers: request.headers,
      body: new Blob([bytes]),
    })
    const formData = await boundedRequest.formData()
    const file = formData.get('file')

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Please select an image file to upload.' }, { status: 400 })
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: 'Only JPG, PNG, and WebP photos are supported.' },
        { status: 400 },
      )
    }

    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'Photo must be under 4 MB.' }, { status: 400 })
    }

    const buffer = await file.arrayBuffer()
    const head = new Uint8Array(buffer.slice(0, 12))
    if (!hasValidImageSignature(head, file.type)) {
      return NextResponse.json(
        { error: 'File contents did not match a valid JPG, PNG, or WebP image.' },
        { status: 400 },
      )
    }

    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
    const normalizedFile = new File([buffer], `sweatbuddies-cover-${Date.now()}.${ext}`, {
      type: file.type,
    })

    const utapi = new UTApi()
    const uploaded = await utapi.uploadFiles(normalizedFile)

    if (uploaded.error || !uploaded.data) {
      console.error('UploadThing cover upload failed:', uploaded.error)
      return NextResponse.json(
        { error: 'Upload failed. Please try another photo or paste an image URL.' },
        { status: 502 },
      )
    }

    const url = uploaded.data.ufsUrl || uploaded.data.url
    return NextResponse.json({ ok: true, url })
  } catch (error) {
    console.error('POST /api/host/upload-cover error:', error)
    return NextResponse.json({ error: 'Could not upload cover photo right now.' }, { status: 500 })
  }
}
