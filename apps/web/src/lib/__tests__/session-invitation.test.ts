import { describe, expect, it } from 'vitest'
import {
  buildInviteText,
  invitationFromEvent,
  inviteLinks,
  type SessionInvitation,
} from '../session-invitation'

const run: SessionInvitation = {
  slug: 'easy-social-run',
  title: 'Easy social run + coffee',
  startsAt: '2026-12-16T23:30:00.000Z',
  endsAt: '2026-12-17T01:00:00.000Z',
  locationName: 'Marina Barrage, Green Roof',
  priceCents: 0,
  hostName: 'Sunday Striders',
  coverImage: '/images/communities/running-department.jpg',
  category: 'running',
  paceOrLevel: 'All paces · No-drop',
  listedOnMap: true,
  isFull: false,
}

const url = 'https://www.sweatbuddies.co/e/easy-social-run'

describe('session invitation', () => {
  it('selects only guest-facing fields and recognises a session with all groups full', () => {
    const event = {
      ...run,
      id: 'internal-id',
      hostEmail: 'private@example.org',
      recentAttendees: [{ displayName: 'Private guest' }],
      groupBuckets: [{ isFull: true }, { isFull: true }],
    }
    const asPublicEvent = (data: typeof event) =>
      data as unknown as Parameters<typeof invitationFromEvent>[0]
    expect(invitationFromEvent(asPublicEvent(event))).toEqual({ ...run, isFull: true })
    event.groupBuckets[1].isFull = false
    expect(invitationFromEvent(asPublicEvent(event))).toEqual(run)
    event.groupBuckets = []
    expect(invitationFromEvent(asPublicEvent(event))).toEqual(run)
  })

  it('matches the guest page date in Singapore even when UTC is a day earlier', () => {
    const text = buildInviteText(run)
    expect(text).toContain('Easy social run + coffee with Sunday Striders')
    expect(text).toMatch(/Thu, 17 Dec 2026 · 7:30\s?am – 9:00\s?am SGT/i)
    expect(text).toContain('Marina Barrage, Green Roof\nFree · All paces · No-drop')
    expect(text).toContain('Save your spot')
    expect(text).not.toMatch(/https?:|spots left|\.jpg|today|tomorrow/i)
  })

  it('offers the waitlist for full sessions and omits absent pace and end time', () => {
    const text = buildInviteText({
      ...run,
      isFull: true,
      paceOrLevel: null,
      priceCents: 1250,
      endsAt: null,
    })
    expect(text).toContain('S$12.50\n\n')
    expect(text).toContain('join the waitlist')
    expect(text).not.toMatch(/Save your spot|9:00|undefined|null|spots left/i)
  })

  it('does not leak private or unrelated fields into the default message', () => {
    const session = {
      ...run,
      hostName: 'alex@example.org',
      title: 'Morning jog https://example.org',
      locationName: 'The gate\nwww.example.org',
      doorToken: 'private-code',
      rsvps: ['Private guest'],
    }
    const text = buildInviteText(session)
    expect(text).toContain('Morning jog\n\n')
    expect(text).toContain('The gate\n')
    expect(text).not.toMatch(/example|private|www\.|https?:/i)
  })

  it('preserves custom Unicode text and URL punctuation in both app handoffs', () => {
    const custom = 'Coffee & 5K? #1 + 50% ☕️\n一起跑 🏃‍♀️'
    const link = url + '?a=one&b=two#join'
    const { text, whatsapp, telegram } = inviteLinks(custom, link)
    expect(text).toBe(custom + '\n' + link)
    const wa = new URL(whatsapp)
    expect(wa.origin + wa.pathname).toBe('https://wa.me/')
    expect([...wa.searchParams]).toEqual([['text', text]])
    const tg = new URL(telegram)
    expect(tg.origin + tg.pathname).toBe('https://t.me/share/url')
    expect([...tg.searchParams]).toEqual([
      ['url', link],
      ['text', custom],
    ])
  })

  it('keeps a pasted RSVP link once and leaves a different session link intact', () => {
    const custom = 'Our other group ' + url + '-evening'
    const links = inviteLinks(custom + '\n' + url + '\n' + url, url)
    expect(links.text).toBe(custom + '\n' + url)
    expect(new URL(links.telegram).searchParams.get('text')).toBe(custom)
    expect(new URL(links.whatsapp).searchParams.get('text')).toBe(links.text)
  })

  it('can share just the URL or handle a truncated pasted emoji without throwing', () => {
    expect(inviteLinks('  ', url).text).toBe(url)
    expect(inviteLinks('Join us \uD83D', url).text).toBe('Join us �\n' + url)
  })
})
