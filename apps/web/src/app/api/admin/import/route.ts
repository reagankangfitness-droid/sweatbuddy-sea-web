import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { isAdminRequestAuthorized } from '@/lib/admin-auth'
import { normalizeCategorySlug } from '@/lib/directory-constants'

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
}

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'string' ? item.trim().toLowerCase() : ''))
      .filter(Boolean)
  }
  if (typeof value === 'string') {
    return value
      .split(/[|,;]/)
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)
  }
  return []
}

function toBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase()
    if (['true', 'yes', '1', 'y'].includes(lower)) return true
    if (['false', 'no', '0', 'n'].includes(lower)) return false
  }
  return fallback
}

function toOptionalFloat(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.trim())
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function parseCsvRows(csvText: string): Record<string, string>[] {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  if (lines.length < 2) return []

  const splitLine = (line: string): string[] => {
    const cells: string[] = []
    let current = ''
    let inQuotes = false
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i]
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"'
          i += 1
        } else {
          inQuotes = !inQuotes
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim())
        current = ''
      } else {
        current += ch
      }
    }
    cells.push(current.trim())
    return cells
  }

  const headers = splitLine(lines[0]).map((header) => header.trim())
  return lines.slice(1).map((line) => {
    const values = splitLine(line)
    const row: Record<string, string> = {}
    headers.forEach((header, idx) => {
      row[header] = values[idx] ?? ''
    })
    return row
  })
}

export async function POST(request: NextRequest) {
  if (!(await isAdminRequestAuthorized(request))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json().catch(() => null)
    let items: Record<string, unknown>[] = []

    if (Array.isArray(body?.items)) {
      items = body.items
    } else if (typeof body?.csv === 'string') {
      items = parseCsvRows(body.csv)
    } else {
      return NextResponse.json(
        { error: 'Provide either an items JSON array or csv text.' },
        { status: 400 },
      )
    }

    if (items.length === 0) {
      return NextResponse.json({ error: 'No rows found to import.' }, { status: 400 })
    }

    const singapore = await prisma.city.findUnique({ where: { slug: 'singapore' }, select: { id: true } })
    let imported = 0
    const errors: string[] = []

    for (let i = 0; i < items.length; i += 1) {
      const raw = items[i]
      const name = typeof raw.name === 'string' ? raw.name.trim() : ''
      if (!name) {
        errors.push(`Row ${i + 1}: missing name`)
        continue
      }
      const slug = slugify(
        typeof raw.slug === 'string' && raw.slug.trim() ? raw.slug : name,
      )
      if (!slug) {
        errors.push(`Row ${i + 1}: invalid slug`)
        continue
      }

      const data = {
        name: name.slice(0, 160),
        slug,
        description:
          typeof raw.description === 'string' && raw.description.trim()
            ? raw.description.trim().slice(0, 4000)
            : null,
        category: normalizeCategorySlug(typeof raw.category === 'string' ? raw.category : 'running'),
        cityId: singapore?.id ?? null,
        region:
          typeof raw.region === 'string' && raw.region.trim()
            ? raw.region.trim().toLowerCase().slice(0, 80)
            : 'central',
        usualArea:
          typeof raw.usualArea === 'string' && raw.usualArea.trim()
            ? raw.usualArea.trim().slice(0, 160)
            : 'Singapore',
        meetingPoint:
          typeof raw.meetingPoint === 'string' && raw.meetingPoint.trim()
            ? raw.meetingPoint.trim().slice(0, 240)
            : null,
        latitude: toOptionalFloat(raw.latitude),
        longitude: toOptionalFloat(raw.longitude),
        usualSchedule:
          typeof raw.usualSchedule === 'string' && raw.usualSchedule.trim()
            ? raw.usualSchedule.trim().slice(0, 220)
            : null,
        scheduleDays: toStringArray(raw.scheduleDays),
        scheduleTimeOfDay: toStringArray(raw.scheduleTimeOfDay),
        paceOrLevel:
          typeof raw.paceOrLevel === 'string' && raw.paceOrLevel.trim()
            ? raw.paceOrLevel.trim().slice(0, 180)
            : null,
        priceType:
          typeof raw.priceType === 'string' && raw.priceType.trim()
            ? raw.priceType.trim().toLowerCase().slice(0, 40)
            : 'free',
        priceDetails:
          typeof raw.priceDetails === 'string' && raw.priceDetails.trim()
            ? raw.priceDetails.trim().slice(0, 240)
            : null,
        beginnerFriendly: toBoolean(raw.beginnerFriendly, true),
        soloFriendly: toBoolean(raw.soloFriendly, true),
        bestFor:
          typeof raw.bestFor === 'string' && raw.bestFor.trim()
            ? raw.bestFor.trim().slice(0, 1000)
            : null,
        whatToExpect:
          typeof raw.whatToExpect === 'string' && raw.whatToExpect.trim()
            ? raw.whatToExpect.trim().slice(0, 1500)
            : null,
        vibeTags: toStringArray(raw.vibeTags),
        joinPlatform:
          typeof raw.joinPlatform === 'string' && raw.joinPlatform.trim()
            ? raw.joinPlatform.trim().toLowerCase().slice(0, 40)
            : 'website',
        communityLink:
          typeof raw.communityLink === 'string' && raw.communityLink.trim()
            ? raw.communityLink.trim().slice(0, 500)
            : typeof raw.primaryJoinUrl === 'string' && raw.primaryJoinUrl.trim()
              ? raw.primaryJoinUrl.trim().slice(0, 500)
              : null,
        websiteUrl:
          typeof raw.websiteUrl === 'string' && raw.websiteUrl.trim()
            ? raw.websiteUrl.trim().slice(0, 500)
            : null,
        instagramHandle:
          typeof raw.instagramHandle === 'string' && raw.instagramHandle.trim()
            ? raw.instagramHandle.trim().replace(/^@/, '').slice(0, 100)
            : null,
        stravaUrl:
          typeof raw.stravaUrl === 'string' && raw.stravaUrl.trim()
            ? raw.stravaUrl.trim().slice(0, 500)
            : null,
        telegramUrl:
          typeof raw.telegramUrl === 'string' && raw.telegramUrl.trim()
            ? raw.telegramUrl.trim().slice(0, 500)
            : null,
        whatsappUrl:
          typeof raw.whatsappUrl === 'string' && raw.whatsappUrl.trim()
            ? raw.whatsappUrl.trim().slice(0, 500)
            : null,
        sourceUrl:
          typeof raw.sourceUrl === 'string' && raw.sourceUrl.trim()
            ? raw.sourceUrl.trim().slice(0, 500)
            : null,
        sourceLabel:
          typeof raw.sourceLabel === 'string' && raw.sourceLabel.trim()
            ? raw.sourceLabel.trim().slice(0, 120)
            : 'Official page',
        coverImage:
          typeof raw.coverImage === 'string' && raw.coverImage.trim()
            ? raw.coverImage.trim().slice(0, 500)
            : null,
        isActive: toBoolean(raw.isActive, true),
        moderationStatus: 'LIVE' as const,
        isVerified: true,
        verificationStatus: 'VERIFIED' as const,
        lastVerifiedAt: new Date(),
      }

      await prisma.community.upsert({
        where: { slug },
        create: data,
        update: data,
      })
      imported += 1
    }

    revalidatePath('/')
    revalidatePath('/saved')

    return NextResponse.json({ ok: true, imported, errors })
  } catch (error) {
    console.error('[api/admin/import] POST error:', error)
    return NextResponse.json({ error: 'Bulk import failed.' }, { status: 500 })
  }
}
