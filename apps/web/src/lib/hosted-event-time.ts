/** Sessions without an explicit end use the same one-hour duration as calendar invites. */
export function hasHostedEventEnded(
  event: { startsAt: Date | string; endsAt?: Date | string | null },
  now: Date = new Date(),
): boolean {
  const endMs = event.endsAt
    ? new Date(event.endsAt).getTime()
    : new Date(event.startsAt).getTime() + 60 * 60 * 1000
  return !Number.isFinite(endMs) || now.getTime() >= endMs
}
