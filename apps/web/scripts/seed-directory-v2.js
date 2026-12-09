#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports */
const path = require('node:path')
const { PrismaClient } = require('@prisma/client')

try {
  const fs = require('node:fs')
  for (const envFile of ['.env.local', '.env']) {
    const fullPath = path.join(__dirname, '..', envFile)
    if (!fs.existsSync(fullPath)) continue
    const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/)
    for (const line of lines) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
      if (!match) continue
      const key = match[1]
      if (process.env[key]) continue
      let val = match[2]
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1)
      }
      process.env[key] = val
    }
  }
} catch {
  // Ignore local env loading issues when env vars are already set
}

const prisma = new PrismaClient()
const VERIFIED_DATE = new Date('2026-12-09T00:00:00.000Z')

// Strictly independent or outdoor Singapore communities across 4 focus pillars:
// 1. running  2. racquet-sports  3. social-fitness  4. pilates
// Zero ClassPass studios, zero commercial gym chains.
const COMMUNITIES = [
  {
    "slug": "running-department",
    "name": "Running Department",
    "category": "running",
    "region": "marina-bay",
    "usualArea": "CBD & Marina Bay",
    "meetingPoint": "Wed: Running Dept. @ Raffles Place; Sat: rotating (Jurong Lake Gardens, The Kallang, Punggol Promenade) - see monthly schedule",
    "latitude": 1.284,
    "longitude": 103.8515,
    "usualSchedule": "Wed 7:15 PM (CBD) & Sat 7:00 AM (long runs, rotating venues)",
    "scheduleDays": [
      "wed",
      "sat"
    ],
    "scheduleTimeOfDay": [
      "evening",
      "weekend"
    ],
    "paceOrLevel": "All levels - Wed 5K/10K base/tempo/hills sessions; Sat long runs 12-33K with LCRR pacers",
    "priceType": "free",
    "priceDetails": "Free; Wed CBD runs need no sign-up, Sat long runs and some sessions require registration on runningdept.com",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "website",
    "communityLink": "https://www.runningdept.com/our-schedule/",
    "websiteUrl": "https://www.runningdept.com/",
    "instagramHandle": "runningdepartment",
    "sourceUrl": "https://www.runningdept.com/our-schedule/",
    "sourceLabel": "Official website",
    "coverImage": "/images/communities/running-department.jpg",
    "description": "A volunteer-led Singapore running club founded in 2013, with a weekly Wednesday evening run in the CBD and Saturday long runs at rotating venues.",
    "bestFor": "Runners of any level who want a structured weekly session and a regular crew.",
    "whatToExpect": "Wednesday runs start from Raffles Place with no sign-up. Saturday long runs move around the island and some need registration on runningdept.com.",
    "vibeTags": [
      "run-club",
      "cbd",
      "long-runs",
      "volunteer-led"
    ]
  },
  {
    "slug": "fast-and-free-running-club",
    "name": "Fast and Free Running Club",
    "category": "running",
    "region": "marina-bay",
    "usualArea": "Kallang & Downtown",
    "meetingPoint": "Thu: Gate 4, The Kallang / Sports Hub; Sat: downtown/rotating (posted on Telegram)",
    "latitude": 1.303,
    "longitude": 103.8745,
    "usualSchedule": "Thu evening (Toasted Thursday intervals) & Sat morning (Kaya Run long run)",
    "scheduleDays": [
      "thu",
      "sat"
    ],
    "scheduleTimeOfDay": [
      "evening",
      "weekend"
    ],
    "paceOrLevel": "All abilities ('Never Too Slow') - Thu structured interval workouts, Sat social long runs",
    "priceType": "free",
    "priceDetails": "Free community runs; details and sign-up via Telegram/Instagram",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "telegram",
    "communityLink": "https://t.me/runwithffrc",
    "websiteUrl": "https://www.fastandfree.sg/",
    "instagramHandle": "fastandfree.rc",
    "sourceUrl": "https://www.fastandfree.sg/",
    "sourceLabel": "Official website",
    "coverImage": "/images/communities/fast-and-free-running-club.jpg",
    "description": "An inclusive Singapore run club (\"Never Too Slow\") founded in 2022, with Thursday interval sessions at The Kallang and a social Saturday \"Kaya Run\".",
    "bestFor": "Runners who want a big, friendly crowd and a mix of workouts and social runs.",
    "whatToExpect": "Thursday sessions meet at Gate 4, The Kallang. Saturday meeting points rotate and are posted on Telegram, so join the channel first.",
    "vibeTags": [
      "run-club",
      "intervals",
      "social",
      "kallang"
    ]
  },
  {
    "slug": "run-alone-running-club",
    "name": "Run Alone Running Club (RARC)",
    "category": "running",
    "region": "marina-bay",
    "usualArea": "Marina Bay Waterfront",
    "meetingPoint": "Red Dot Design Museum, Marina Bay",
    "latitude": 1.2865,
    "longitude": 103.859,
    "usualSchedule": "Fri 7:30 PM & Sat 7:30 AM",
    "scheduleDays": [
      "fri",
      "sat"
    ],
    "scheduleTimeOfDay": [
      "evening",
      "weekend"
    ],
    "paceOrLevel": "All paces — casual 5K social & coffee runs",
    "priceType": "free",
    "priceDetails": "Free community runs; post-run coffee is pay-your-own",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "telegram",
    "communityLink": "https://t.me/runalonerunningclub",
    "instagramHandle": "runalone_runningclub",
    "sourceUrl": "https://www.instagram.com/runalone_runningclub/",
    "sourceLabel": "Official Instagram",
    "coverImage": "/images/communities/run-alone-running-club.jpg",
    "description": "A Marina Bay run club founded in July 2024 for people who would otherwise run alone, with Friday evening runs and Saturday morning coffee runs.",
    "bestFor": "Solo runners looking for an easy way into a regular group.",
    "whatToExpect": "Runs start outside the Red Dot Design Museum. Check Telegram or Instagram for the week’s plan before heading down.",
    "vibeTags": [
      "solo-friendly",
      "coffee-run",
      "marina-bay"
    ]
  },
  {
    "slug": "easy-pace-run-club",
    "name": "Easy Pace* Run Club",
    "category": "running",
    "region": "islandwide",
    "usualArea": "Rotating (e.g. Marina Bay, East Coast Park)",
    "meetingPoint": "Rotating venue, posted on Instagram / Telegram before each run",
    "latitude": 1.288,
    "longitude": 103.859,
    "usualSchedule": "Fortnightly social runs (day/time vary - posted on Instagram/Telegram)",
    "scheduleDays": [
      "sat",
      "sun"
    ],
    "scheduleTimeOfDay": [
      "weekend"
    ],
    "paceOrLevel": "Easy/conversational pace groups for all levels, plus a walking group",
    "priceType": "free",
    "priceDetails": "Free social runs; register via link in Instagram bio / Telegram t.me/easypacerunclub",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "instagram",
    "communityLink": "https://www.instagram.com/easypaceonly/",
    "websiteUrl": "https://easypaceonly.com/",
    "instagramHandle": "easypaceonly",
    "sourceUrl": "https://easypaceonly.com/",
    "sourceLabel": "Official website",
    "coverImage": "/images/communities/easy-pace-run-club.jpg",
    "description": "A non-competitive running and walking club founded in July 2024, built around easy, conversational paces. Runs happen about every two weeks at rotating venues.",
    "bestFor": "Beginners, casual joggers and walkers who find pace-focused clubs intimidating.",
    "whatToExpect": "Easy and walking groups so nobody is left behind. Register through the link in their Instagram bio.",
    "vibeTags": [
      "easy-pace",
      "walkers-welcome",
      "beginners"
    ]
  },
  {
    "slug": "slowflo-run-club",
    "name": "Slowflo Run Club",
    "category": "running",
    "region": "islandwide",
    "usualArea": "Check Instagram for each run",
    "meetingPoint": "Posted on Instagram before each run",
    "latitude": 1.29,
    "longitude": 103.85,
    "usualSchedule": "Thu & Sun (times posted on Instagram)",
    "scheduleDays": [
      "thu",
      "sun"
    ],
    "scheduleTimeOfDay": [
      "evening",
      "weekend"
    ],
    "paceOrLevel": "Built for beginners and easygoing runners",
    "priceType": "free",
    "priceDetails": "Free weekly runs; café hangouts optional",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "instagram",
    "communityLink": "https://www.instagram.com/slowflo.rc/",
    "instagramHandle": "slowflo.rc",
    "sourceUrl": "https://www.instagram.com/slowflo.rc/",
    "sourceLabel": "Official Instagram",
    "coverImage": "/images/communities/slowflo-run-club.jpg",
    "description": "A relaxed Singapore run club (\"cruise the miles, own the flow\") aimed at beginners and easygoing runners, running on Thursdays and Sundays.",
    "bestFor": "New runners who want an unhurried, social pace.",
    "whatToExpect": "Sign up through the form in their Instagram bio; times and meeting points are posted there.",
    "vibeTags": [
      "slow-run",
      "beginner-friendly"
    ]
  },
  {
    "slug": "offform",
    "name": "OFF:FORM",
    "category": "running",
    "region": "islandwide",
    "usualArea": "Rotating - Clarke Quay, Orchard, Chinatown, East Coast",
    "meetingPoint": "Rotating partner venues (e.g. CQ @ Clarke Quay, 313@somerset, Ann Siang Hill, East Coast Rd)",
    "latitude": 1.2905,
    "longitude": 103.8465,
    "usualSchedule": "Sun ~7:30 AM (social runs; check IG for each run)",
    "scheduleDays": [
      "sun"
    ],
    "scheduleTimeOfDay": [
      "weekend"
    ],
    "paceOrLevel": "Not performance-focused - easy social 5K runs, all levels; fashion-first, queer-friendly",
    "priceType": "free",
    "priceDetails": "Free social runs, no registration needed (some partner/festival events ticketed via Luma)",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "instagram",
    "communityLink": "https://www.instagram.com/weareoffform/",
    "instagramHandle": "weareoffform",
    "websiteUrl": "https://weareoffform.com/faq",
    "sourceUrl": "https://weareoffform.com/faq",
    "sourceLabel": "Official FAQ & Instagram",
    "coverImage": "/images/communities/offform.jpg",
    "description": "A fashion-first, queer-friendly Singapore social run club (founded Aug 2025) with themed Sunday runs at rotating venues, often with brand partners.",
    "bestFor": "Social runners who care more about the vibe than the pace.",
    "whatToExpect": "Easy social 5K from a different partner venue each time. Check Instagram for the location; most runs are free with no registration.",
    "vibeTags": [
      "social-run",
      "fashion",
      "queer-friendly"
    ]
  },
  {
    "slug": "founders-running-club-singapore",
    "name": "Founders Running Club Singapore",
    "category": "running",
    "region": "central",
    "usualArea": "River Valley / Robertson Quay",
    "meetingPoint": "SQ Collective, 65 Mohamed Sultan Road (occasionally The Sail @ Marina Bay)",
    "latitude": 1.293,
    "longitude": 103.8405,
    "usualSchedule": "Sat 8:00-8:30 AM (weekly, per Meetup)",
    "scheduleDays": [
      "sat"
    ],
    "scheduleTimeOfDay": [
      "weekend"
    ],
    "paceOrLevel": "Easy social run - founders, investors, startup folks; all levels",
    "priceType": "free",
    "priceDetails": "Free weekly run; buy your own post-run coffee",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "meetup",
    "communityLink": "https://www.meetup.com/founders-running-club-singapore/",
    "sourceUrl": "https://www.meetup.com/founders-running-club-singapore/",
    "sourceLabel": "Official Meetup page",
    "coverImage": null,
    "description": "The Singapore chapter of the global Founders Running Club: easy Saturday runs for founders, investors and people in startups.",
    "bestFor": "Founders and startup folks who want low-key weekend networking on the move.",
    "whatToExpect": "Small groups (often under 10). Check Meetup for the next date, as runs were quiet after October 2026.",
    "vibeTags": [
      "founders",
      "networking",
      "small-group"
    ]
  },
  {
    "slug": "east-coast-park-parkrun",
    "name": "East Coast Park parkrun",
    "category": "running",
    "region": "east",
    "usualArea": "East Coast Park",
    "meetingPoint": "East Coast Park Car Park B1",
    "latitude": 1.3016,
    "longitude": 103.9082,
    "usualSchedule": "Every Sat 7:30 AM",
    "scheduleDays": [
      "sat"
    ],
    "scheduleTimeOfDay": [
      "weekend"
    ],
    "paceOrLevel": "All paces — walkers, joggers, and sub-20 5K runners welcome",
    "priceType": "free",
    "priceDetails": "Free - register once with parkrun and bring your barcode; post-run coffee at Starbucks Parkland Green",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "website",
    "communityLink": "https://www.parkrun.sg/eastcoastpark/",
    "websiteUrl": "https://www.parkrun.sg/eastcoastpark/",
    "sourceUrl": "https://www.parkrun.sg/eastcoastpark/",
    "sourceLabel": "parkrun Singapore",
    "coverImage": "/images/communities/east-coast-park-parkrun.jpg",
    "description": "A free, weekly, timed 5K community run along the flat, breezy waterfront path of East Coast Park—open to every age and pace.",
    "bestFor": "Beginners, solo runners, families, and anyone who wants a guaranteed Saturday morning 5K.",
    "whatToExpect": "Register once with parkrun and bring your barcode to get a time. Walk, jog or run.",
    "vibeTags": [
      "5k",
      "timed",
      "waterfront",
      "walkers-welcome"
    ]
  },
  {
    "slug": "west-coast-park-parkrun",
    "name": "West Coast Park parkrun",
    "category": "running",
    "region": "west",
    "usualArea": "West Coast & Clementi",
    "meetingPoint": "Amphitheatre at the southern end of the Open Space, West Coast Park (other side of the playground from Car Park 3 & McDonald's)",
    "latitude": 1.2925,
    "longitude": 103.765,
    "usualSchedule": "Every Sat 7:30 AM",
    "scheduleDays": [
      "sat"
    ],
    "scheduleTimeOfDay": [
      "weekend"
    ],
    "paceOrLevel": "All paces — walkers and beginners warmly welcomed",
    "priceType": "free",
    "priceDetails": "100% free forever — one-time parkrun barcode registration",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "website",
    "communityLink": "https://www.parkrun.sg/westcoastpark/",
    "websiteUrl": "https://www.parkrun.sg/westcoastpark/",
    "sourceUrl": "https://www.parkrun.sg/westcoastpark/",
    "sourceLabel": "parkrun Singapore",
    "coverImage": "/images/communities/west-coast-park-parkrun.jpg",
    "description": "Free, volunteer-run timed 5K every Saturday morning at West Coast Park.",
    "bestFor": "West-side residents and beginners who want a low-pressure, welcoming 5K.",
    "whatToExpect": "Briefing at the Amphitheatre; the run starts on the footpath outside McDonald’s. Register once with parkrun and bring your barcode.",
    "vibeTags": [
      "5k",
      "west-side",
      "walkers-welcome"
    ]
  },
  {
    "slug": "bishan-parkrun",
    "name": "Bishan parkrun",
    "category": "running",
    "region": "north-east",
    "usualArea": "Bishan & Ang Mo Kio",
    "meetingPoint": "Shelter near Bishan Park Dog Run Area, 250m east of Car Park A (1380 Ang Mo Kio Ave 1)",
    "latitude": 1.3628,
    "longitude": 103.8435,
    "usualSchedule": "Every Sat 7:30 AM",
    "scheduleDays": [
      "sat"
    ],
    "scheduleTimeOfDay": [
      "weekend"
    ],
    "paceOrLevel": "All paces — walk, jog, or race",
    "priceType": "free",
    "priceDetails": "100% free forever — register once on parkrun.sg",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "website",
    "communityLink": "https://www.parkrun.sg/bishan/",
    "websiteUrl": "https://www.parkrun.sg/bishan/",
    "sourceUrl": "https://www.parkrun.sg/bishan/",
    "sourceLabel": "parkrun Singapore",
    "coverImage": "/images/communities/bishan-parkrun.jpg",
    "description": "Free, volunteer-run timed 5K every Saturday: two anti-clockwise laps of Bishan-Ang Mo Kio Park along the Kallang River. Walk, jog or run, then join the post-run coffee at Grub.",
    "bestFor": "Heartland runners, beginners, and solo movers in Bishan, AMK, and Thomson.",
    "whatToExpect": "Meet at the shelter near the Dog Run Area, 250m east of Car Park A. Register once with parkrun and bring your barcode.",
    "vibeTags": [
      "5k",
      "park",
      "walkers-welcome"
    ]
  },
  {
    "slug": "mr25",
    "name": "MR25",
    "category": "running",
    "region": "central-nature",
    "usualArea": "MacRitchie Reservoir",
    "meetingPoint": "MacRitchie Reservoir: outside the Amenities Centre / Mushroom Cafe (Sun). Weekdays: Bukit Gombak Stadium or Bukit Brown Cemetery main gate",
    "latitude": 1.342,
    "longitude": 103.833,
    "usualSchedule": "Sun 7:00 AM long run (MacRitchie); Tue & Thu 6:30 PM track (Bukit Gombak Stadium); Tue 6:15 PM (Bukit Brown)",
    "scheduleDays": [
      "tue",
      "thu",
      "sun"
    ],
    "scheduleTimeOfDay": [
      "evening",
      "weekend"
    ],
    "paceOrLevel": "Sunday groups run 10.5K, 15K or 20K at a range of paces; membership requires a sub-25-min 5K time trial",
    "priceType": "free_paid",
    "priceDetails": "Training runs are free and open to non-members. Membership is S$40 in the first year (S$20 entrance + S$20 annual) and S$20/yr after, but only after you run the 5K time trial in 25 min or less (women run 4.8K).",
    "beginnerFriendly": false,
    "soloFriendly": true,
    "joinPlatform": "website",
    "communityLink": "https://mr25.org.sg/",
    "websiteUrl": "https://mr25.org.sg/",
    "sourceUrl": "https://mr25.org.sg/",
    "sourceLabel": "Official website",
    "coverImage": "/images/communities/mr25.jpg",
    "description": "Founded in 1976 and one of Singapore's oldest running clubs, MacRitchie Runners 25 hosts free group runs open to everyone, including a Sunday long run around MacRitchie with post-run refreshments. It also stages bimonthly progressive runs, time trials and a year-end ultramarathon.",
    "bestFor": "Runners who want an established club with serious weekly training and long Sunday runs.",
    "whatToExpect": "Sunday groups choose 10.5K, 15K or 20K. Training runs are open to non-members; membership needs a 5K time trial.",
    "vibeTags": [
      "long-runs",
      "macritchie",
      "established-club"
    ]
  },
  {
    "slug": "runninghour",
    "name": "Runninghour",
    "category": "running",
    "region": "marina-bay",
    "usualArea": "Kallang (Sports Hub) & rotating parks",
    "meetingPoint": "Gate 3, Singapore Sports Hub, 100 Plus Promenade (Tue); Saturday runs rotate (e.g. King Albert Park, CBD, MBS)",
    "latitude": 1.302,
    "longitude": 103.875,
    "usualSchedule": "Tue 7:00 PM run (Sports Hub); Sat 7:30 AM run (rotating location); also Wed 7 PM stretch at Tanjong Rhu and Thu 7 PM fitness at Stadium",
    "scheduleDays": [
      "tue",
      "sat"
    ],
    "scheduleTimeOfDay": [
      "evening",
      "weekend"
    ],
    "paceOrLevel": "All paces — inclusive running & guiding for all abilities",
    "priceType": "free",
    "priceDetails": "The website lists no fees. You must register before each session (cut-off 12pm the day before; no walk-ins).",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "website",
    "communityLink": "https://runninghour.com/Activities",
    "websiteUrl": "https://runninghour.com/Activities",
    "sourceUrl": "https://runninghour.com/Activities",
    "sourceLabel": "Official website",
    "coverImage": "/images/communities/runninghour.jpg",
    "description": "An inclusive sports co-operative that pairs runners with special needs with volunteer guides, running weekly from the Sports Hub and on Saturdays at rotating locations.",
    "bestFor": "Anyone who wants purpose-driven runs, whether as a guide or a runner.",
    "whatToExpect": "Register before each session (cut-off 12pm the day before; no walk-ins).",
    "vibeTags": [
      "inclusive",
      "purpose",
      "volunteer"
    ]
  },
  {
    "slug": "singapore-frontrunners",
    "name": "Singapore Frontrunners",
    "category": "running",
    "region": "marina-bay",
    "usualArea": "Kallang & Geylang River (Sports Hub); Saturdays rotate islandwide",
    "meetingPoint": "Stadium MRT Exit A (Thursdays; often Saturdays too, as posted in the weekly schedule)",
    "latitude": 1.3025,
    "longitude": 103.8755,
    "usualSchedule": "Thu 7:00 PM & Sat morning (~7:30-8:00 AM, varies)",
    "scheduleDays": [
      "thu",
      "sat"
    ],
    "scheduleTimeOfDay": [
      "evening",
      "weekend"
    ],
    "paceOrLevel": "All paces: 4K and 7K options, and walkers are welcome",
    "priceType": "free",
    "priceDetails": "Free; no RSVP needed. The weekly run schedule is posted on bit.ly/sgfrweekly",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "website",
    "communityLink": "https://linktr.ee/singaporefrontrunners",
    "telegramUrl": "https://t.me/singaporefrontrunners",
    "sourceUrl": "https://linktr.ee/singaporefrontrunners",
    "sourceLabel": "Official Linktree & Telegram",
    "coverImage": "/images/communities/singapore-frontrunners.jpg",
    "description": "The Singapore chapter of International Front Runners (founded 2014): an LGBTQ+ and ally-welcoming running and walking club.",
    "bestFor": "Anyone looking for a supportive, welcoming crew. Walkers are welcome too.",
    "whatToExpect": "Free, no RSVP. 4K and 7K options. Check the weekly schedule linked from their Linktree.",
    "vibeTags": [
      "inclusive",
      "lgbtq-friendly",
      "walkers-welcome"
    ],
    "instagramHandle": "singaporefrontrunners"
  },
  {
    "slug": "run-jpg",
    "name": "Run.JPG (Run Jolly Pace Group)",
    "category": "running",
    "region": "central",
    "usualArea": "Clarke Quay & Singapore River",
    "meetingPoint": "Riverside Point, Clarke Quay (check Instagram for each run)",
    "latitude": 1.289,
    "longitude": 103.8455,
    "usualSchedule": "Wed evening & Sun (check Instagram for times)",
    "scheduleDays": [
      "wed",
      "sun"
    ],
    "scheduleTimeOfDay": [
      "evening",
      "weekend"
    ],
    "paceOrLevel": "Social 'jolly pace' (~6:10/km or slower); everyone finishes together",
    "priceType": "free",
    "priceDetails": "Free community runs",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "instagram",
    "communityLink": "https://www.instagram.com/run.jpg_/",
    "instagramHandle": "run.jpg_",
    "sourceUrl": "https://www.instagram.com/run.jpg_/",
    "sourceLabel": "Official Instagram",
    "coverImage": "/images/communities/run-jpg.jpg",
    "description": "A laid-back social run crew founded in 2019 ('JPG' = Jolly Pace Group) that runs easy-paced group routes from Clarke Quay and keeps the group together to the finish.",
    "bestFor": "Social runners who want an easy pace and a group that finishes together.",
    "whatToExpect": "Meet at Riverside Point, Clarke Quay. Check Instagram for exact times.",
    "vibeTags": [
      "jolly-pace",
      "social",
      "riverside"
    ]
  },
  {
    "slug": "urban-milers",
    "name": "Urban Milers",
    "category": "running",
    "region": "marina-bay",
    "usualArea": "CBD & Marina Bay",
    "meetingPoint": "The DREAM sign, Marina Bay waterfront (Wednesday runs, per the club's Strava). Weekend run locations are announced on Telegram",
    "latitude": 1.284,
    "longitude": 103.8605,
    "usualSchedule": "Wed 7:00 PM CBD run (most weeks) + occasional Sat 7:00 AM weekend run",
    "scheduleDays": [
      "wed",
      "sat"
    ],
    "scheduleTimeOfDay": [
      "evening",
      "weekend"
    ],
    "paceOrLevel": "Beginner-friendly, with multiple pace groups; CBD routes of about 6-10K",
    "priceType": "free",
    "priceDetails": "Free weekly runs; RSVP via Telegram is requested",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "telegram",
    "communityLink": "https://t.me/urbanmilers",
    "instagramHandle": "urbanmilers",
    "sourceUrl": "https://www.instagram.com/urban.milers/",
    "sourceLabel": "Official Instagram",
    "coverImage": "/images/communities/urban-milers.jpg",
    "description": "A large CBD run crew (8,000+ on Telegram) with Wednesday evening runs around Marina Bay and occasional Saturday morning runs.",
    "bestFor": "Office workers who want a regular midweek run after work.",
    "whatToExpect": "Meet at the DREAM sign on the Marina Bay waterfront. RSVP on Telegram. Runs pause over the year-end break and resume in January.",
    "vibeTags": [
      "cbd",
      "after-work",
      "social"
    ]
  },
  {
    "slug": "pickleball-players-singapore",
    "name": "Pickleball Players Singapore",
    "category": "racquet-sports",
    "region": "islandwide",
    "usualArea": "Islandwide courts",
    "meetingPoint": "Varies by game: neighbourhood & community courts islandwide (e.g. Bedok North, Yishun, Jalan Kayu, CSC Tessensohn), booked through Reclub",
    "latitude": 1.3168,
    "longitude": 103.8832,
    "usualSchedule": "Games most days, including daytime, evening (6-10 PM) and weekend slots; each organiser posts sessions on Reclub",
    "scheduleDays": [
      "mon",
      "tue",
      "wed",
      "thu",
      "fri",
      "sat",
      "sun"
    ],
    "scheduleTimeOfDay": [
      "morning",
      "evening",
      "weekend"
    ],
    "paceOrLevel": "All levels: games are labelled by level (beginner rally games up to 2.9+/high-intermediate)",
    "priceType": "free_paid",
    "priceDetails": "Usually S$4-13 per player per session (court split); a few listings are free or priced higher",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "reclub",
    "communityLink": "https://reclub.co/clubs/@pickleball-players-sg",
    "sourceUrl": "https://reclub.co/clubs/@pickleball-players-sg",
    "sourceLabel": "Reclub Singapore",
    "coverImage": null,
    "description": "A large Reclub community (about 12,900 members) where many independent organisers post open pickleball games on courts across Singapore. You pick a session by area, time and level and book a slot.",
    "bestFor": "Solo players who want to find a game near them at almost any time.",
    "whatToExpect": "Join the club on Reclub, pick a session by area, time and level, then book and pay the organiser.",
    "vibeTags": [
      "pickleball",
      "reclub",
      "open-play"
    ]
  },
  {
    "slug": "singapore-pickleball-meetup-group",
    "name": "Singapore Pickleball Meetup Group",
    "category": "racquet-sports",
    "region": "north-east",
    "usualArea": "Punggol (weeknights) & Bukit Panjang (Sunday classes)",
    "meetingPoint": "Sheltered court at 10 Tebing Lane, Punggol (Singapore 828836)",
    "latitude": 1.405,
    "longitude": 103.908,
    "usualSchedule": "Mondays 7:00–9:00 PM open play (Tebing Lane); Sunday 3 PM beginner classes near Segar LRT / ARK Sports Village, Bukit Panjang",
    "scheduleDays": [
      "mon",
      "sun"
    ],
    "scheduleTimeOfDay": [
      "evening",
      "weekend"
    ],
    "paceOrLevel": "Open social play for all levels; separate paid beginner classes",
    "priceType": "paid",
    "priceDetails": "S$10 early-bird / S$12 per person for Monday play (PayNow to host); Sunday beginner class S$40 incl. paddle",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "meetup",
    "communityLink": "https://www.meetup.com/singapore-pickleball-meetup-group/",
    "sourceUrl": "https://www.meetup.com/singapore-pickleball-meetup-group/events/",
    "sourceLabel": "Meetup Singapore",
    "coverImage": "/images/communities/singapore-pickleball-meetup-group.jpg",
    "description": "A small Meetup-run pickleball group (~450 members) with a weekly Monday-night social session on a sheltered court in Punggol, plus paid beginner classes in Bukit Panjang on Sundays.",
    "bestFor": "Players in the north-east who want a regular weeknight game.",
    "whatToExpect": "RSVP on Meetup and pay the host by PayNow. Beginners can book the separate Sunday class, which includes a paddle.",
    "vibeTags": [
      "pickleball",
      "punggol",
      "weekly"
    ]
  },
  {
    "slug": "the-cage-padel-tribe",
    "name": "The Cage Padel Tribe",
    "category": "racquet-sports",
    "region": "central",
    "usualArea": "Dempsey Hill",
    "meetingPoint": "The Cage Padel Tribe, 10A Harding Road, Dempsey (4 outdoor panoramic courts)",
    "latitude": 1.305,
    "longitude": 103.8105,
    "usualSchedule": "Sun 4:00–6:00 PM 'Sunday Evening Socials' open play; Mon 4 PM & 5:30 PM Ladies Socials (plus paid clinics)",
    "scheduleDays": [
      "mon",
      "sun"
    ],
    "scheduleTimeOfDay": [
      "evening",
      "weekend"
    ],
    "paceOrLevel": "Beginner to low-intermediate socials (Playtomic level ~0.5–2.5)",
    "priceType": "paid",
    "priceDetails": "S$38 per player per social, booked on Playtomic",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "website",
    "communityLink": "https://playtomic.com/clubs/the-cage-padel-tribe",
    "sourceUrl": "https://playtomic.com/clubs/the-cage-padel-tribe",
    "sourceLabel": "Padel SG Community Directory",
    "coverImage": null,
    "description": "Outdoor padel venue in Dempsey Hill whose weekly Sunday evening socials and Monday ladies socials let solo players book a slot and get matched into games.",
    "bestFor": "Beginners who want to play padel outdoors and get matched with other players.",
    "whatToExpect": "Book a social slot on Playtomic and come solo. Note: this is a commercial venue, not a volunteer club.",
    "vibeTags": [
      "padel",
      "dempsey",
      "outdoor",
      "venue"
    ]
  },
  {
    "slug": "chill-movement",
    "name": "Chill Movement",
    "category": "social-fitness",
    "region": "islandwide",
    "usualArea": "Rotating venues across Singapore (rooftop bars, beach clubs, padel/pickleball courts)",
    "meetingPoint": "Changes per event (past: Nova Sky Bar, Tanjong Beach Club, Rooftop at QT, Mortar & Pestle, The Padel Co. Bugis, Boulder Movement)",
    "latitude": 1.283,
    "longitude": 103.851,
    "usualSchedule": "Roughly monthly ticketed pop-up events — see Upcoming Events on website",
    "scheduleDays": [
      "sat",
      "sun"
    ],
    "scheduleTimeOfDay": [
      "weekend"
    ],
    "paceOrLevel": "All fitness levels — outdoor sweat, mobility, breathwork & ice baths",
    "priceType": "paid",
    "priceDetails": "Ticketed per event (price varies); founding-membership waitlist open",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "whatsapp",
    "communityLink": "https://chat.whatsapp.com/FbYTRdGGZMFE7FIA6ZsLe8",
    "websiteUrl": "https://www.chillmovement.sg/",
    "instagramHandle": "chillmovementsg",
    "sourceUrl": "https://www.chillmovement.sg/",
    "sourceLabel": "Official website & Instagram",
    "coverImage": "/images/communities/chill-movement.jpg",
    "description": "A Singapore social wellness collective throwing roughly monthly pop-up events — rooftop sweat sessions, recovery and ice baths, padel and pickleball socials — with DJs and a big social crowd.",
    "bestFor": "People who want a workout that doubles as a night out or a social event.",
    "whatToExpect": "Events are roughly monthly and ticketed. Join the WhatsApp community to hear about the next one.",
    "vibeTags": [
      "social-wellness",
      "events",
      "ice-baths",
      "music"
    ]
  },
  {
    "slug": "fitfam-singapore",
    "name": "FitFam Singapore",
    "category": "social-fitness",
    "region": "marina-bay",
    "usualArea": "Kallang (Singapore Sports Hub)",
    "meetingPoint": "Singapore Sports Hub / National Stadium",
    "latitude": 1.304,
    "longitude": 103.8745,
    "usualSchedule": "Tuesdays 7:00 PM (bootcamp/HIIT, ~90 min)",
    "scheduleDays": [
      "tue"
    ],
    "scheduleTimeOfDay": [
      "evening"
    ],
    "paceOrLevel": "All fitness levels — scalable bodyweight HIIT & partner circuits",
    "priceType": "free",
    "priceDetails": "100% free volunteer-led workouts — zero membership, zero sales pitch",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "meetup",
    "communityLink": "https://www.meetup.com/fitfamsingapore/",
    "websiteUrl": "https://www.wefitfam.com/",
    "sourceUrl": "https://www.wefitfam.com/singapore",
    "sourceLabel": "Official website",
    "coverImage": "/images/communities/fitfam-singapore.jpg",
    "description": "The Singapore chapter of FitFam: free, volunteer-led outdoor bootcamp workouts every Tuesday at the Sports Hub.",
    "bestFor": "Anyone who wants a free, welcoming group workout after work.",
    "whatToExpect": "About 90 minutes of bootcamp/HIIT. RSVP on Meetup and bring water and a mat.",
    "vibeTags": [
      "free",
      "volunteer-led",
      "bootcamp"
    ],
    "instagramHandle": "fitfam_sg"
  },
  {
    "slug": "caliversity",
    "name": "Caliversity",
    "category": "social-fitness",
    "region": "islandwide",
    "usualArea": "Heartland HDB Fitness Corners Islandwide",
    "meetingPoint": "Fitness corners: Boon Lay (beside Blk 685A), Bukit Panjang (between Hillion Mall & Petir LRT), Punggol Waterway Park, Redhill (across Redhill MRT), Ubi (358C Ubi Rd 3), Bukit Canberra ActiveSG (Sembawang)",
    "latitude": 1.4,
    "longitude": 103.903,
    "usualSchedule": "Mon 6:30–8:30 PM Boon Lay; Tue 5–7 PM Bukit Panjang; Wed 6–8 PM Punggol; Thu 4–6 PM Redhill; Fri 6:30–8:30 PM Ubi; Sat 2–4 PM Bukit Canberra",
    "scheduleDays": [
      "mon",
      "tue",
      "wed",
      "thu",
      "fri",
      "sat"
    ],
    "scheduleTimeOfDay": [
      "evening",
      "weekend"
    ],
    "paceOrLevel": "All ages & levels — first pull-up progressions to handstands",
    "priceType": "free",
    "priceDetails": "Free grassroots HDB fitness-corner meetups across Singapore",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "telegram",
    "communityLink": "https://t.me/+YJFMhwLdFrMxMGY1",
    "websiteUrl": "https://caliversity.com/",
    "instagramHandle": "caliversity",
    "sourceUrl": "https://caliversity.com/",
    "sourceLabel": "Official website",
    "coverImage": "/images/communities/caliversity.jpg",
    "description": "A free, community-run calisthenics group that trains at neighbourhood fitness corners six days a week, from Boon Lay to Punggol.",
    "bestFor": "Beginners and bodyweight fans who want to train with others for free.",
    "whatToExpect": "Pick the fitness corner nearest you. Regulars help newcomers scale pull-ups and dips. The schedule is posted on Telegram.",
    "vibeTags": [
      "calisthenics",
      "free",
      "heartland"
    ]
  },
  {
    "slug": "r-movement",
    "name": "R Movement",
    "category": "social-fitness",
    "region": "central",
    "usualArea": "Central Singapore (rotating: Botanic Gardens, Redhill, Mount Faber, Telok Ayer Park)",
    "meetingPoint": "Rotates per event — e.g. Botanic Gardens MRT Exit A, Redhill MRT, HarbourFront MRT; women's yoga at Telok Ayer Park",
    "latitude": 1.315,
    "longitude": 103.816,
    "usualSchedule": "Roughly monthly Sunday 9:00 AM 'Urban Reset' walks (~2 hrs); Sunday 'Sunday Reset: Yoga for Women' sessions every few weeks (next: Sun 20 Dec 2026, Telok Ayer Park)",
    "scheduleDays": [
      "sun"
    ],
    "scheduleTimeOfDay": [
      "weekend"
    ],
    "paceOrLevel": "Easy / beginner-friendly — relaxed urban & park walks; gentle outdoor yoga (women only)",
    "priceType": "free_paid",
    "priceDetails": "Urban Reset walks are free (RSVP on Luma, limited spots); women's yoga is about $5 on Luma",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "luma",
    "communityLink": "https://luma.com/user/usr-T6lc5A8nIIdp5Dq",
    "sourceUrl": "https://luma.com/er1n16au",
    "sourceLabel": "Luma Singapore",
    "coverImage": "/images/communities/r-movement.jpg",
    "description": "A community initiative running free \"Urban Reset\" walks about once a month on Sunday mornings, plus women-only outdoor yoga.",
    "bestFor": "People who want gentle outdoor movement and conversation, not an intense workout.",
    "whatToExpect": "A relaxed 2-hour walk on a different route each time. RSVP on Luma, as spots are limited.",
    "vibeTags": [
      "social-walk",
      "yoga",
      "luma"
    ],
    "instagramHandle": "rmovement.co"
  },
  {
    "slug": "singapore-sosh-pilates",
    "name": "Singapore Sosh (occasional outdoor Pilates)",
    "category": "pilates",
    "region": "islandwide",
    "usualArea": "Central Singapore (venue varies per event)",
    "meetingPoint": "Varies per event; address shared after approval on Luma",
    "latitude": 1.301,
    "longitude": 103.912,
    "usualSchedule": "Occasional: outdoor Pilates has been a one-off (Pilates in the Park, East Coast Park, 21 Mar 2026). Other ticketed events several times a month",
    "scheduleDays": [
      "sat",
      "sun"
    ],
    "scheduleTimeOfDay": [
      "weekend"
    ],
    "paceOrLevel": "Beginner-friendly, women-only social club",
    "priceType": "paid",
    "priceDetails": "Ticketed per event on Luma (approval required); e.g. Pilates in the Park $27, Porsche Studio mat pilates $60, ballet barre $33",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "luma",
    "communityLink": "https://luma.com/singaporesosh",
    "instagramHandle": "singaporesosh",
    "sourceUrl": "https://luma.com/singaporesosh",
    "sourceLabel": "Instagram & Luma",
    "coverImage": "/images/communities/singapore-sosh-pilates.jpg",
    "description": "A women-only social club that hosts ticketed fitness mornings and supper clubs. It has run outdoor mat Pilates in East Coast Park, but only as an occasional event.",
    "bestFor": "Women who want to meet people through small social fitness events.",
    "whatToExpect": "Follow the Luma calendar for the next Pilates date. Events need approval and a ticket; the venue address is shared after approval.",
    "vibeTags": [
      "occasional",
      "women-only",
      "mat-pilates",
      "luma"
    ]
  },
  {
    "slug": "social-bellas-pilates",
    "name": "The Social Bellas (occasional outdoor Pilates)",
    "category": "pilates",
    "region": "islandwide",
    "usualArea": "Central Singapore (venue varies)",
    "meetingPoint": "Varies per event (posted on Luma)",
    "latitude": 1.34,
    "longitude": 103.8705,
    "usualSchedule": "Irregular women's social events several times a month; outdoor mat pilates held only twice (Sat 18 Apr 2026 Bidadari Park; Fri 1 May 2026 Fort Canning, 9–11am)",
    "scheduleDays": [
      "sat"
    ],
    "scheduleTimeOfDay": [
      "weekend"
    ],
    "paceOrLevel": "All levels — relaxed 45-min mat pilates (when offered); women only",
    "priceType": "paid",
    "priceDetails": "Ticketed on Luma; Outdoor Mat Pilates was $35 (brunch not included)",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "luma",
    "communityLink": "https://luma.com/user/thesocialbellas",
    "sourceUrl": "https://luma.com/user/thesocialbellas",
    "sourceLabel": "Luma Singapore",
    "coverImage": "/images/communities/social-bellas-pilates.jpg",
    "description": "A women's social club helping newcomers make friends in Singapore through brunches, walks, workshops and occasional outdoor mat pilates mornings.",
    "bestFor": "Women new to Singapore who want to make friends.",
    "whatToExpect": "Outdoor Pilates has only run twice (Apr and May 2026), so watch Luma for the next one. Other events include walks, brunches and pickleball.",
    "vibeTags": [
      "occasional",
      "women-only",
      "mat-pilates",
      "luma"
    ],
    "instagramHandle": "thesocialbellas.sg"
  },
  {
    "slug": "padel-game-match-social",
    "name": "Padel SG – Game Match Social",
    "category": "racquet-sports",
    "region": "central",
    "usualArea": "Havelock / River Valley (weeknights), Expo (Saturdays)",
    "meetingPoint": "Prime Padel rooftop courts, Grand Copthorne Waterfront, 392 Havelock Rd (Sat sessions at TSA Expo)",
    "latitude": 1.289,
    "longitude": 103.836,
    "usualSchedule": "Wed & Thu 8–10 PM, Fri 7 PM (Havelock); Sat 11 AM (Expo)",
    "scheduleDays": [
      "wed",
      "thu",
      "fri",
      "sat"
    ],
    "scheduleTimeOfDay": [
      "evening",
      "weekend"
    ],
    "paceOrLevel": "Beginner to intermediate; Fast4, Americano and ladies fixed-pair formats",
    "priceType": "paid",
    "priceDetails": "About S$32 per player for a 2-hour session",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "reclub",
    "communityLink": "https://reclub.co/clubs/@padel-game-match-social",
    "instagramHandle": "game.match.social",
    "sourceUrl": "https://reclub.co/clubs/@padel-game-match-social",
    "sourceLabel": "Reclub club page",
    "coverImage": "/images/communities/padel-game-match-social.jpg",
    "description": "A volunteer-hosted padel community on Reclub (1,200+ members) running 15–30 social sessions a month, mostly on outdoor rooftop courts at Havelock.",
    "bestFor": "Solo beginners and improvers who want to be matched into games.",
    "whatToExpect": "Request a slot on Reclub; you may be waitlisted. Pay once confirmed.",
    "vibeTags": [
      "padel",
      "outdoor",
      "reclub",
      "social"
    ]
  },
  {
    "slug": "badminton-serangoon",
    "name": "Badminton@Serangoon",
    "category": "racquet-sports",
    "region": "north-east",
    "usualArea": "Serangoon",
    "meetingPoint": "Braddell Heights Community Club, 50 Serangoon Ave 2 (indoor hall)",
    "latitude": 1.35,
    "longitude": 103.8705,
    "usualSchedule": "Tue & Fri 7:30–9:30 PM; Sat 2:30 PM; Sun 10:30 AM & 12:30 PM",
    "scheduleDays": [
      "tue",
      "fri",
      "sat",
      "sun"
    ],
    "scheduleTimeOfDay": [
      "evening",
      "weekend"
    ],
    "paceOrLevel": "Tue/Sat/Sun: high beginner to low intermediate. Fri: mid to high intermediate",
    "priceType": "paid",
    "priceDetails": "S$10 per 2-hour session",
    "beginnerFriendly": true,
    "soloFriendly": true,
    "joinPlatform": "meetup",
    "communityLink": "https://www.meetup.com/badminton-serangoon/",
    "sourceUrl": "https://www.meetup.com/badminton-serangoon/",
    "sourceLabel": "Meetup group",
    "coverImage": null,
    "description": "An independent Meetup badminton group (970+ members) playing social doubles several times a week at a community club in Serangoon.",
    "bestFor": "Solo players who can already rally and want regular doubles games.",
    "whatToExpect": "RSVP on Meetup for a session that matches your level. Played indoors in a community club hall.",
    "vibeTags": [
      "badminton",
      "doubles",
      "indoor",
      "meetup"
    ]
  }
]

async function main() {
  const singapore = await prisma.city.upsert({
    where: { slug: 'singapore' },
    create: {
      name: 'Singapore',
      slug: 'singapore',
      country: 'Singapore',
      countryCode: 'SG',
      timezone: 'Asia/Singapore',
      latitude: 1.3521,
      longitude: 103.8198,
      isLaunched: true,
    },
    update: {
      isLaunched: true,
    },
    select: { id: true },
  })

  const activeSlugs = new Set()

  for (const item of COMMUNITIES) {
    activeSlugs.add(item.slug)
    await prisma.community.upsert({
      where: { slug: item.slug },
      create: {
        name: item.name,
        slug: item.slug,
        description: item.description,
        category: item.category,
        cityId: singapore.id,
        region: item.region,
        usualArea: item.usualArea,
        meetingPoint: item.meetingPoint,
        latitude: item.latitude,
        longitude: item.longitude,
        usualSchedule: item.usualSchedule,
        scheduleDays: item.scheduleDays,
        scheduleTimeOfDay: item.scheduleTimeOfDay,
        paceOrLevel: item.paceOrLevel,
        priceType: item.priceType,
        priceDetails: item.priceDetails,
        beginnerFriendly: item.beginnerFriendly,
        soloFriendly: item.soloFriendly,
        bestFor: item.bestFor,
        whatToExpect: item.whatToExpect,
        vibeTags: item.vibeTags,
        joinPlatform: item.joinPlatform,
        communityLink: item.communityLink,
        websiteUrl: item.websiteUrl ?? null,
        instagramHandle: item.instagramHandle ?? null,
        stravaUrl: item.stravaUrl ?? null,
        telegramUrl: item.telegramUrl ?? null,
        whatsappUrl: item.whatsappUrl ?? null,
        sourceUrl: item.sourceUrl,
        sourceLabel: item.sourceLabel,
        coverImage: item.coverImage,
        isSeeded: true,
        isActive: true,
        moderationStatus: 'LIVE',
        isVerified: true,
        verificationStatus: 'VERIFIED',
        lastVerifiedAt: VERIFIED_DATE,
      },
      update: {
        name: item.name,
        description: item.description,
        category: item.category,
        cityId: singapore.id,
        region: item.region,
        usualArea: item.usualArea,
        meetingPoint: item.meetingPoint,
        latitude: item.latitude,
        longitude: item.longitude,
        usualSchedule: item.usualSchedule,
        scheduleDays: item.scheduleDays,
        scheduleTimeOfDay: item.scheduleTimeOfDay,
        paceOrLevel: item.paceOrLevel,
        priceType: item.priceType,
        priceDetails: item.priceDetails,
        beginnerFriendly: item.beginnerFriendly,
        soloFriendly: item.soloFriendly,
        bestFor: item.bestFor,
        whatToExpect: item.whatToExpect,
        vibeTags: item.vibeTags,
        joinPlatform: item.joinPlatform,
        communityLink: item.communityLink,
        websiteUrl: item.websiteUrl ?? null,
        instagramHandle: item.instagramHandle ?? null,
        stravaUrl: item.stravaUrl ?? null,
        telegramUrl: item.telegramUrl ?? null,
        whatsappUrl: item.whatsappUrl ?? null,
        sourceUrl: item.sourceUrl,
        sourceLabel: item.sourceLabel,
        coverImage: item.coverImage,
        isSeeded: true,
        isActive: true,
        moderationStatus: 'LIVE',
        isVerified: true,
        verificationStatus: 'VERIFIED',
        lastVerifiedAt: VERIFIED_DATE,
      },
    })
  }

  // Soft-hide any non-curated / commercial / retired-category rows (data preserved in DB)
  const hiddenLegacy = await prisma.community.updateMany({
    where: {
      slug: { notIn: Array.from(activeSlugs) },
      isActive: true,
    },
    data: {
      isActive: false,
      moderationStatus: 'UNDER_REVIEW',
    },
  })

  const counts = await prisma.community.groupBy({
    by: ['category'],
    where: { isActive: true, moderationStatus: 'LIVE' },
    _count: true,
  })

  console.log(`Seeded ${COMMUNITIES.length} independent/outdoor Singapore communities.`)
  console.log(`Soft-hidden ${hiddenLegacy.count} retired/non-matching rows (preserved in DB).`)
  console.log('Live category breakdown:', counts)
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
