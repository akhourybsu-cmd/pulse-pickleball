/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { EmailLayout, CTA, DetailBlock, Text } from './_layout.tsx'
import { styles } from './styles.ts'

interface Props {
  playerName?: string
  groupName?: string
  eventName?: string
  startsIn?: string
  eventDate?: string
  eventLocation?: string
  eventUrl?: string
}

export const GroupEventReminderEmail = ({
  playerName = 'Player',
  groupName = 'your group',
  eventName = 'an event',
  startsIn = 'soon',
  eventDate,
  eventLocation,
  eventUrl = 'https://pulsepb.com',
}: Props) => (
  <EmailLayout
    preview={`${groupName}: ${eventName} starts ${startsIn}`}
    eyebrow={groupName}
  >
    <Text style={styles.h1}>{eventName} starts {startsIn}.</Text>
    <Text style={styles.text}>
      Hey {playerName} — heads up from <strong>{groupName}</strong>.
    </Text>
    <DetailBlock
      rows={[
        ...(eventDate ? [{ label: 'When', value: eventDate }] : []),
        ...(eventLocation ? [{ label: 'Location', value: eventLocation }] : []),
      ]}
    />
    <CTA href={eventUrl} label="Open Event" />
  </EmailLayout>
)
