export interface CurationEdit {
  title: string
  place: string
  note: string | null
  startTime: string | null
  endTime: string | null
  eventDate: string | null
  weekday: string | null
  sourceUrl: string | null
  approxTime: boolean
  pausedUntil: string | null
  verificationNote: string | null
}

export interface CurationSession extends CurationEdit {
  id: string
  communitySlug: string
  kind: 'ONE_OFF' | 'RECURRING' | 'CANCELLATION'
  status: 'DRAFT' | 'LIVE' | 'HELD' | 'ARCHIVED' | 'REJECTED'
  targetId: string | null
  hostedEventId: string | null
  reason: string | null
  createdBy: string
  hostName: string | null
  category: string | null
  confirmedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface ReviewFlag {
  code: string
  label: string
  detail: string
}

export interface CurationRun {
  id: string
  source: 'platforms' | 'telegram'
  status: 'RUNNING' | 'SUCCESS' | 'PARTIAL' | 'FAILED'
  dryRun: boolean
  startedAt: string
  finishedAt: string | null
  summary: Record<string, number> | null
}

export type ReviewAction = 'save' | 'approve' | 'hold' | 'reject' | 'reopen'
export interface QueueEntry {
  row: CurationSession
  target: CurationSession | null
  flags: ReviewFlag[]
  ready: boolean
  edited: boolean
}
export interface ReviewDecision {
  row: CurationSession
  action: 'approved' | 'rejected' | 'held'
  reviewedAt: string
  targetVersion: string | null
  canReopen: boolean
}
export interface CurationData {
  today: string
  queue: QueueEntry[]
  decisions: ReviewDecision[]
  runs: CurationRun[]
  importsUnavailable: boolean
  hostRules: { hostName: string; verdict: string; hostKey: string }[]
}
