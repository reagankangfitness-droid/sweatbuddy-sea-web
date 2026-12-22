import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CurationSession } from '@/lib/curation-types'
import { CurationEditor } from '../CurationEditor'

const session: CurationSession = {
  id: 's1',
  communitySlug: 'unlisted',
  hostName: 'Weekend Racquets',
  category: 'racquet-sports',
  kind: 'ONE_OFF',
  status: 'DRAFT',
  targetId: null,
  hostedEventId: null,
  eventDate: '2027-01-09',
  weekday: null,
  pausedUntil: null,
  startTime: '17:00',
  endTime: '19:00',
  approxTime: false,
  title: 'Weekend pickleball',
  place: 'Court 2',
  note: 'S$12 per player.',
  sourceUrl: 'https://example.com/games',
  reason: null,
  verificationNote: null,
  createdBy: 'agent',
  updatedAt: '2026-12-17T00:00:00Z',
  createdAt: '2026-12-17T00:00:00Z',
  confirmedAt: null,
}
const conflict = {
  code: 'time',
  label: 'Check time',
  detail: 'The calendar differs from the title.',
}

describe('CurationEditor', () => {
  let root: Root
  let node: HTMLDivElement
  const save = vi.fn()
  const cancel = vi.fn()
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.clearAllMocks()
    node = document.createElement('div')
    document.body.append(node)
    root = createRoot(node)
  })
  afterEach(() => {
    act(() => root.unmount())
    node.remove()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  function render(changes: Partial<CurationSession> = {}, busy = false) {
    act(() =>
      root.render(
        <CurationEditor
          row={{ ...session, ...changes }}
          flags={[conflict]}
          busy={busy}
          onSave={save}
          onCancel={cancel}
        />,
      ),
    )
  }
  const input = (name: string) => node.querySelector<HTMLInputElement>('[name="' + name + '"]')!
  function click(el: HTMLElement) {
    act(() => el.click())
  }
  const submit = () => click(node.querySelector<HTMLButtonElement>('button[type=submit]')!)

  it('retains price and time data without surfacing prior verification in the public copy', () => {
    render({ verificationNote: 'Checked by phone' })
    expect(node.textContent).toContain(conflict.detail)
    expect(input('verified').checked).toBe(false)
    input('sourceUrl').value = ''
    input('place').value = 'Court 3'
    submit()
    expect(save).toHaveBeenCalledWith({
      title: session.title,
      place: 'Court 3',
      eventDate: session.eventDate,
      startTime: session.startTime,
      endTime: session.endTime,
      note: session.note,
      pausedUntil: null,
      weekday: null,
      approxTime: false,
      sourceUrl: null,
      verificationNote: null,
    })
  })

  it('requires fresh evidence and dates private confirmation in Singapore without needing a public URL', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-26T18:00:00Z'))
    render({ sourceUrl: null })
    click(input('verified'))
    input('evidence').value = '   '
    submit()
    expect(save).not.toHaveBeenCalled()
    expect(node.querySelector('[role="alert"]')?.textContent).toMatch(/source/)
    input('evidence').value = 'The organiser confirmed a 5pm start by phone.'
    submit()
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceUrl: null,
        note: session.note,
        verificationNote: '2026-12-27 · The organiser confirmed a 5pm start by phone.',
      }),
    )
  })

  it('discards confirmation on further public edits and when switching sessions', () => {
    render()
    click(input('verified'))
    input('evidence').value = 'Old information'
    click(input('approxTime'))
    expect(input('verified').checked).toBe(false)
    expect(input('evidence')).toBeNull()
    click(input('verified'))
    render({ id: 's2', title: 'New session' })
    expect(input('title').value).toBe('New session')
    expect(input('verified').checked).toBe(false)
    expect(input('approxTime').checked).toBe(false)
  })

  it('preserves weekly controls and keeps single dates out of weekly drafts', () => {
    render({ kind: 'RECURRING', weekday: 'wed', eventDate: null, pausedUntil: '2027-01-13' })
    expect(input('eventDate')).toBeNull()
    input('weekday').value = 'thu'
    input('endTime').value = ''
    submit()
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        weekday: 'thu',
        pausedUntil: '2027-01-13',
        eventDate: null,
        endTime: null,
      }),
    )
  })

  it('allows evidence and notes on a cancellation without editable schedule or target fields', () => {
    render({
      kind: 'CANCELLATION',
      targetId: 's3',
      title: 'Cancelled',
      startTime: null,
      endTime: null,
      place: '',
    })
    for (const field of ['targetId', 'eventDate', 'startTime', 'weekday', 'title', 'place'])
      expect(input(field)).toBeNull()
    input('note').value = 'Weather cancellation.'
    submit()
    const changes = save.mock.calls[0][0]
    expect(changes).toMatchObject({
      eventDate: session.eventDate,
      startTime: null,
      title: 'Cancelled',
      note: 'Weather cancellation.',
    })
    expect(changes).not.toHaveProperty('targetId')
  })

  it('lets admins cancel and prevents unsafe source schemes or duplicate requests while saving', () => {
    render()
    input('sourceUrl').value = 'mailto:test@example.org'
    submit()
    expect(node.querySelector('[role="alert"]')?.textContent).toContain('public')
    click(node.querySelector('button')!)
    expect(cancel).toHaveBeenCalledOnce()
    render({}, true)
    submit()
    expect(save).not.toHaveBeenCalled()
  })
})
