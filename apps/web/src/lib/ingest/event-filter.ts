// Cheap pre-filter so only posts that could announce an event reach the model.
// Most channel traffic is photo albums, race-day cheers and thank-yous.

const TIME_RE = /\b\d{1,2}(?::|\.)?\d{0,2}\s?(?:am|pm)\b|\b(?:[01]?\d|2[0-3])[:.]?[0-5]\d\s?(?:h|hrs|hours)\b|\b(?:[01]?\d|2[0-3]):[0-5]\d\b/i
const DATE_RE =
  /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}\b|\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/i
const DAY_RE =
  /\b(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(?:day|sday|nesday|rsday|urday)?\b|\b(?:today|tonight|tomorrow|tmr|tmrw|this weekend|next week)\b/i
const CHANGE_RE = /\b(?:cancel(?:led|ed|ling)?|postpone[d]?|reschedul(?:e|ed)|called off|wet weather|rained out|no run|no session)\b/i

export const MAX_POST_AGE_DAYS = 21

export interface FilterablePost {
  text: string
  photoUrls: string[]
  postedAt: string
}

/** Why a post is worth extracting, or null to skip it. */
export function eventSignal(post: FilterablePost, now: Date = new Date()): string | null {
  const ageDays = (now.getTime() - Date.parse(post.postedAt)) / 86_400_000
  if (ageDays > MAX_POST_AGE_DAYS) return null

  const text = post.text
  if (CHANGE_RE.test(text)) return 'change'
  const hasTime = TIME_RE.test(text)
  const hasDate = DATE_RE.test(text) || DAY_RE.test(text)
  if (hasTime && hasDate) return 'date+time'
  if (hasTime || hasDate) return hasTime ? 'time' : 'date'
  // A single image with little or no caption is usually a flyer; several images is a photo album.
  if (post.photoUrls.length === 1 && text.length < 400) return 'flyer'
  return null
}
