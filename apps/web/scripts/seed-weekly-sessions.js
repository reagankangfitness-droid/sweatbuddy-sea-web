#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports */
// Seeds directory_sessions from src/data/weekly-sessions.seed.json.
// Create-only with deterministic ids: safe to re-run, never overwrites edits made in /admin.
const fs = require('node:fs')
const path = require('node:path')
const { PrismaClient } = require('@prisma/client')

for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.join(__dirname, '..', envFile)
  if (!fs.existsSync(fullPath)) continue
  for (const line of fs.readFileSync(fullPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
    if (!match || process.env[match[1]]) continue
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2')
  }
}

const prisma = new PrismaClient()
const CONFIRMED = new Date('2026-12-09T00:00:00.000Z')

async function main() {
  const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/data/weekly-sessions.seed.json'), 'utf8'))
  let created = 0
  for (const s of seed) {
    const id = `seed-${s.slug}-${s.day}-${s.start.replace(':', '')}`.slice(0, 40)
    const exists = await prisma.directorySession.findUnique({ where: { id }, select: { id: true } })
    if (exists) continue
    await prisma.directorySession.create({
      data: {
        id,
        communitySlug: s.slug,
        kind: 'RECURRING',
        status: 'LIVE',
        weekday: s.day,
        startTime: s.start,
        endTime: s.end ?? null,
        title: s.title,
        place: s.place,
        note: s.note ?? null,
        approxTime: Boolean(s.approxTime),
        createdBy: 'seed',
        confirmedAt: CONFIRMED,
      },
    })
    created++
  }
  const live = await prisma.directorySession.count({ where: { status: 'LIVE' } })
  console.log(`Created ${created} sessions (${seed.length - created} already existed). LIVE sessions: ${live}.`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
