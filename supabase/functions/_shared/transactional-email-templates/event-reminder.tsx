/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { EmailLayout, CTA, DetailBlock, Text } from './_layout.tsx'
import { styles } from './styles.ts'

interface Props {
  playerName?: string
  eventName?: string
  startsIn?: string
  eventDate?: string
  eventLocation?: string
  eventUrl?: string
}

export const EventReminderEmail = ({
  playerName = 'Player',
  eventName = 'your event',
  startsIn = 'soon',
  eventDate,
  eventLocation,
  eventUrl = 'https://pulsepb.com',
}: Props) => (
  <EmailLayout
    preview={`${eventName} starts ${startsIn}`}
    eyebrow="Reminder"
  >
    <Text style={styles.h1}>{eventName} starts {startsIn}.</Text>
    <Text style={styles.text}>
      Hi {playerName} — quick reminder so you don't miss it.
    </Text>
    <DetailBlock
      rows={[
        ...(eventDate ? [{ label: 'When', value: eventDate }] : []),
        ...(eventLocation ? [{ label: 'Location', value: eventLocation }] : []),
      ]}
    />
    <CTA href={eventUrl} label="View Event" />
  </EmailLayout>
)
