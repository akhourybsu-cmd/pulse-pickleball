/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { EmailLayout, CTA, DetailBlock, Text } from './_layout.tsx'
import { styles } from './styles.ts'

interface Props {
  playerName?: string
  tournamentName?: string
  startsIn?: string
  eventDate?: string
  eventLocation?: string
  checkInWindow?: string
  tournamentUrl?: string
}

export const TournamentReminderEmail = ({
  playerName = 'Player',
  tournamentName = 'your tournament',
  startsIn = 'soon',
  eventDate,
  eventLocation,
  checkInWindow,
  tournamentUrl = 'https://pulsepb.com',
}: Props) => (
  <EmailLayout
    preview={`${tournamentName} starts ${startsIn}`}
    eyebrow="Reminder"
  >
    <Text style={styles.h1}>{tournamentName} starts {startsIn}.</Text>
    <Text style={styles.text}>
      {playerName}, here's everything you need for game day.
    </Text>
    <DetailBlock
      rows={[
        ...(eventDate ? [{ label: 'When', value: eventDate }] : []),
        ...(eventLocation ? [{ label: 'Location', value: eventLocation }] : []),
        ...(checkInWindow
          ? [{ label: 'Check-in Window', value: checkInWindow }]
          : []),
      ]}
    />
    <CTA href={tournamentUrl} label="Open Tournament" />
  </EmailLayout>
)
