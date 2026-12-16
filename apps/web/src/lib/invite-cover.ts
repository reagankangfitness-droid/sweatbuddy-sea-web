import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const MAX_BYTES = 4 * 1024 * 1024
const LOCAL_PHOTO = /^\/images\/(?:[\w-]+\/)*[\w-]+\.(?:jpe?g|png|webp)$/i

async function readUpload(src: string) {
  const url = new URL(src)
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    !/^(?:utfs\.io|[a-z0-9-]+\.ufs\.sh)$/i.test(url.hostname) ||
    !/^\/f\/[A-Za-z0-9_.-]+$/.test(url.pathname)
  )
    return null

  const response = await fetch(url, {
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(3500),
  })
  if (
    !response.ok ||
    !response.body ||
    Number(response.headers.get('content-length')) > MAX_BYTES
  ) {
    await response.body?.cancel()
    return null
  }
  const chunks: Uint8Array[] = []
  const reader = response.body.getReader()
  let bytes = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.byteLength
    if (bytes > MAX_BYTES) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks, bytes)
}

/** Server-side artwork uses only bundled photos or bounded UploadThing images. */
export async function getInviteCoverDataUrl(coverImage: string | null): Promise<string | null> {
  const src = coverImage?.trim()
  if (!src || src.startsWith('poster:')) return null
  try {
    const input = LOCAL_PHOTO.test(src)
      ? await readFile(join(process.cwd(), 'public', 'images', src.slice('/images/'.length)))
      : await readUpload(src)
    if (!input?.length || input.length > MAX_BYTES) return null

    // Normalize device rotation, strip metadata and convert WebP for next/og.
    const { default: sharp } = await import('sharp')
    const source = sharp(input, { limitInputPixels: 32_000_000 })
    const { format } = await source.metadata()
    if (!['jpeg', 'png', 'webp'].includes(format)) return null
    const jpeg = await source
      .rotate()
      .resize({ width: 1600, height: 1920, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#11120f' })
      .jpeg({ quality: 88 })
      .toBuffer()
    return 'data:image/jpeg;base64,' + jpeg.toString('base64')
  } catch {
    // Missing assets, expired uploads and decoding errors still get a typographic invite.
    return null
  }
}
