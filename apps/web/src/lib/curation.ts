import { Prisma, type DirectorySession, type CurationReview } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { parseSessionInput } from './session-store'
import { sgToday } from './weekly-sessions'
import { reviewSession, safeSourceUrl } from './curation-checks'
import { getCurationImportHistory } from './curation-imports'
import { hostRuleKey } from './ingest/curation-bar'
import type { CurationSession, CurationData, QueueEntry, ReviewDecision } from './curation-types'

const editSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    place: z.string().trim().max(300),
    note: z.string().trim().max(300).nullable(),
    weekday: z.string().length(3).nullable(),
    startTime: z.string().length(5).nullable(),
    endTime: z.string().length(5).nullable(),
    eventDate: z.iso.date().nullable(),
    pausedUntil: z.iso.date().nullable(),
    approxTime: z.boolean(),
    sourceUrl: z
      .string()
      .trim()
      .max(500)
      .refine((v) => !!safeSourceUrl(v))
      .nullable(),
    verificationNote: z.string().trim().max(500).nullable(),
  })
  .strict()
const requestSchema = z
  .object({
    id: z.string().min(1).max(100),
    version: z.string(),
    targetVersion: z.string().nullable(),
    action: z.enum(['approve', 'hold', 'reject', 'save', 'reopen']),
    changes: editSchema.optional(),
  })
  .strict()
export class ReviewError extends Error {
  constructor(
    message: string,
    readonly status = 409,
  ) {
    super(message)
  }
}
const conflict = 'This listing changed. Refresh the queue before deciding.'
const hard = new Set([
  'target',
  'time_conflict',
  'past_event',
  'invalid_date',
  'missing_time',
  'missing_place',
  'unsafe_url',
  'target_changed',
  'duplicate',
])
const iso = (d?: Date | null) => d?.toISOString() ?? null
const matches = (s: DirectorySession, r?: CurationReview | null) =>
  !!r && +r.sessionVersion === +s.updatedAt

function serialize(s: DirectorySession, r?: CurationReview | null): CurationSession {
  return {
    ...s,
    kind: s.kind as CurationSession['kind'],
    status: s.status as CurationSession['status'],
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
    confirmedAt: iso(s.confirmedAt),
    verificationNote: matches(s, r) ? (r?.verificationNote ?? null) : null,
  }
}

// Reuse the same checks in the inbox and inside the decision transaction.
export function assess(
  row: CurationSession,
  live: CurationSession[],
  today: string,
  review?: CurationReview | null,
): QueueEntry {
  const target = row.status === 'DRAFT' ? (live.find((x) => x.id === row.targetId) ?? null) : null
  const flags = reviewSession(row, { today, live })
  if (row.sourceUrl && !safeSourceUrl(row.sourceUrl))
    flags.push({
      code: 'unsafe_url',
      label: 'Invalid link',
      detail: 'Remove or replace this link before publishing.',
    })
  if (target && review?.targetVersion && iso(review.targetVersion) !== target.updatedAt) {
    flags.unshift({
      code: 'target_changed',
      label: 'Original changed',
      detail:
        'Compare the current listing with this draft and save again to acknowledge the change.',
    })
  }
  if (
    (review?.action === 'NEEDS_CHECK' || review?.action === 'REOPENED' || row.verificationNote) &&
    !flags.length
  )
    flags.push({
      code: 'verification',
      label: row.verificationNote ? 'Source confirmation' : 'Confirmation needed',
      detail: 'Confirm the details with a dated note before approving this draft.',
    })
  const checked = row.verificationNote?.startsWith(today + ' · ')
  const ready =
    row.status === 'DRAFT' && !flags.some((f) => hard.has(f.code)) && (!flags.length || !!checked)
  return { row, target, flags, ready, edited: !!review && review.action !== 'REOPENED' }
}
const decisionStatus = { APPROVED: 'LIVE', HELD: 'HELD', REJECTED: 'REJECTED' } as const
function isDecision(value: string): value is keyof typeof decisionStatus {
  return Object.hasOwn(decisionStatus, value)
}
function activeWhere(today: string) {
  return {
    status: 'LIVE',
    hostedEventId: null,
    OR: [{ kind: 'RECURRING' }, { eventDate: { gte: today } }],
  }
}

export async function getCurationData(): Promise<CurationData> {
  const today = sgToday()
  const [reviews, active, imports, hostRules] = await Promise.all([
    prisma.curationReview.findMany({ orderBy: { reviewedAt: 'desc' } }),
    prisma.directorySession.findMany({
      where: { OR: [activeWhere(today), { status: 'DRAFT', hostedEventId: null }] },
      orderBy: [{ eventDate: 'asc' }, { updatedAt: 'desc' }],
    }),
    getCurationImportHistory().catch(() => null),
    prisma.ingestHostRule.findMany({ select: { hostKey: true, hostName: true, verdict: true } }),
  ])
  const reviewById = new Map(reviews.map((r) => [r.sessionId, r]))
  const index = new Map(active.map((s) => [s.id, s]))
  const recent = reviews.filter((r) => isDecision(r.action))
  const ids = recent.filter((r) => !index.has(r.sessionId)).map((r) => r.sessionId)
  if (ids.length)
    for (const s of await prisma.directorySession.findMany({
      where: { id: { in: ids }, hostedEventId: null },
    }))
      index.set(s.id, s)
  const decisions: ReviewDecision[] = []
  const suppressed = new Set<string>()
  const live = active.filter((s) => s.status === 'LIVE').map((s) => serialize(s))
  for (const s of active)
    if (s.status === 'DRAFT' && s.targetId && s.kind !== 'CANCELLATION') suppressed.add(s.targetId)
  for (const r of recent) {
    const s = index.get(r.sessionId)
    if (!s || !isDecision(r.action) || s.status !== decisionStatus[r.action]) continue
    if (
      s.targetId &&
      s.kind !== 'CANCELLATION' &&
      (r.action === 'HELD' ||
        (iso(index.get(s.targetId)?.updatedAt) === iso(r.targetVersion) &&
          Date.now() - r.reviewedAt.getTime() < 7 * 86400000))
    )
      suppressed.add(s.targetId)
    decisions.push({
      row: serialize(s, r),
      action: r.action.toLowerCase() as ReviewDecision['action'],
      reviewedAt: r.reviewedAt.toISOString(),
      targetVersion: iso(r.targetVersion),
      canReopen: matches(s, r),
    })
  }
  const blocked = new Set(hostRules.filter((r) => r.verdict === 'BLOCKED').map((r) => r.hostKey))
  const queue: QueueEntry[] = []
  for (const s of active) {
    const r = reviewById.get(s.id)
    const entry = assess(serialize(s, r), live, today, matches(s, r) ? r : null)
    if (s.status === 'LIVE') {
      if (s.kind === 'CANCELLATION' || suppressed.has(s.id) || !entry.flags.length) continue
      if (matches(s, r) && r && Date.now() - r.reviewedAt.getTime() < 7 * 86400000) continue
      if (s.pausedUntil && Date.parse(s.pausedUntil) > Date.parse(today) + 6 * 86400000) continue
    }
    if (
      s.status === 'DRAFT' &&
      s.communitySlug === 'unlisted' &&
      s.hostName &&
      blocked.has(hostRuleKey(s.hostName))
    ) {
      entry.ready = false
      entry.flags.unshift({
        code: 'blocked',
        label: 'Blocked organiser',
        detail: 'To review this organiser again, remove the block in Live schedule.',
      })
    }
    queue.push(entry)
  }
  const priority = (entry: QueueEntry) =>
    entry.flags.some((f) => f.code === 'time_conflict')
      ? 0
      : entry.row.status === 'DRAFT'
        ? 1
        : entry.flags.some((f) => f.code === 'holiday')
          ? 2
          : 3
  queue.sort((a, b) => priority(a) - priority(b))
  return {
    queue,
    decisions,
    runs: imports ?? [],
    importsUnavailable: imports === null,
    today,
    hostRules,
  }
}

type Tx = Prisma.TransactionClient
async function moveCancellations(tx: Tx, from: DirectorySession, to: DirectorySession) {
  if (from.kind !== 'RECURRING') return
  const where = {
    kind: 'CANCELLATION',
    targetId: from.id,
    status: { in: ['LIVE', 'DRAFT', 'HELD'] },
    eventDate: { gte: sgToday() },
  }
  if (from.weekday !== to.weekday && (await tx.directorySession.count({ where })))
    throw new ReviewError(
      'Review pending cancellations before moving this weekly session to another day.',
    )
  await tx.directorySession.updateMany({ where, data: { targetId: to.id } })
}
async function record(
  tx: Tx,
  s: DirectorySession,
  action: string,
  verificationNote: string | null,
  targetVersion: Date | null,
) {
  const data = { action, verificationNote, sessionVersion: s.updatedAt, targetVersion }
  await tx.curationReview.upsert({
    where: { sessionId: s.id },
    create: { sessionId: s.id, ...data },
    update: data,
  })
  return { id: s.id, action }
}

async function change(tx: Tx, cmd: z.infer<typeof requestSchema>) {
  const today = sgToday()
  const s = await tx.directorySession.findUnique({ where: { id: cmd.id } })
  if (!s || s.hostedEventId) throw new ReviewError('Directory listing not found.', 404)
  if (iso(s.updatedAt) !== cmd.version) throw new ReviewError(conflict)
  const r = await tx.curationReview.findUnique({ where: { sessionId: s.id } })
  const target = s.targetId
    ? await tx.directorySession.findUnique({ where: { id: s.targetId } })
    : null
  const liveRow = s.status === 'LIVE'
  const replace = !!s.targetId && s.kind !== 'CANCELLATION'
  const where = { id: s.id, updatedAt: s.updatedAt, status: s.status }
  if (cmd.action === 'reopen') {
    if (!r || !isDecision(r.action) || !matches(s, r) || decisionStatus[r.action] !== s.status)
      throw new ReviewError(conflict)
    if (r.action === 'APPROVED') {
      if (
        await tx.directorySession.count({
          where: {
            targetId: s.id,
            kind: { not: 'CANCELLATION' },
            status: { in: ['LIVE', 'DRAFT', 'HELD'] },
          },
        })
      )
        throw new ReviewError('A later update depends on this listing. Review that update first.')
      if (replace) {
        if (
          !target ||
          target.hostedEventId ||
          target.status !== 'ARCHIVED' ||
          iso(target.updatedAt) !== iso(r.targetVersion)
        )
          throw new ReviewError(conflict)
        await moveCancellations(tx, s, target)
        const restored = await tx.directorySession.update({
          where: { id: target.id, updatedAt: target.updatedAt },
          data: { status: 'LIVE' },
        })
        target.updatedAt = restored.updatedAt
      } else if (
        s.kind === 'RECURRING' &&
        (await tx.directorySession.count({
          where: { targetId: s.id, status: { in: ['LIVE', 'DRAFT', 'HELD'] } },
        }))
      ) {
        throw new ReviewError('A cancellation depends on this session. Review it first.')
      }
    }
    const draft = await tx.directorySession.update({
      where,
      data: { status: 'DRAFT', confirmedAt: null },
    })
    return record(
      tx,
      draft,
      'REOPENED',
      null,
      r.action === 'APPROVED' ? (target?.updatedAt ?? null) : r.targetVersion,
    )
  }
  if (!liveRow && s.status !== 'DRAFT') throw new ReviewError(conflict)
  const live = (await tx.directorySession.findMany({ where: activeWhere(today) })).map((row) =>
    serialize(row),
  )
  const entry = assess(serialize(s, r), live, today, matches(s, r) ? r : null)
  if (liveRow) {
    if (s.kind === 'CANCELLATION' || !live.some((x) => x.id === s.id) || cmd.action === 'approve')
      throw new ReviewError('Live listings must be edited as a separate draft.')
    if (
      await tx.directorySession.findFirst({
        where: { targetId: s.id, kind: { not: 'CANCELLATION' }, status: { in: ['DRAFT', 'HELD'] } },
      })
    )
      throw new ReviewError('A draft for this listing already exists. Refresh the queue.')
  } else if (cmd.targetVersion !== (entry.target?.updatedAt ?? null))
    throw new ReviewError(conflict)
  if (cmd.action === 'approve') {
    if (!entry.ready)
      throw new ReviewError(
        'Resolve the outstanding checks first. Refresh the queue to see current evidence.',
      )
    if (s.communitySlug === 'unlisted') {
      if (!s.hostName || !s.category)
        throw new ReviewError('The organiser and category must be known.')
      const rule = await tx.ingestHostRule.findUnique({
        where: { hostKey: hostRuleKey(s.hostName) },
      })
      if (rule?.verdict === 'BLOCKED')
        throw new ReviewError('This organiser is blocked. Review the host decision first.')
    } else if (
      !(await tx.community.findFirst({
        where: { slug: s.communitySlug, isActive: true, moderationStatus: 'LIVE' },
        select: { id: true },
      }))
    ) {
      throw new ReviewError('This community is no longer listed.')
    }
    let targetVersion = target?.updatedAt ?? null
    if (replace) {
      if (!target || target.status !== 'LIVE' || target.hostedEventId || !entry.target)
        throw new ReviewError(conflict)
      await moveCancellations(tx, target, s)
      const previous = await tx.directorySession.update({
        where: { id: target.id, updatedAt: target.updatedAt },
        data: { status: 'ARCHIVED' },
      })
      targetVersion = previous.updatedAt
    }
    const approved = await tx.directorySession.update({
      where,
      data: { status: 'LIVE', createdBy: 'curator', confirmedAt: new Date() },
    })
    return record(tx, approved, 'APPROVED', entry.row.verificationNote, targetVersion)
  }
  const changes = cmd.changes
  if (cmd.action === 'save' && !changes) throw new ReviewError('Enter a draft to save.', 400)
  if (
    changes?.verificationNote &&
    !new RegExp('^' + today + ' · .+').test(changes.verificationNote)
  )
    throw new ReviewError('Use a current, dated confirmation note.', 400)
  const { verificationNote, ...fields } = changes ?? { verificationNote: null }
  const parsed = parseSessionInput({ ...s, ...fields })
  if ('error' in parsed && cmd.action === 'save') throw new ReviewError(parsed.error, 400)
  if (changes && s.kind === 'CANCELLATION' && changes.eventDate !== s.eventDate)
    throw new ReviewError('A cancellation only applies to its original date.', 400)
  const status = cmd.action === 'hold' ? 'HELD' : cmd.action === 'reject' ? 'REJECTED' : 'DRAFT'
  const patch = {
    ...(cmd.action === 'save' && 'data' in parsed ? parsed.data : {}),
    status,
    createdBy: 'curator',
    confirmedAt: null,
  }
  let saved: DirectorySession
  if (liveRow) {
    const { id, updatedAt: _updated, createdAt: _created, ...base } = s
    saved = await tx.directorySession.create({
      data: {
        ...base,
        ...patch,
        targetId: id,
        reason:
          'Proposed correction to a live listing. ' + entry.flags.map((f) => f.detail).join(' '),
      },
    })
  } else saved = await tx.directorySession.update({ where, data: patch })
  const action =
    cmd.action === 'hold'
      ? 'HELD'
      : cmd.action === 'reject'
        ? 'REJECTED'
        : !verificationNote && (entry.flags.length > 0 || entry.row.verificationNote)
          ? 'NEEDS_CHECK'
          : 'EDITED'
  return record(
    tx,
    saved,
    action,
    cmd.action === 'save' ? verificationNote : entry.row.verificationNote,
    liveRow ? s.updatedAt : entry.target ? (target?.updatedAt ?? null) : null,
  )
}
export async function changeCuration(input: unknown) {
  const cmd = requestSchema.safeParse(input)
  if (!cmd.success || (cmd.data.action !== 'save' && cmd.data.changes !== undefined))
    throw new ReviewError('Check the dates, fields and source URL and try again.', 400)
  try {
    return await prisma.$transaction((tx) => change(tx, cmd.data), {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    })
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      ['P2025', 'P2034', 'P2002'].includes(err.code)
    )
      throw new ReviewError(conflict)
    throw err
  }
}
