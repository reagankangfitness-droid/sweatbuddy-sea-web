import { prisma } from '@/lib/prisma'

export interface AreaActivityPulse {
  /** Unique browsers who checked the map in the last 24 hours */
  browsingToday: number
  /** Unique browsers who checked the map in the last 7 days */
  browsing7d: number
  /** Registered SweatBuddies member & host accounts */
  membersCount: number
  /** Confirmed RSVPs + 1-tap "I'm going" pulses in the last 7 days */
  goingThisWeek: number
  /** Solo joiners (RSVPs + pulses) in the last 7 days */
  soloThisWeek: number
}

export const EMPTY_AREA_ACTIVITY_PULSE: AreaActivityPulse = {
  browsingToday: 0,
  browsing7d: 0,
  membersCount: 0,
  goingThisWeek: 0,
  soloThisWeek: 0,
}

/**
 * Site activity over the last 7 days: unique map visitors (by visitorToken), registered
 * accounts, and RSVPs / 1-tap "I'm going" pulses. These are site-wide web counts, not people
 * near the viewer, so never present them as "active nearby". Headline social proof uses
 * directory facts instead (sessions listed, crews mapped).
 */
export async function getAreaActivityPulse(): Promise<AreaActivityPulse> {
  const now = Date.now()
  const dayAgo = new Date(now - 24 * 60 * 60 * 1000)
  const weekAgo = new Date(now - 7 * 24 * 60 * 60 * 1000)

  try {
    const [
      browsingToday,
      browsing7d,
      membersCount,
      rsvps7d,
      soloRsvps7d,
      pulses7d,
      soloPulses7d,
    ] = await Promise.all([
      prisma.sitePresence.count({ where: { lastSeenAt: { gte: dayAgo } } }),
      prisma.sitePresence.count({ where: { lastSeenAt: { gte: weekAgo } } }),
      prisma.host.count(),
      prisma.eventRsvp.count({
        where: { status: 'CONFIRMED', createdAt: { gte: weekAgo } },
      }),
      prisma.eventRsvp.count({
        where: { status: 'CONFIRMED', goingSolo: true, createdAt: { gte: weekAgo } },
      }),
      prisma.sessionPulse.count({ where: { createdAt: { gte: weekAgo } } }),
      prisma.sessionPulse.count({
        where: { goingSolo: true, createdAt: { gte: weekAgo } },
      }),
    ])

    const goingThisWeek = rsvps7d + pulses7d
    const soloThisWeek = soloRsvps7d + soloPulses7d

    return {
      browsingToday,
      browsing7d,
      membersCount,
      goingThisWeek,
      soloThisWeek,
    }
  } catch {
    return EMPTY_AREA_ACTIVITY_PULSE
  }
}
