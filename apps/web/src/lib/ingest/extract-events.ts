// Turns one community post (text plus an optional flyer image) into structured events.
// The model only reads and reports; deciding what goes live happens in publish-plan.ts.

import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'

// Override with INGEST_MODEL to trade accuracy for cost.
export const INGEST_MODEL = process.env.INGEST_MODEL || 'claude-opus-5-5'

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

const ExtractionSchema = z.object({
  events: z.array(
    z.object({
      title: z.string().min(1),
      eventDate: z.string().regex(DATE),
      startTime: z.string().regex(TIME).nullable(),
      endTime: z.string().regex(TIME).nullable(),
      place: z.string(),
      note: z.string().nullable(),
      signupUrl: z.string().nullable(),
      confidence: z.enum(['high', 'medium', 'low']),
    }),
  ),
  cancellations: z.array(
    z.object({
      eventDate: z.string().regex(DATE),
      startTime: z.string().regex(TIME).nullable(),
      reason: z.string(),
    }),
  ),
})

export type Extraction = z.infer<typeof ExtractionSchema>
export type ExtractedEvent = Extraction['events'][number]
export type ExtractedCancellation = Extraction['cancellations'][number]

const nullableString = { type: ['string', 'null'] }
const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['events', 'cancellations'],
  properties: {
    events: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'eventDate', 'startTime', 'endTime', 'place', 'note', 'signupUrl', 'confidence'],
        properties: {
          title: { type: 'string' },
          eventDate: { type: 'string', description: 'YYYY-MM-DD, Singapore date' },
          startTime: { ...nullableString, description: 'HH:MM 24h Singapore time, or null if not stated' },
          endTime: { ...nullableString, description: 'HH:MM 24h, or null if not stated' },
          place: { type: 'string', description: 'Meeting point or venue as written; empty string if not stated' },
          note: { ...nullableString, description: 'One short practical line (cost, what to bring, bag drop), or null' },
          signupUrl: { ...nullableString, description: 'Registration link from the post, or null' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
      },
    },
    cancellations: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['eventDate', 'startTime', 'reason'],
        properties: {
          eventDate: { type: 'string', description: 'YYYY-MM-DD of the session that is off' },
          startTime: { ...nullableString, description: 'HH:MM of that session if the post says, else null' },
          reason: { type: 'string' },
        },
      },
    },
  },
}

const SYSTEM = `You read announcements posted by grassroots fitness communities in Singapore and report the sessions people can turn up to.

Each message gives you the community, when the post was written (Singapore time), the post text, and sometimes a flyer image. Details on a flyer count the same as details in the text.

Report an event only when the post invites people to a specific upcoming gathering: a run, a game, a class, a social, a shakeout, a cheer zone. Recaps, thank-yous, photo albums, merchandise drops, results and general hype are not events, so return empty lists for those. A post can announce several events; list each one.

Dates and times: resolve relative wording ("tonight", "this Sat", "tmr") against the post's own date, never today's date. All times are Singapore time. If the post gives a date but no start time, set startTime to null rather than guessing, even if the community's usual schedule suggests one. If you cannot pin the date to a single day, leave the event out.

Confidence is how sure you are that the date, time and place are exactly what the organiser meant. Use "high" when they are stated outright, "medium" when one of them needed a small inference (for example the year, or which Saturday), and "low" when you are reading a blurry flyer or filling a gap.

Report a cancellation when the post says a session on a specific day is off, postponed without a new date, or moved. If it was moved to a new date or time, also report the new slot as an event.

Use the organiser's own wording for the title and place, trimmed of emoji and hype. Never invent a venue, price or link that is not in the post.`

export interface ExtractionInput {
  communityName: string
  usualSchedule?: string | null
  meetingPoint?: string | null
  postedAt: string // ISO
  text: string
  photoUrls: string[]
}

function sgStamp(iso: string): string {
  return new Intl.DateTimeFormat('en-SG', {
    timeZone: 'Asia/Singapore',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))
}

export class ExtractionRefused extends Error {}

let client: Anthropic | null = null

export async function extractEvents(input: ExtractionInput): Promise<Extraction> {
  client ??= new Anthropic()

  const brief = [
    `Community: ${input.communityName}`,
    input.usualSchedule ? `Usual schedule (context only): ${input.usualSchedule}` : null,
    input.meetingPoint ? `Usual meeting point (context only): ${input.meetingPoint}` : null,
    `Posted: ${sgStamp(input.postedAt)} (Singapore time)`,
    '',
    'Post text:',
    input.text || '(no text; see the image)',
  ]
    .filter((line) => line !== null)
    .join('\n')

  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    // At most two images: a flyer is one image, and albums are filtered out before this point.
    ...input.photoUrls.slice(0, 2).map(
      (url): Anthropic.Beta.BetaImageBlockParam => ({ type: 'image', source: { type: 'url', url } }),
    ),
    { type: 'text', text: brief },
  ]

  const response = await client.beta.messages.create({
    model: INGEST_MODEL,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: SYSTEM,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: OUTPUT_SCHEMA } },
    messages: [{ role: 'user', content }],
  })

  if (response.stop_reason === 'refusal') throw new ExtractionRefused('The model declined to read this post.')
  if (response.stop_reason === 'max_tokens') throw new Error('Extraction was cut off before it finished.')

  const text = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('')
  return ExtractionSchema.parse(JSON.parse(text))
}
