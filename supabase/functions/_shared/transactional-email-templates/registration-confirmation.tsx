/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { EmailLayout, CTA, DetailBlock, Text } from './_layout.tsx'
import { styles } from './styles.ts'

interface Props {
  playerName?: string
  eventName?: string
  eventDate?: string
  eventLocation?: string
  divisionName?: string
  teamName?: string
  eventUrl?: string
}

export const RegistrationConfirmationEmail = ({
  playerName = 'Player',
  eventName = 'your event',
  eventDate,
  eventLocation,
  divisionName,
  teamName,
  eventUrl = 'https://pulsepb.com',
}: Props) => (
  <EmailLayout
    preview={`You're registered for ${eventName}`}
    eyebrow="Registration confirmed"
  >
    <Text style={styles.h1}>You're in, {playerName}.</Text>
    <Text style={styles.text}>
      Your registration for <strong>{eventName}</strong> has been received. Details
      below — we'll let you know once it's reviewed.
    </Text>
    <DetailBlock
      rows={[
        ...(eventDate ? [{ label: 'When', value: eventDate }] : []),
        ...(eventLocation ? [{ label: 'Location', value: eventLocation }] : []),
        ...(divisionName ? [{ label: 'Division', value: divisionName }] : []),
        ...(teamName ? [{ label: 'Team', value: teamName }] : []),
      ]}
    />
    <CTA href={eventUrl} label="View Event" />
  </EmailLayout>
)
