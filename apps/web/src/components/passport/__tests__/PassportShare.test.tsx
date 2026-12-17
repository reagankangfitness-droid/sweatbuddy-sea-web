import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PassportShare } from '../PassportShare'
import * as card from '../passport-share-card'

const attended: card.ShareTotals = {
  role: 'attended',
  month: '2026-12',
  minutes: 405,
  sessions: 5,
  clubs: 3,
  people: 0,
}
const hosted: card.ShareTotals = {
  role: 'hosted',
  month: '2026-11',
  minutes: 270,
  sessions: 3,
  clubs: 1,
  people: 28,
}

describe('passport share card copy', () => {
  it('contains only the selected role’s totals, with an explicit estimate', () => {
    expect(card.shareCopy(attended)).toMatchObject({
      period: 'December 2026',
      dateMark: 'DEC 26',
      duration: '6h 45m',
      label: 'Estimated time together',
      message: 'I joined 5 sessions with 3 clubs.',
    })
    expect(card.shareCopy(hosted)).toMatchObject({
      period: 'November 2026',
      duration: '4h 30m',
      label: 'Estimated time hosting 3 sessions',
      message: 'I brought 28 people together.',
    })
  })

  it('handles short or missing time credits and singular nouns', () => {
    expect(card.shareCopy({ ...attended, sessions: 1, clubs: 1, minutes: 0 })).toMatchObject({
      duration: '0m',
      message: 'I joined 1 session with 1 club.',
    })
    expect(card.shareCopy({ ...hosted, sessions: 1, people: 1, minutes: 45 })).toMatchObject({
      duration: '45m',
      label: 'Estimated time hosting 1 session',
      message: 'I welcomed 1 guest.',
    })
    expect(card.shareCopy({ ...attended, minutes: 60 }).duration).toBe('1h')
  })
})

describe('PassportShare', () => {
  let root: Root
  let node: HTMLDivElement
  const share = vi.fn()
  const canShare = vi.fn()
  const revoke = vi.fn()
  const makeURL = vi.fn<(blob: Blob) => string>(() => 'blob:my-card')
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal('navigator', { share, canShare: canShare.mockReturnValue(true) })
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = makeURL
        static revokeObjectURL = revoke
      },
    )
    vi.spyOn(card, 'renderShareCard').mockResolvedValue(new Blob(['sample'], { type: 'image/png' }))
    node = document.createElement('div')
    document.body.append(node)
    root = createRoot(node)
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    node.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  async function render(data = attended) {
    await act(async () => root.render(<PassportShare {...data} />))
  }
  async function click(label: string) {
    const button = [...document.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === label || b.getAttribute('aria-label') === label,
    )
    expect(button).toBeDefined()
    await act(async () => button!.click())
  }

  it('previews the same file offered for saving and shares only after the second action', async () => {
    await render()
    expect(card.renderShareCard).not.toHaveBeenCalled()
    await click('Share')
    expect(share).not.toHaveBeenCalled()
    const image = document.querySelector('img')!
    const link = document.querySelector<HTMLAnchorElement>('a[download]')!
    expect(image.src).toBe(link.href)
    expect(link.download).toBe('irl-passport-attended-2026-12.png')
    expect(image.alt).toContain('Estimated time together')
    expect(image.alt).toContain('sweatbuddies.co')
    await click('Share image')
    expect(share).toHaveBeenCalledWith({ files: [makeURL.mock.calls[0][0]] })
    await click('Close')
    expect(revoke).toHaveBeenCalledWith('blob:my-card')
  })

  it('keeps saving available when the device rejects file sharing', async () => {
    canShare.mockImplementationOnce(() => {
      throw new Error('File sharing disabled')
    })
    await render(hosted)
    await click('Share')
    expect(document.querySelector('img')?.alt).toContain('sweatbuddies.co')
    expect(document.querySelector('a[download]')?.getAttribute('download')).toBe(
      'irl-passport-hosted-2026-11.png',
    )
    expect(document.body.textContent).not.toContain('Share image')
    expect(share).not.toHaveBeenCalled()
  })

  it('silently accepts native dismissal and offers a download on other errors', async () => {
    share
      .mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'))
      .mockRejectedValueOnce(new Error('Share failed'))
    await render()
    await click('Share')
    await click('Share image')
    expect(document.querySelector('[role=alert]')).toBeNull()
    await click('Share image')
    expect(document.querySelector('[role=alert]')?.textContent).toContain('Save the image')
    expect(document.querySelector('a[download]')).not.toBeNull()
  })

  it('can retry a failed render and hides the trigger for an empty month', async () => {
    vi.mocked(card.renderShareCard).mockRejectedValueOnce(new Error('No PNG'))
    await render({ ...attended, sessions: 0 })
    expect(node.querySelector('button')).toBeNull()
    await render()
    await click('Share')
    expect(document.querySelector('[role=alert]')).not.toBeNull()
    await click('Try again')
    expect(document.querySelector('a[download]')).not.toBeNull()
  })
})
