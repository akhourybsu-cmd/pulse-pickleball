/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { EmailLayout, CTA, DetailBlock, Text } from './_layout.tsx'
import { styles } from './styles.ts'

interface Props {
  playerName?: string
  eventTitle?: string
  eventDate?: string
  eventLocation?: string
  notes?: string
  eventUrl?: string
}

export const CalendarEventConfirmationEmail = ({
  playerName = 'Player',
  eventTitle = 'your booking',
  eventDate,
  eventLocation,
  notes,
  eventUrl = 'https://pulsepb.com',
}: Props) => (
  <EmailLayout
    preview={`Confirmed: ${eventTitle}`}
    eyebrow="Booking Confirmed"
  >
    <Text style={styles.h1}>You're booked, {playerName}.</Text>
    <Text style={styles.text}>
      <strong>{eventTitle}</strong> is on your calendar. Save the details below.
    </Text>
    <DetailBlock
      rows={[
        ...(eventDate ? [{ label: 'When', value: eventDate }] : []),
        ...(eventLocation ? [{ label: 'Location', value: eventLocation }] : []),
        ...(notes ? [{ label: 'Notes', value: notes }] : []),
      ]}
    />
    <CTA href={eventUrl} label="View Booking" />
  </EmailLayout>
)
