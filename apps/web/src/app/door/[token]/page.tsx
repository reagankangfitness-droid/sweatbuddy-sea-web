import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { formatSgEventDateTime, parseEventGroupBuckets } from '@/lib/hosted-events'
import { DoorCheckInClient, type DoorGuestItem } from '@/components/host/DoorCheckInClient'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Door Check-In',
  robots: { index: false, follow: false },
}

interface PageProps {
  params: Promise<{ token: string }>
}

export default async function PacerDoorCheckInPage({ params }: PageProps) {
  const { token } = await params
  if (!token || token.length < 16) {
    notFound()
  }

  const event = await prisma.hostedEvent.findUnique({
    where: { doorToken: token },
    include: {
      host: { select: { name: true, clubName: true } },
      rsvps: {
        where: { status: 'CONFIRMED' },
        orderBy: [{ name: 'asc' }],
        select: {
          id: true,
          ticketCode: true,
          name: true,
          groupLabel: true,
          goingSolo: true,
          checkedInAt: true,
          emergencyContactName: true,
          emergencyContactPhone: true,
        },
      },
    },
  })

  if (!event || event.status === 'ARCHIVED') {
    notFound()
  }

  const { dateLabel, timeLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
  const groupBuckets = parseEventGroupBuckets(event.groupBuckets)
  const hostName = event.host.clubName || event.host.name || 'Host'

  const guests: DoorGuestItem[] = event.rsvps.map((r) => ({
    id: r.id,
    ticketCode: r.ticketCode,
    name: r.name,
    groupLabel: r.groupLabel,
    goingSolo: r.goingSolo,
    checkedInAt: r.checkedInAt ? r.checkedInAt.toISOString() : null,
    emergencyContactName: r.emergencyContactName,
    emergencyContactPhone: r.emergencyContactPhone,
  }))

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#0A0A0A]">
      <DoorCheckInClient
        doorToken={token}
        eventTitle={event.title}
        dateLabel={dateLabel}
        timeLabel={timeLabel}
        locationName={event.locationName}
        hostName={hostName}
        waiverText={event.waiverText}
          requireEmergencyContact={event.requireEmergencyContact}
        groupLabels={groupBuckets.map((b) => b.label)}
        initialGuests={guests}
      />
    </div>
  )
}
