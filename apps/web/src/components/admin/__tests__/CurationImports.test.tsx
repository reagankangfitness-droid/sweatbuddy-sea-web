import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CurationImports, importAlert } from '../CurationImports'
import type { CurationRun } from '@/lib/curation-types'

const now = '2026-12-22T02:00:00Z'
const current: CurationRun = {
  id: 'today',
  source: 'telegram',
  startedAt: '2026-12-21T22:31:00Z',
  finishedAt: '2026-12-21T22:32:00Z',
  dryRun: false,
  status: 'SUCCESS',
  summary: { sources: 3, posts: 12, extractions: 4, created: 2, updated: 1, retired: 1 },
}
const old: CurationRun = {
  ...current,
  id: 'before',
  startedAt: '2026-12-20T22:31:00Z',
  finishedAt: '2026-12-20T22:32:00Z',
  status: 'FAILED',
  summary: null,
}

describe('Import history in Singapore time', () => {
  let node: HTMLDivElement
  let root: Root
  const onReview = vi.fn()
  async function render(runs: CurationRun[], unavailable = false) {
    await act(async () =>
      root.render(<CurationImports runs={runs} onReview={onReview} unavailable={unavailable} />),
    )
  }
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(now))
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    node = document.createElement('div')
    document.body.append(node)
    root = createRoot(node)
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    node.remove()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })
  it('handles incomplete run counts without displaying undefined values', async () => {
    await render([{ ...current, summary: { sources: 3, posts: 10 } }])
    expect(node.textContent).toContain('Only a partial report')
    expect(node.textContent).not.toContain('undefined')
  })

  it('does not report failed imports when there is no history or the monitor is unavailable', async () => {
    expect(importAlert([], false)).toBeNull()
    await render([])
    expect(node.textContent).toContain('No runs recorded yet')
    expect(node.textContent).not.toContain('failed')
    expect(importAlert([], true)).toContain('unavailable')
    await render([], true)
    expect(node.querySelector('[role=alert]')?.textContent).toContain('unavailable')
    expect(node.textContent).not.toContain('No runs recorded yet')
  })
  it('shows the latest real daily result and lets the admin inspect older attempts', async () => {
    await render([old, current])
    expect(importAlert([old, current], false)).toBeNull()
    expect(node.textContent).toContain('1 of 2 passed')
    expect(node.textContent).toContain('Telegram · 22 Dec')
    expect(node.textContent).toContain('06:31')
    expect(node.textContent).toContain('12 posts')
    const failed = node.querySelector<HTMLButtonElement>('[aria-label="Telegram, 21 Dec, Failed"]')!
    await act(async () => failed.click())
    expect(node.textContent).toContain('Telegram · 21 Dec')
    expect(node.textContent).toContain('No report was returned')
    await act(async () => node.querySelector<HTMLButtonElement>('button')!.click())
    expect(onReview).toHaveBeenCalledOnce()
  })
  it('does not hide a failed import behind a newer rehearsal', async () => {
    const rehearsal = {
      ...current,
      id: 'preview',
      dryRun: true,
      startedAt: '2026-12-22T00:00:00Z',
      finishedAt: '2026-12-22T00:00:02Z',
    }
    const failed = { ...current, status: 'FAILED' as const, summary: null }
    expect(importAlert([rehearsal, failed], false)).toBe('Telegram import failed')
    await render([rehearsal, failed])
    expect(node.textContent).toContain('0 of 1 passed')
    expect(node.textContent).toContain('Dry run, no listings changed')
    expect(node.textContent).toContain('Failed')
    expect(importAlert([rehearsal], false)).toContain('dry run')
  })
  it('distinguishes a missing run, an incomplete run and a stale start, allowing scheduler jitter', () => {
    const waiting = { ...old, status: 'SUCCESS' as const }
    vi.setSystemTime(new Date('2026-12-21T22:46:00Z'))
    expect(importAlert([waiting], false)).toBeNull()
    vi.setSystemTime(new Date('2026-12-21T22:55:00Z'))
    expect(importAlert([waiting], false)).toBe('Telegram run missing')
    expect(importAlert([{ ...current, status: 'PARTIAL' }], false)).toContain('incomplete')
    expect(importAlert([{ ...current, status: 'RUNNING', finishedAt: null }], false)).toContain(
      'unfinished',
    )
    expect(
      importAlert(
        [{ ...current, status: 'RUNNING', startedAt: '2026-12-21T22:52:00Z', finishedAt: null }],
        false,
      ),
    ).toBeNull()
  })
})
