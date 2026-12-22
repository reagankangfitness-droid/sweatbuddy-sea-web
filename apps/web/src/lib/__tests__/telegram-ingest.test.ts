import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { eventSignal } from '../ingest/event-filter'
import { planPublish, weekdayOf, type ExistingSession } from '../ingest/publish-plan'
import { parseTelegramPreview, telegramHandleFromUrl } from '../ingest/telegram-preview'
import type { ExtractedEvent } from '../ingest/extract-events'

const html = fs.readFileSync(path.resolve(__dirname, 'fixtures/telegram-preview.html'), 'utf8')
const posts = parseTelegramPreview(html)
const byId = (id: number) => posts.find((p) => p.messageId === id)!
const NOW = new Date('2026-12-10T04:00:00Z')

describe('telegram preview parser', () => {
  it('reads real posts and drops service notices', () => {
    expect(posts.map((p) => `${p.channel}/${p.messageId}`)).toEqual([
      'easypacerunclub/414',
      'UrbanMilers/468',
      'runalonerunningclub/579',
    ])
  })

  it('extracts text, link targets, photos and the post time', () => {
    const party = byId(468)
    expect(party.url).toBe('https://t.me/UrbanMilers/468')
    expect(party.postedAt).toBe('2026-12-08T10:09:03.000Z')
    expect(party.text).toContain('12 December 2026 (Saturday)')
    expect(party.text).toContain('5:30pm till late')
    expect(party.text).toMatch(/Sign up HERE \(https?:\/\/[^)]+\)/)
    expect(party.photoUrls).toHaveLength(1)
    expect(party.edited).toBe(false)
  })

  it('flags edits and takes the post body, not the quoted reply', () => {
    expect(byId(414).edited).toBe(true)
    expect(byId(414).text).toContain('tonight, 7pm at A Bar Called Bar')
    // 579 is a short reply; the long quoted announcement above it must not leak in.
    expect(byId(579).text).toBe('Yo gang, see yall tonight💥')
  })

  it('only accepts public handles', () => {
    expect(telegramHandleFromUrl('https://t.me/urbanmilers')).toBe('urbanmilers')
    expect(telegramHandleFromUrl('t.me/s/runwithffrc?before=10')).toBe('runwithffrc')
    expect(telegramHandleFromUrl('https://t.me/+YJFMhwLdFrMxMGY1')).toBeNull()
    expect(telegramHandleFromUrl('https://t.me/joinchat/abc')).toBeNull()
    expect(telegramHandleFromUrl('https://www.instagram.com/urbanmilers/')).toBeNull()
  })
})

describe('event filter', () => {
  const post = (text: string, photos = 0, postedAt = '2026-12-09T02:00:00Z') => ({
    text,
    photoUrls: Array.from({ length: photos }, (_, i) => `https://cdn.example/${i}.jpg`),
    postedAt,
  })

  it('passes announcements and changes', () => {
    expect(eventSignal(byId(468), NOW)).toBe('date+time')
    expect(eventSignal(byId(414), NOW)).toBe('date+time')
    expect(eventSignal(post('Wet weather, Saturday run is cancelled'), NOW)).toBe('change')
    expect(eventSignal(post('', 1), NOW)).toBe('flyer')
  })

  it('skips chatter, albums and old posts', () => {
    expect(eventSignal(post('All the best to everyone racing! You’ve got this 💪'), NOW)).toBeNull()
    expect(eventSignal(post('MEDAL PORTRAITS FOR DAYSSS', 6), NOW)).toBeNull()
    expect(eventSignal(post('Run this Sat 7am at Marina Barrage', 0, '2026-11-01T02:00:00Z'), NOW)).toBeNull()
  })
})

describe('publish plan', () => {
  const URL = 'https://t.me/UrbanMilers/468'
  const event = (over: Partial<ExtractedEvent> = {}): ExtractedEvent => ({
    title: 'Year-End Party',
    eventDate: '2026-12-12',
    startTime: '17:30',
    endTime: null,
    place: '',
    note: null,
    signupUrl: 'https://example.com/signup',
    confidence: 'high',
    ...over,
  })
  const row = (over: Partial<ExistingSession> = {}): ExistingSession => ({
    id: 'row1',
    communitySlug: 'urban-milers',
    kind: 'ONE_OFF',
    status: 'LIVE',
    weekday: null,
    eventDate: '2026-12-12',
    startTime: '17:30',
    targetId: null,
    sourceUrl: URL,
    createdBy: 'agent',
    ...over,
  })
  const plan = (events: ExtractedEvent[], existing: ExistingSession[] = [], cancellations = [] as { eventDate: string; startTime: string | null; reason: string }[]) =>
    planPublish({ communitySlug: 'urban-milers', postUrl: URL, events, cancellations, existing, today: '2026-12-10' })

  it('publishes a clear event live with its source and sign-up link', () => {
    const result = plan([event()])
    expect(result.create).toHaveLength(1)
    expect(result.create[0]).toMatchObject({ kind: 'ONE_OFF', status: 'LIVE', eventDate: '2026-12-12', startTime: '17:30', sourceUrl: URL })
    expect(result.create[0].note).toBe('Sign up: https://example.com/signup')
  })

  it('holds unsure readings as drafts and never guesses a start time', () => {
    expect(plan([event({ confidence: 'low' })]).create[0].status).toBe('DRAFT')
    const noTime = plan([event({ startTime: null })])
    expect(noTime.create).toHaveLength(0)
    expect(noTime.skipped[0]).toContain('no start time')
  })

  it('ignores past events', () => {
    expect(plan([event({ eventDate: '2026-12-05' })]).create).toHaveLength(0)
  })

  it('holds a title conflict as a draft even with high confidence', () => {
    const conflict = event({ title: 'SGCHILLS 5PM - 7PM', startTime: '19:00' })
    const first = plan([conflict])
    expect(first.create).toMatchObject([{ status: 'DRAFT', targetId: null }])
    expect(first.create[0].reason).toContain('start time')
    const repeated = plan([conflict], [row({ ...first.create[0] })])
    expect(repeated.create).toEqual([])
    expect(repeated.update).toMatchObject([{ id: 'row1', data: { status: 'DRAFT' } }])
  })

  it.each(['17:30', '19:00'])('links a conflicting edit at %s once and leaves the live row alone', (startTime) => {
    const conflict = event({ title: 'Evening run 5pm', startTime })
    const first = plan([conflict], [row()])
    expect(first).toMatchObject({ create: [{ status: 'DRAFT', targetId: 'row1' }], update: [], archive: [] })
    expect(plan([conflict, conflict], [row()]).create).toEqual(first.create)
    const pending = row({ ...first.create[0], id: 'proposal' })
    const again = plan([conflict], [pending, row()])
    expect(again).toMatchObject({ create: [], update: [], archive: [] })
    expect(plan([], [row(), pending]).archive).toEqual(['row1', 'proposal'])
  })

  it.each(['HELD', 'REJECTED', 'DRAFT', 'LIVE'])('respects a curator’s %s decision even if the time changes', (status) => {
    const reviewed = row({ status, createdBy: 'curator' })
    for (const startTime of ['17:30', '18:15']) {
      expect(plan([event({ startTime })], [reviewed])).toMatchObject({ create: [], update: [], archive: [] })
    }
    expect(plan([], [reviewed]).archive).toEqual([])
  })

  it('keeps a held revision intact while updating other events from the same post', () => {
    const held = row({ id: 'proposal', status: 'HELD', createdBy: 'curator', targetId: 'row1', startTime: '18:00' })
    const other = row({ id: 'other', startTime: '20:00' })
    const result = plan([event({ startTime: '18:00' }), event({ startTime: '20:00' })], [row(), held, other])
    expect(result).toMatchObject({ create: [], update: [{ id: 'other' }], archive: [] })
  })

  it('leaves a live slot in place when one of several events moves to a conflicting time', () => {
    const conflict = event({ startTime: '19:00', title: 'Social run at 5pm' })
    const other = row({ id: 'other', startTime: '20:00' })
    const result = plan([conflict, event({ startTime: '20:00' })], [row(), other])
    expect(result).toMatchObject({
      create: [{ status: 'DRAFT', targetId: 'row1' }],
      update: [{ id: 'other' }],
      archive: [],
    })
  })

  it('does not pick an arbitrary original or retire live slots on ambiguous time conflicts', () => {
    const conflict = event({ startTime: '19:00', title: 'Social run at 5pm' })
    const other = row({ id: 'other', startTime: '20:00' })
    const result = plan([conflict], [row(), other])
    expect(result).toMatchObject({ create: [{ status: 'DRAFT', targetId: null }], update: [], archive: [] })
  })

  it('is idempotent: the same post updates its own row instead of duplicating', () => {
    const result = plan([event()], [row()])
    expect(result.create).toHaveLength(0)
    expect(result.update.map((u) => u.id)).toEqual(['row1'])
  })

  it('follows an edit that moves the time, and retires events the post dropped', () => {
    const moved = plan([event({ startTime: '18:00' })], [row()])
    expect(moved.update[0]).toMatchObject({ id: 'row1', data: { startTime: '18:00', status: 'LIVE' } })
    expect(moved.archive).toEqual([])
    expect(plan([], [row()]).archive).toEqual(['row1'])
  })

  it('does not double-list a slot an admin already has, or re-add one an admin rejected', () => {
    const admin = row({ id: 'admin1', createdBy: 'admin', sourceUrl: null })
    expect(plan([event()], [admin]).create).toHaveLength(0)
    const rejected = row({ id: 'rej', status: 'REJECTED', sourceUrl: 'https://t.me/UrbanMilers/400' })
    expect(plan([event()], [rejected]).create).toHaveLength(0)
  })

  it('does not double-list the regular weekly session', () => {
    expect(weekdayOf('2026-12-16')).toBe('wed')
    const weekly = row({ id: 'wk', kind: 'RECURRING', weekday: 'wed', eventDate: null, startTime: '19:00', createdBy: 'seed', sourceUrl: null })
    const result = plan([event({ title: 'CBD Run', eventDate: '2026-12-16', startTime: '19:00' })], [weekly])
    expect(result.create).toHaveLength(0)
    expect(result.skipped[0]).toContain('weekly')
  })

  it('turns a cancellation into a cancellation row for the weekly session, once', () => {
    const weekly = row({ id: 'wk', kind: 'RECURRING', weekday: 'wed', eventDate: null, startTime: '19:00', createdBy: 'seed', sourceUrl: null })
    const off = [{ eventDate: '2026-12-16', startTime: null, reason: 'Year-end break' }]
    const first = plan([], [weekly], off)
    expect(first.create[0]).toMatchObject({ kind: 'CANCELLATION', targetId: 'wk', eventDate: '2026-12-16', status: 'LIVE' })
    const existingCancel = row({ id: 'c1', kind: 'CANCELLATION', targetId: 'wk', eventDate: '2026-12-16', startTime: '19:00' })
    expect(plan([], [weekly, existingCancel], off).create).toHaveLength(0)
  })

  it('retires an agent-published one-off when a later post cancels it', () => {
    const other = row({ id: 'o1', sourceUrl: 'https://t.me/UrbanMilers/460' })
    const result = plan([], [other], [{ eventDate: '2026-12-12', startTime: null, reason: 'Venue fell through' }])
    expect(result.archive).toEqual(['o1'])
  })
})
