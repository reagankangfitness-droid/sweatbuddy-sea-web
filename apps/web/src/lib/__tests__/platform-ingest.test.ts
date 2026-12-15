import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { categoryOf, indexCommunities, matchCommunity, nameKey } from '../ingest/match'
import { planPublish, UNLISTED_SLUG } from '../ingest/publish-plan'
import { parseEventbrite, parseEventbriteDetails } from '../ingest/sources/eventbrite'
import { lumaCalendarFromUrl, parseLuma } from '../ingest/sources/luma'
import { meetupGroupFromUrl, parseMeetup } from '../ingest/sources/meetup'
import { sgDateTime } from '../ingest/sources/shared'
import { parseTesseraEvent, tesseraEventUrls } from '../ingest/sources/tessera'
import { topicVerdict } from '../ingest/topic-filter'
import { curationBar, hostRuleKey } from '../ingest/curation-bar'

// Fixtures are trimmed copies of real public pages, saved Dec 2026.
const fixture = (name: string) => fs.readFileSync(path.resolve(__dirname, 'fixtures', name), 'utf8')

describe('platform readers', () => {
  it('converts instants to Singapore date and time', () => {
    expect(sgDateTime('2026-12-12T23:30:00.000Z')).toEqual({ date: '2026-12-13', time: '07:30' })
    expect(sgDateTime('2026-12-15T19:00:00+08:00')).toEqual({ date: '2026-12-15', time: '19:00' })
    expect(sgDateTime('not a date')).toBeNull()
  })

  it('reads Meetup events with their group and venue', () => {
    const events = parseMeetup(fixture('meetup.html'))!
    expect(events).toHaveLength(3)
    const bootcamp = events.find((e) => e.hostKey === 'meetup:fitfamsingapore')!
    expect(bootcamp).toMatchObject({
      source: 'meetup',
      title: 'Tue 7pm FitFam bootcamp @ SportsHub',
      startTime: '19:00',
      endTime: '20:30',
      hostName: 'FitFam Singapore',
      cancelled: false,
    })
    expect(bootcamp.place).toContain('Singapore Sports Hub')
    expect(bootcamp.url).toMatch(/^https:\/\/www\.meetup\.com\/fitfamsingapore\/events\/\d+\/$/)
    expect(events.some((e) => e.hostKey === 'meetup:run-mingle-drinks')).toBe(true)
    expect(parseMeetup('<html>layout changed</html>')).toBeNull()
  })

  it('reads Eventbrite search results', () => {
    const events = parseEventbrite(fixture('eventbrite.html'))!
    expect(events).toHaveLength(2)
    expect(events[0]).toMatchObject({
      title: 'Founders Running Club :: Singapore',
      eventDate: '2026-12-12',
      startTime: '16:00',
      endTime: '17:30',
      hostName: null,
    })
    expect(events[0].place).toBe('Open Sourced, 10A Perak Road')
    expect(parseEventbrite('<html></html>')).toBeNull()
  })

  it('reads the organiser and price from an Eventbrite event page', () => {
    expect(parseEventbriteDetails(fixture('eventbrite-event.html'))).toEqual({
      hostName: 'Founders Running Club',
      hostKey: 'eventbrite:64888491003',
      priceText: 'Free',
    })
    expect(parseEventbriteDetails('<html></html>')).toBeNull()
  })

  it('reads Luma events, naming the calendar or the host', () => {
    const events = parseLuma(fixture('luma.html'))!
    expect(events).toHaveLength(3)
    const jog = events.find((e) => e.title.startsWith('hot girl jog'))!
    expect(jog).toMatchObject({ eventDate: '2026-12-10', startTime: '18:30', priceText: 'Free', hostName: 'Hangouts With Her', hostKey: 'luma:hangoutswithher' })
    const xmasRun = events.find((e) => e.title.startsWith('OFF:FORM'))!
    expect(xmasRun).toMatchObject({ eventDate: '2026-12-13', startTime: '07:30' })
    // An event on a placeholder "Personal" calendar is credited to its host, not to "Personal".
    expect(events.find((e) => e.title === 'Smol Scoops')!.hostName).not.toBe('Personal')
  })

  it('reads a Tessera event page and flags multi-date listings', () => {
    const event = parseTesseraEvent(fixture('tessera-event.html'))!
    expect(event).toMatchObject({
      title: 'NO SWEAT CHIMI RUN',
      hostName: 'Party Singapore',
      hostKey: 'tessera:partysingapore',
      priceText: 'From S$5',
      multiDate: true,
    })
    expect(tesseraEventUrls(fixture('tessera-sitemap.xml'))).toEqual([
      'https://www.yourtessera.com/e/no-sweat-chimi-run',
      'https://www.yourtessera.com/e/chill-movement-run-club',
      'https://www.yourtessera.com/e/comedy01',
      'https://www.yourtessera.com/e/padel-paella-party',
    ])
  })

  it('recognises organiser links and ignores ones it cannot read', () => {
    expect(meetupGroupFromUrl('https://www.meetup.com/fitfamsingapore/')).toBe('fitfamsingapore')
    expect(meetupGroupFromUrl('https://www.meetup.com/find/?keywords=run')).toBeNull()
    expect(lumaCalendarFromUrl('https://luma.com/singaporesosh')).toBe('singaporesosh')
    expect(lumaCalendarFromUrl('https://luma.com/user/thesocialbellas')).toBeNull()
    expect(lumaCalendarFromUrl('https://www.instagram.com/x/')).toBeNull()
  })

  it('never treats a Luma city page as one community\'s calendar', () => {
    expect(lumaCalendarFromUrl('https://lu.ma/singapore')).toBeNull()
    expect(lumaCalendarFromUrl('https://luma.com/singapore')).toBeNull()
    expect(lumaCalendarFromUrl('https://luma.com/discover')).toBeNull()
    const index = indexCommunities([
      { slug: 'reset-pilates-community', name: 'Reset Pilates Community', category: 'pilates', links: ['https://lu.ma/singapore'] },
    ])
    expect(index.byHostKey.size).toBe(0)
  })
})

describe('category and community matching', () => {
  it('sorts titles into the four categories and rejects the rest', () => {
    expect(categoryOf('hot girl jog @ marina bay')).toBe('running')
    expect(categoryOf('Social Run (Clementi Nature Trail) n Brekkie')).toBe('running')
    expect(categoryOf('Santa Smash Padel Tournament')).toBe('racquet-sports')
    expect(categoryOf('Pilates & Pours with Irina')).toBe('pilates')
    expect(categoryOf('Tue 7pm FitFam bootcamp @ SportsHub')).toBe('social-fitness')
    expect(categoryOf('Sunday Brunch at the Runway Bar')).toBeNull()
    expect(categoryOf('Busy Badminton @ Toa Payoh (8-10pm)')).toBeNull()
    expect(categoryOf('Tokenomics for Founders')).toBeNull()
  })

  const index = indexCommunities([
    { slug: 'fitfam-singapore', name: 'FitFam Singapore', category: 'social-fitness', links: ['https://www.meetup.com/fitfamsingapore/'] },
    { slug: 'founders-running-club-singapore', name: 'Founders Running Club SG', category: 'running', links: [] },
    { slug: 'chill-movement', name: 'Chill Movement', category: 'social-fitness', links: ['https://chillmovement.sg'] },
    { slug: 'singapore-sosh-pilates', name: 'Pilates in the Park by Singapore Sosh', category: 'pilates', links: ['https://luma.com/singaporesosh'] },
  ])

  it('matches by organiser page first', () => {
    expect(matchCommunity(index, { hostKey: 'meetup:fitfamsingapore', hostName: 'whatever', title: 'x' })?.slug).toBe('fitfam-singapore')
    expect(matchCommunity(index, { hostKey: 'luma:singaporesosh', hostName: null, title: 'x' })?.slug).toBe('singapore-sosh-pilates')
  })

  it('falls back to the name, strictly', () => {
    expect(nameKey('Founders Running Club :: Singapore')).toBe('founders running')
    expect(matchCommunity(index, { hostKey: 'tessera:chillmovement', hostName: 'Chill Movement', title: 'Run Club' })?.slug).toBe('chill-movement')
    expect(matchCommunity(index, { hostKey: null, hostName: null, title: 'Founders Running Club :: Singapore' })?.slug).toBe('founders-running-club-singapore')
    expect(matchCommunity(index, { hostKey: null, hostName: 'Run, mingle, drinks!', title: 'Social Run' })).toBeNull()
    expect(matchCommunity(index, { hostKey: null, hostName: 'Chill Vibes Collective', title: 'Chill run' })).toBeNull()
  })
})

describe('topic filter', () => {
  it('passes titles that plainly name a fitness session', () => {
    for (const title of [
      'hot girl jog @ marina bay',
      'Pilates in the Park',
      'Tue 7pm FitFam bootcamp @ SportsHub',
      'Founders Running Club :: Singapore',
      'Sunday Late Afternoon Pickleball Class near Lavender',
      'The Good Mile by RDFD - A bakery run for good',
      'Santa Smash Padel Tournament',
    ]) {
      expect(topicVerdict(title), title).toBe('fitness')
    }
  })

  it('rejects tech talks, hackathons, book events and workshops', () => {
    for (const title of [
      "Don't Drown! Working at the Speed of Agents",
      'Hermes AI Agent Night - OpenBuilder & Amazon Web Services',
      'Vibe Coders Christmas Jam: feat. Base44',
      'Daytona HackSprint Singapore - End of Year Hack',
      'Physical AI Hackathon by Hebbian Robotics & OpenAI',
      'Codex Community Hackathon - Singapore',
      "{div0-AISQ} Workshop — the builders' Christmas special",
      'Furoshiki Bag Workshop',
      'The Saturday Book Club’s 2026 Year End Party 💌',
      'Dear 2026: A Female Friendship Audit & Journalling Workshop',
      'BYOC: Bring Your Own Chair | A Year-End Gathering for Artists & Creatives',
      'No Decks, No Pitches - FRIENDMAS Boxing Day BBQ at East Coast',
      'Meet Your Alter Ego Dance Social: Bollywood Fusion',
      "Mama's Match: A Mummy Mixer",
      'Tokenomics for Founders',
    ]) {
      expect(topicVerdict(title), title).toBe('off-topic')
    }
  })

  it('holds anything it cannot place for a person to review', () => {
    // No fitness word at all: never published live on the strength of the organiser alone.
    expect(topicVerdict('Be Curious Presents Haemin Sunim')).toBe('unclear')
    expect(topicVerdict('social recharge night for all✨')).toBe('unclear')
    expect(topicVerdict('eh, wait ah')).toBe('unclear')
    // A fitness word next to an off-topic one.
    expect(topicVerdict('Pickleball for Pickleball, Business and Investment Enthusiasts')).toBe('unclear')
    expect(topicVerdict('Running form workshop')).toBe('unclear')
  })
})

describe('curation bar for organisers that are not listed', () => {
  const bar = (title: string, hostName: string, priceText: string | null = null) => curationBar({ title, hostName, priceText })

  it('keeps commercial gyms, studios and members-only sessions out', () => {
    expect(bar('Try Day at Virgin Active |  Reformer Pilates, Sound Bath, HYROX classes', 'Virgin Active Singapore').ok).toBe(false)
    expect(bar('Anytime Fitness Members Only @Alexis Gym, 5am 30min Lower Body Workout', 'All About Fitness!').ok).toBe(false)
  })

  it('keeps class sellers out', () => {
    expect(bar('Pickleball Group Class (Beginner)', 'Singapore Sports Classes').ok).toBe(false)
    expect(bar('Reduce the risk of running injuries - Intermediate running drills class', 'SSTARfitness').ok).toBe(false)
  })

  it('keeps dating and networking framed as sport out', () => {
    expect(bar('Singles Night Run @ Marina Bay (5km run / walk / jog)', 'Singles Running Club SG - Maddy').ok).toBe(false)
    expect(bar('Pickleball for Pickleball, Business and Investment Enthusiasts', 'Pickleball Ang Mo Kio').ok).toBe(false)
  })

  it('keeps activities outside the four categories out', () => {
    expect(bar('Thunder Pong Table Tennis@Bukit Batok Thursday (Intermediate & Above)', 'Sg Table Tennis').ok).toBe(false)
    expect(bar('Open Sessions - Free Runner Lodge', 'Singapore Parkour Training Meetup').ok).toBe(false)
  })

  it('lets brand events through only when free, and always with a caution', () => {
    expect(bar('HOKA RUN CLUB SINGAPORE', 'HOKA RUN CLUB SINGAPORE', 'Free')).toMatchObject({ ok: true, caution: expect.stringContaining('Brand') })
    expect(bar('RUN & AFTERS ft. ASICS', 'Beyond Miles Club')).toMatchObject({ ok: true, caution: expect.any(String) })
    expect(bar('Shack Beats Run', 'Shake Shack Singapore', 'From S$25').ok).toBe(false)
  })

  it('lets ordinary crews through to review', () => {
    expect(bar('Social Run (West Coast Park) n Brekkie. Make new friends!', 'Run, mingle, drinks!')).toEqual({ ok: true })
    expect(bar('Wednesday Night Pickleball Social 🏓', 'Pickleball Wednesday')).toEqual({ ok: true })
    expect(bar('Run to Eat: Sentosa 🎅🌲', "The 'Run to Eat' Club 🏃‍♂️🏃‍♂️🏃‍♂️")).toEqual({ ok: true })
  })

  it('keys organisers by name, ignoring case and spacing', () => {
    expect(hostRuleKey('  Run, mingle,  drinks! ')).toBe('run, mingle, drinks!')
  })
})

describe('publishing platform events', () => {
  const event = { title: 'Xmas Run', eventDate: '2026-12-13', startTime: '07:30', endTime: null, place: 'Clarke Quay', note: 'Free', signupUrl: null }
  const base = { postUrl: 'https://luma.com/abc', cancellations: [], existing: [], today: '2026-12-10' }

  it('publishes a listed community event live', () => {
    const plan = planPublish({ ...base, communitySlug: 'offform', events: [{ ...event, confidence: 'high' }], reason: 'Listed on luma' })
    expect(plan.create[0]).toMatchObject({ status: 'LIVE', communitySlug: 'offform', sourceUrl: 'https://luma.com/abc', reason: 'Listed on luma', note: 'Free' })
  })

  it('queues an unlisted organiser as a draft carrying its name and category', () => {
    const plan = planPublish({
      ...base,
      communitySlug: UNLISTED_SLUG,
      events: [{ ...event, confidence: 'low' }],
      extra: { hostName: 'Hangouts With Her', category: 'running' },
    })
    expect(plan.create[0]).toMatchObject({ status: 'DRAFT', communitySlug: 'unlisted', hostName: 'Hangouts With Her', category: 'running' })
  })

  it('keeps an approved unlisted event live on later runs, and retires it when cancelled', () => {
    const approved = { id: 'r1', communitySlug: UNLISTED_SLUG, kind: 'ONE_OFF', status: 'LIVE', weekday: null, eventDate: '2026-12-13', startTime: '07:30', targetId: null, sourceUrl: 'https://luma.com/abc', createdBy: 'agent' }
    const again = planPublish({ ...base, communitySlug: UNLISTED_SLUG, events: [{ ...event, confidence: 'low' }], existing: [approved] })
    expect(again.create).toHaveLength(0)
    expect(again.update[0]).toMatchObject({ id: 'r1', data: { status: 'LIVE' } })
    const cancelled = planPublish({ ...base, communitySlug: UNLISTED_SLUG, events: [], existing: [approved] })
    expect(cancelled.archive).toEqual(['r1'])
  })
})
