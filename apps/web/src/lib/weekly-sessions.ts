// Recurring sessions for clubs with a FIXED weekly time and place, verified 2026-12-09.
// Clubs whose venue or time changes week to week are listed in ROTATING_CLUBS instead,
// so we never show a made-up time. Update `confirmedOn` whenever a schedule is re-checked.

export type Weekday = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat'

export interface RecurringSession {
  slug: string // community slug
  day: Weekday
  start: string // 24h "HH:MM", Singapore time
  end?: string
  title: string
  place: string
  note?: string
  approxTime?: boolean // start time reported but not firmly confirmed
}

export interface ClubScheduleMeta {
  confirmedOn: string // YYYY-MM-DD
  pausedUntil?: string // YYYY-MM-DD, sessions hidden before this date
  pauseNote?: string
}

export const RECURRING_SESSIONS: RecurringSession[] = [
  // Running
  { slug: 'running-department', day: 'wed', start: '19:15', title: 'CBD run (5K/10K)', place: 'Raffles Place', note: 'No sign-up needed' },
  { slug: 'fast-and-free-running-club', day: 'thu', start: '19:00', title: 'Toasted Thursday intervals', place: 'Gate 4, The Kallang', approxTime: true },
  { slug: 'run-alone-running-club', day: 'fri', start: '19:30', title: 'Friday night run', place: 'Red Dot Design Museum, Marina Bay' },
  { slug: 'run-alone-running-club', day: 'sat', start: '07:30', title: 'Saturday coffee run', place: 'Red Dot Design Museum, Marina Bay' },
  { slug: 'east-coast-park-parkrun', day: 'sat', start: '07:30', title: 'Timed 5K', place: 'East Coast Park, Car Park B1', note: 'Bring your parkrun barcode' },
  { slug: 'west-coast-park-parkrun', day: 'sat', start: '07:30', title: 'Timed 5K', place: 'West Coast Park Amphitheatre', note: 'Bring your parkrun barcode' },
  { slug: 'bishan-parkrun', day: 'sat', start: '07:30', title: 'Timed 5K', place: 'Bishan Park, shelter near the Dog Run Area', note: 'Bring your parkrun barcode' },
  { slug: 'mr25', day: 'sun', start: '07:00', title: 'Sunday long run (10.5K / 15K / 20K)', place: 'MacRitchie Reservoir, outside the Amenities Centre' },
  { slug: 'mr25', day: 'tue', start: '18:30', title: 'Track session', place: 'Bukit Gombak Stadium' },
  { slug: 'mr25', day: 'thu', start: '18:30', title: 'Track session', place: 'Bukit Gombak Stadium' },
  { slug: 'runninghour', day: 'tue', start: '19:00', title: 'Inclusive run with guides', place: 'Gate 3, Singapore Sports Hub', note: 'Register by 12pm the day before' },
  { slug: 'singapore-frontrunners', day: 'thu', start: '19:00', title: 'Thursday run (4K / 7K)', place: 'Stadium MRT Exit A', note: 'Walkers welcome, no RSVP' },

  // Racquet sports
  { slug: 'singapore-pickleball-meetup-group', day: 'mon', start: '19:00', end: '21:00', title: 'Open play', place: '10 Tebing Lane, Punggol (sheltered)', note: 'RSVP on Meetup, S$10–12' },
  { slug: 'padel-game-match-social', day: 'wed', start: '20:00', end: '22:00', title: 'Night social', place: 'Prime Padel rooftop, 392 Havelock Rd', note: 'Book a slot on Reclub' },
  { slug: 'padel-game-match-social', day: 'thu', start: '20:00', end: '22:00', title: 'Night social', place: 'Prime Padel rooftop, 392 Havelock Rd', note: 'Book a slot on Reclub' },
  { slug: 'padel-game-match-social', day: 'fri', start: '19:00', title: 'Friday social', place: 'Prime Padel rooftop, 392 Havelock Rd', note: 'Book a slot on Reclub' },
  { slug: 'padel-game-match-social', day: 'sat', start: '11:00', title: 'Saturday social', place: 'TSA Expo', note: 'Book a slot on Reclub' },
  { slug: 'the-cage-padel-tribe', day: 'sun', start: '16:00', end: '18:00', title: 'Sunday evening social', place: 'The Cage, 10A Harding Rd, Dempsey', note: 'Book on Playtomic, S$38' },
  { slug: 'the-cage-padel-tribe', day: 'mon', start: '16:00', title: 'Ladies social', place: 'The Cage, 10A Harding Rd, Dempsey', note: 'Book on Playtomic' },
  { slug: 'badminton-serangoon', day: 'tue', start: '19:30', end: '21:30', title: 'Social doubles (high beginner – low intermediate)', place: 'Braddell Heights CC', note: 'RSVP on Meetup, S$10' },
  { slug: 'badminton-serangoon', day: 'fri', start: '19:30', end: '21:30', title: 'Social doubles (mid – high intermediate)', place: 'Braddell Heights CC', note: 'RSVP on Meetup, S$10' },
  { slug: 'badminton-serangoon', day: 'sat', start: '14:30', end: '16:30', title: 'Social doubles', place: 'Braddell Heights CC', note: 'RSVP on Meetup, S$10' },
  { slug: 'badminton-serangoon', day: 'sun', start: '10:30', title: 'Social doubles', place: 'Braddell Heights CC', note: 'RSVP on Meetup, S$10' },

  // Social fitness
  { slug: 'fitfam-singapore', day: 'tue', start: '19:00', title: 'Free bootcamp', place: 'Singapore Sports Hub', note: 'RSVP on Meetup' },
  { slug: 'caliversity', day: 'mon', start: '18:30', end: '20:30', title: 'Calisthenics session', place: 'Boon Lay fitness corner (beside Blk 685A)' },
  { slug: 'caliversity', day: 'tue', start: '17:00', end: '19:00', title: 'Calisthenics session', place: 'Bukit Panjang (between Hillion Mall & Petir LRT)' },
  { slug: 'caliversity', day: 'wed', start: '18:00', end: '20:00', title: 'Calisthenics session', place: 'Punggol Waterway Park' },
  { slug: 'caliversity', day: 'thu', start: '16:00', end: '18:00', title: 'Calisthenics session', place: 'Redhill (across Redhill MRT)' },
  { slug: 'caliversity', day: 'fri', start: '18:30', end: '20:30', title: 'Calisthenics session', place: 'Ubi (358C Ubi Rd 3)' },
  { slug: 'caliversity', day: 'sat', start: '14:00', end: '16:00', title: 'Calisthenics session', place: 'Bukit Canberra ActiveSG, Sembawang' },
]

export const CLUB_SCHEDULE_META: Record<string, ClubScheduleMeta> = {
  default: { confirmedOn: '2026-12-09' },
}

// Clubs that run regularly but post the venue/time each week, plus clubs on a break.
export const ROTATING_CLUBS: { slug: string; reason: string }[] = [
  { slug: 'running-department', reason: 'Saturday long runs move around the island; registration on runningdept.com' },
  { slug: 'fast-and-free-running-club', reason: 'Saturday Kaya Run venue is posted on Telegram' },
  { slug: 'easy-pace-run-club', reason: 'Runs every two weeks at a different venue; posted on Instagram' },
  { slug: 'slowflo-run-club', reason: 'Thursday and Sunday runs; times and spot posted on Instagram' },
  { slug: 'offform', reason: 'Sunday morning social runs from a different venue each week' },
  { slug: 'run-jpg', reason: 'Wednesday and Sunday runs from Clarke Quay; check Instagram for times' },
  { slug: 'singapore-frontrunners', reason: 'Saturday run location and time vary; see their weekly schedule' },
  { slug: 'pickleball-players-singapore', reason: 'Dozens of games a week across the island; pick one on Reclub' },
  { slug: 'r-movement', reason: 'Free Sunday walks about once a month; RSVP on Luma' },
  { slug: 'chill-movement', reason: 'Monthly ticketed pop-up events' },
  { slug: 'singapore-sosh-pilates', reason: 'Occasional ticketed events; watch their Luma calendar' },
  { slug: 'social-bellas-pilates', reason: 'Occasional women-only events; watch their Luma calendar' },
  { slug: 'urban-milers', reason: 'On year-end break; Wednesday CBD runs resume in January' },
]

// Singapore public holidays where clubs often cancel or change plans.
export const SG_HOLIDAYS: Record<string, string> = {
  '2026-12-25': 'Christmas Day',
  '2027-01-01': 'New Year’s Day',
  '2027-02-06': 'Chinese New Year',
  '2027-02-07': 'Chinese New Year',
}

const WEEKDAYS: Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const SG_OFFSET_MS = 8 * 60 * 60 * 1000 // Singapore is UTC+8 all year

export interface SessionOccurrence extends RecurringSession {
  date: string // YYYY-MM-DD (Singapore)
  startsAt: Date // absolute instant
}

export interface SessionDay {
  date: string
  weekday: Weekday
  holiday?: string
  sessions: SessionOccurrence[]
}

function sgDateParts(instant: Date) {
  const sg = new Date(instant.getTime() + SG_OFFSET_MS)
  return { y: sg.getUTCFullYear(), m: sg.getUTCMonth(), d: sg.getUTCDate(), wd: sg.getUTCDay() }
}

function isoDate(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10)
}

/** Sessions for the next `days` days in Singapore time, skipping ones that started over an hour ago. */
export function getUpcomingSessions(now: Date = new Date(), days = 7): SessionDay[] {
  const today = sgDateParts(now)
  const result: SessionDay[] = []

  for (let offset = 0; offset < days; offset++) {
    const date = isoDate(today.y, today.m, today.d + offset)
    const weekday = WEEKDAYS[(today.wd + offset) % 7]
    const sessions: SessionOccurrence[] = []

    for (const session of RECURRING_SESSIONS) {
      if (session.day !== weekday) continue
      const meta = CLUB_SCHEDULE_META[session.slug] ?? CLUB_SCHEDULE_META.default
      if (meta.pausedUntil && date < meta.pausedUntil) continue
      const [hh, mm] = session.start.split(':').map(Number)
      const startsAt = new Date(Date.UTC(today.y, today.m, today.d + offset, hh, mm) - SG_OFFSET_MS)
      if (startsAt.getTime() < now.getTime() - 60 * 60 * 1000) continue
      sessions.push({ ...session, date, startsAt })
    }

    sessions.sort((a, b) => a.start.localeCompare(b.start))
    result.push({ date, weekday, holiday: SG_HOLIDAYS[date], sessions })
  }

  return result
}

export function formatSessionTime(start: string, end?: string): string {
  const fmt = (t: string) => {
    const [h, m] = t.split(':').map(Number)
    const suffix = h >= 12 ? 'PM' : 'AM'
    const hour = h % 12 === 0 ? 12 : h % 12
    return m === 0 ? `${hour} ${suffix}` : `${hour}:${String(m).padStart(2, '0')} ${suffix}`
  }
  return end ? `${fmt(start)} – ${fmt(end)}` : fmt(start)
}
