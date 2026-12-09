#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { PrismaClient } = require('@prisma/client')

// Load local env vars
for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.join(process.cwd(), envFile)
  if (!fs.existsSync(fullPath)) continue
  for (const line of fs.readFileSync(fullPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
    if (!m || process.env[m[1]]) continue
    let val = m[2]
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    process.env[m[1]] = val
  }
}

const prisma = new PrismaClient()
const OUT_DIR = path.join(process.cwd(), 'public', 'images', 'communities')
fs.mkdirSync(OUT_DIR, { recursive: true })

const SKIP_DOMAINS = ['instagram.com', 't.me', 'whatsapp.com']

function isSkippedUrl(url) {
  try {
    const host = new URL(url).hostname.toLowerCase()
    return SKIP_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`))
  } catch {
    return true
  }
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x2F;/g, '/')
    .replace(/&#39;/g, "'")
}

function extractCandidateImages(html, baseUrl) {
  const candidates = []
  const add = (raw, priority) => {
    if (!raw) return
    const cleaned = decodeHtmlEntities(raw.trim())
    if (!cleaned || cleaned.startsWith('data:') || cleaned.endsWith('.svg') || cleaned.includes('.svg?')) return
    if (/favicon|logo-icon|sprite|pixel|tracking|spacer|1x1/i.test(cleaned)) return
    try {
      const resolved = new URL(cleaned, baseUrl).toString()
      if (!candidates.some((c) => c.url === resolved)) {
        candidates.push({ url: resolved, priority })
      }
    } catch {
      // ignore invalid URLs
    }
  }

  // 1. og:image and twitter:image meta tags
  const metaRegex = /<meta\s+[^>]*?(?:property|name)=["'](og:image|og:image:secure_url|twitter:image|twitter:image:src)["'][^>]*?content=["']([^"']+)["'][^>]*>/gi
  const metaRegexRev = /<meta\s+[^>]*?content=["']([^"']+)["'][^>]*?(?:property|name)=["'](og:image|og:image:secure_url|twitter:image|twitter:image:src)["'][^>]*>/gi
  let m
  while ((m = metaRegex.exec(html))) add(m[2], 1)
  while ((m = metaRegexRev.exec(html))) add(m[1], 1)

  // 2. Large content images in <img> tags
  const imgRegex = /<img\s+[^>]*?src=["']([^"']+)["'][^>]*>/gi
  while ((m = imgRegex.exec(html))) {
    const tag = m[0]
    const src = m[1]
    if (/icon|logo|avatar-small|badge|spinner|placeholder/i.test(tag)) continue
    add(src, 2)
  }

  // 3. srcset high-res URLs
  const srcsetRegex = /srcset=["']([^"']+)["']/gi
  while ((m = srcsetRegex.exec(html))) {
    const parts = m[1].split(',').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean)
    if (parts.length > 0) add(parts[parts.length - 1], 3)
  }

  return candidates.sort((a, b) => a.priority - b.priority).slice(0, 8)
}

function getImageDimensions(filePath) {
  try {
    const out = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', filePath], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    const w = Number(out.match(/pixelWidth:\s*(\d+)/)?.[1] ?? 0)
    const h = Number(out.match(/pixelHeight:\s*(\d+)/)?.[1] ?? 0)
    return { width: w, height: h }
  } catch {
    return { width: 0, height: 0 }
  }
}

function extFromContentType(ct, url) {
  const lower = (ct || '').toLowerCase()
  if (lower.includes('image/webp')) return '.webp'
  if (lower.includes('image/png')) return '.png'
  if (lower.includes('image/jpeg') || lower.includes('image/jpg')) return '.jpg'
  if (/\.webp(\?|$)/i.test(url)) return '.webp'
  if (/\.png(\?|$)/i.test(url)) return '.png'
  return '.jpg'
}

async function fetchWithTimeout(url, timeoutMs = 12000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8',
        'Accept-Language': 'en-SG,en;q=0.9',
      },
    })
    return res
  } finally {
    clearTimeout(timer)
  }
}

async function tryScrapeCommunity(community) {
  const urls = Array.from(
    new Set([community.websiteUrl, community.sourceUrl, community.communityLink].filter(Boolean)),
  ).filter((u) => !isSkippedUrl(u))

  if (urls.length === 0) {
    return { slug: community.slug, name: community.name, category: community.category, status: 'skipped_gated_source' }
  }

  for (const pageUrl of urls) {
    try {
      const res = await fetchWithTimeout(pageUrl, 12000)
      if (!res.ok) continue
      const ct = res.headers.get('content-type') || ''
      if (!ct.includes('text/html')) continue
      const html = await res.text()
      if (/captcha|cf-browser-verification|verify you are human|just a moment/i.test(html.slice(0, 3000))) {
        return { slug: community.slug, name: community.name, category: community.category, status: 'blocked_antibot', pageUrl }
      }

      const candidates = extractCandidateImages(html, res.url)
      for (const candidate of candidates) {
        try {
          const imgRes = await fetchWithTimeout(candidate.url, 12000)
          if (!imgRes.ok) continue
          const imgCt = imgRes.headers.get('content-type') || ''
          if (!imgCt.startsWith('image/') || imgCt.includes('svg') || imgCt.includes('gif')) continue

          const buf = Buffer.from(await imgRes.arrayBuffer())
          if (buf.length < 18_000) continue // skip tiny icons/placeholders

          const ext = extFromContentType(imgCt, candidate.url)
          const tmpPath = path.join(OUT_DIR, `${community.slug}.tmp${ext}`)
          fs.writeFileSync(tmpPath, buf)

          const { width, height } = getImageDimensions(tmpPath)
          const ratio = height > 0 ? width / height : 0
          // Require crisp resolution (>= 500px wide, >= 300px tall) and reasonable non-banner aspect
          if (width >= 500 && height >= 300 && ratio >= 0.7 && ratio <= 2.8) {
            const finalName = `${community.slug}${ext}`
            const finalPath = path.join(OUT_DIR, finalName)
            // Remove older extensions for same slug
            for (const oldExt of ['.jpg', '.jpeg', '.png', '.webp']) {
              const oldPath = path.join(OUT_DIR, `${community.slug}${oldExt}`)
              if (oldPath !== finalPath && fs.existsSync(oldPath)) fs.unlinkSync(oldPath)
            }
            fs.renameSync(tmpPath, finalPath)
            return {
              slug: community.slug,
              name: community.name,
              category: community.category,
              status: 'scraped',
              localPath: `/images/communities/${finalName}`,
              sourceImageUrl: candidate.url,
              width,
              height,
              bytes: buf.length,
            }
          } else {
            fs.unlinkSync(tmpPath)
          }
        } catch {
          // try next candidate
        }
      }
    } catch {
      // try next URL
    }
  }

  return { slug: community.slug, name: community.name, category: community.category, status: 'needs_fallback', triedUrls: urls }
}

async function main() {
  const communities = await prisma.community.findMany({
    where: { isActive: true, moderationStatus: 'LIVE' },
    select: {
      slug: true,
      name: true,
      category: true,
      websiteUrl: true,
      sourceUrl: true,
      communityLink: true,
      coverImage: true,
    },
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
  })

  const results = []
  // Run in small parallel batches of 5
  for (let i = 0; i < communities.length; i += 5) {
    const batch = communities.slice(i, i + 5)
    const batchRes = await Promise.all(batch.map(tryScrapeCommunity))
    results.push(...batchRes)
  }

  const scraped = results.filter((r) => r.status === 'scraped')
  const remaining = results.filter((r) => r.status !== 'scraped')

  console.log(JSON.stringify({ total: results.length, scrapedCount: scraped.length, remainingCount: remaining.length, scraped, remaining }, null, 2))
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
