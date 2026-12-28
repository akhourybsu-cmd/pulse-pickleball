/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { EmailLayout, CTA, DetailBlock, Text } from './_layout.tsx'
import { styles } from './styles.ts'

interface Props {
  playerName?: string
  eventName?: string
  divisionName?: string
  eventDate?: string
  eventLocation?: string
  eventUrl?: string
}

export const RegistrationApprovedEmail = ({
  playerName = 'Player',
  eventName = 'your event',
  divisionName,
  eventDate,
  eventLocation,
  eventUrl = 'https://pulsepb.com',
}: Props) => (
  <EmailLayout
    preview={`Approved — you're confirmed for ${eventName}`}
    eyebrow="Approved"
  >
    <Text style={styles.h1}>You're confirmed.</Text>
    <Text style={styles.text}>
      {playerName}, your spot in <strong>{eventName}</strong> has been approved.
      See you on the court.
    </Text>
    <DetailBlock
      rows={[
        ...(divisionName ? [{ label: 'Division', value: divisionName }] : []),
        ...(eventDate ? [{ label: 'When', value: eventDate }] : []),
        ...(eventLocation ? [{ label: 'Location', value: eventLocation }] : []),
      ]}
    />
    <CTA href={eventUrl} label="Open Event" />
  </EmailLayout>
)
