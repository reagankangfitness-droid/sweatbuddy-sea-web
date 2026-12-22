// Reads every listed community's public Telegram channel and keeps /this-week in step with it:
// new announcements become sessions, edited posts update them, deleted or cancelled ones retire them.

import { createHash } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { sgToday } from '@/lib/weekly-sessions'
import { eventSignal } from './event-filter'
import { extractEvents, ExtractionRefused } from './extract-events'
import { mutableImport, planPublish, type ExistingSession } from './publish-plan'
import { fetchTelegramChannel, telegramHandleFromUrl, type TelegramPost } from './telegram-preview'

// Each extraction is a paid model call; a run never makes more than this many.
const MAX_EXTRACTIONS_PER_RUN = 20

export interface ChannelReport {
  communitySlug: string
  channel: string
  posts: number
  extracted: number
  created: number
  updated: number
  archived: number
  notes: string[]
  error?: string
}

export interface SyncReport {
  dryRun: boolean
  channels: ChannelReport[]
  extractions: number
  changed: boolean
}

const postKey = (post: TelegramPost) => `telegram:${post.channel.toLowerCase()}/${post.messageId}`
const hashPost = (post: TelegramPost) =>
  createHash('sha256').update(`${post.text}\n${post.photoUrls.length}`).digest('hex')

const SESSION_SELECT = {
  id: true,
  communitySlug: true,
  kind: true,
  status: true,
  weekday: true,
  eventDate: true,
  startTime: true,
  targetId: true,
  sourceUrl: true,
  createdBy: true,
} as const

export async function syncTelegramEvents(options: { dryRun?: boolean; now?: Date } = {}): Promise<SyncReport> {
  const dryRun = options.dryRun === true
  const now = options.now ?? new Date()
  const today = sgToday(now)
  const report: SyncReport = { dryRun, channels: [], extractions: 0, changed: false }

  const communities = await prisma.community.findMany({
    where: { isActive: true, moderationStatus: 'LIVE' },
    select: { slug: true, name: true, telegramUrl: true, communityLink: true, usualSchedule: true, meetingPoint: true },
  })

  for (const community of communities) {
    const channel = telegramHandleFromUrl(community.telegramUrl) ?? telegramHandleFromUrl(community.communityLink)
    if (!channel) continue
    const entry: ChannelReport = {
      communitySlug: community.slug,
      channel,
      posts: 0,
      extracted: 0,
      created: 0,
      updated: 0,
      archived: 0,
      notes: [],
    }
    report.channels.push(entry)

    try {
      const posts = await fetchTelegramChannel(channel)
      entry.posts = posts.length
      if (posts.length === 0) {
        entry.notes.push('No readable posts: this is a group or private chat, so it needs the listener account.')
        continue
      }

      const seen = await prisma.ingestedPost.findMany({ where: { source: 'telegram', channel: channel.toLowerCase() } })
      const seenByKey = new Map(seen.map((row) => [row.postKey, row]))

      // A post we published from that has vanished from inside the visible window was deleted by the organiser.
      const visible = new Set(posts.map((p) => p.messageId))
      const oldestVisible = posts[0].messageId
      for (const row of seen) {
        if (row.outcome !== 'PUBLISHED' || row.messageId < oldestVisible || visible.has(row.messageId)) continue
        const orphaned = await prisma.directorySession.findMany({
          where: { sourceUrl: row.postUrl, ...mutableImport, eventDate: { gte: today } },
          select: { id: true },
        })
        entry.notes.push(`${row.postUrl} was deleted; retiring ${orphaned.length} session(s)`)
        entry.archived += orphaned.length
        if (dryRun) continue
        await prisma.directorySession.updateMany({ where: { id: { in: orphaned.map((s) => s.id) }, ...mutableImport }, data: { status: 'ARCHIVED' } })
        await prisma.ingestedPost.update({ where: { id: row.id }, data: { outcome: 'DELETED' } })
        if (orphaned.length) report.changed = true
      }

      for (const post of posts) {
        const key = postKey(post)
        const contentHash = hashPost(post)
        const previous = seenByKey.get(key)
        if (previous && previous.contentHash === contentHash && previous.outcome !== 'ERROR') continue

        const record = async (outcome: string, detail: string | null) => {
          if (dryRun) return
          const data = { contentHash, outcome, detail, postedAt: new Date(post.postedAt) }
          await prisma.ingestedPost.upsert({
            where: { postKey: key },
            update: data,
            create: {
              ...data,
              postKey: key,
              source: 'telegram',
              channel: channel.toLowerCase(),
              messageId: post.messageId,
              communitySlug: community.slug,
              postUrl: post.url,
            },
          })
        }

        const signal = eventSignal(post, now)
        // An edited post that used to carry events is re-read even if the edit removed every date.
        if (!signal && previous?.outcome !== 'PUBLISHED') {
          await record('SKIPPED', null)
          continue
        }
        if (report.extractions >= MAX_EXTRACTIONS_PER_RUN) {
          entry.notes.push('Reached the per-run reading limit; the rest are picked up next run.')
          break
        }

        try {
          report.extractions += 1
          entry.extracted += 1
          const extraction = await extractEvents({
            communityName: community.name,
            usualSchedule: community.usualSchedule,
            meetingPoint: community.meetingPoint,
            postedAt: post.postedAt,
            text: post.text,
            photoUrls: post.photoUrls,
          })

          const existing: ExistingSession[] = await prisma.directorySession.findMany({
            where: { communitySlug: community.slug },
            select: SESSION_SELECT,
          })
          const plan = planPublish({
            communitySlug: community.slug,
            postUrl: post.url,
            events: extraction.events,
            cancellations: extraction.cancellations,
            existing,
            today,
          })

          for (const draft of plan.create) entry.notes.push(`+ ${draft.kind === 'CANCELLATION' ? 'cancel' : draft.status.toLowerCase()} ${draft.eventDate} ${draft.startTime ?? ''} ${draft.title} (${post.url})`)
          for (const change of plan.update) entry.notes.push(`~ ${change.data.eventDate} ${change.data.startTime ?? ''} ${change.data.title} (${post.url})`)
          for (const reason of plan.skipped) entry.notes.push(`- ${reason} (${post.url})`)
          entry.created += plan.create.length
          entry.updated += plan.update.length
          entry.archived += plan.archive.length

          if (!dryRun) {
            const confirmedAt = new Date()
            await prisma.$transaction([
              ...plan.create.map((draft) =>
                prisma.directorySession.create({
                  data: { ...draft, createdBy: 'agent', confirmedAt: draft.status === 'LIVE' ? confirmedAt : null },
                }),
              ),
              ...plan.update.map((change) =>
                prisma.directorySession.updateMany({
                  where: { id: change.id, ...mutableImport },
                  data: { ...change.data, confirmedAt: change.data.status === 'LIVE' ? confirmedAt : null },
                }),
              ),
              prisma.directorySession.updateMany({ where: { id: { in: plan.archive }, ...mutableImport }, data: { status: 'ARCHIVED' } }),
            ])
          }
          const wrote = plan.create.length + plan.update.length + plan.archive.length
          if (wrote && !dryRun) report.changed = true

          const outcome = plan.create.length + plan.update.length > 0 ? 'PUBLISHED' : plan.skipped.length ? 'REVIEW' : 'NO_EVENT'
          await record(outcome, plan.skipped.join('; ') || null)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          entry.notes.push(`! ${post.url}: ${message}`)
          // A refusal will not change on retry; anything else is retried next run.
          await record(error instanceof ExtractionRefused ? 'NO_EVENT' : 'ERROR', message.slice(0, 500))
        }
      }
    } catch (error) {
      entry.error = error instanceof Error ? error.message : String(error)
    }
  }

  return report
}
