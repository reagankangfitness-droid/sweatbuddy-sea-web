import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getAppBaseUrl } from '@/lib/hosted-events'
import { buildEventIcs } from '@/lib/ics'

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params
  const event = await prisma.hostedEvent.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      locationName: true,
      locationUrl: true,
      routeUrl: true,
      latitude: true,
      longitude: true,
      startsAt: true,
      endsAt: true,
    },
  })

  if (!event) {
    return NextResponse.json({ error: 'Event not found' }, { status: 404 })
  }

  const eventUrl = `${getAppBaseUrl(request.url)}/e/${event.slug}`
  const ics = buildEventIcs({
    uid: event.id,
    title: event.title,
    description: event.description,
    location: event.locationName,
    locationUrl: event.locationUrl,
    routeUrl: event.routeUrl,
    latitude: event.latitude,
    longitude: event.longitude,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    eventUrl,
  })

  return new NextResponse(ics, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${event.slug}.ics"`,
      'Cache-Control': 'no-store',
    },
  })
}
