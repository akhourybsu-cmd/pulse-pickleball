/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { EmailLayout, CTA, Text } from './_layout.tsx'
import { styles } from './styles.ts'

interface Props {
  playerName?: string
  tournamentName?: string
  title?: string
  message?: string
  tournamentUrl?: string
  ctaLabel?: string
}

export const TournamentNotificationEmail = ({
  playerName = 'Player',
  tournamentName = 'your tournament',
  title = 'Tournament update',
  message = '',
  tournamentUrl = 'https://pulsepb.com',
  ctaLabel = 'Open Tournament',
}: Props) => (
  <EmailLayout
    preview={`${tournamentName}: ${title}`}
    eyebrow={tournamentName}
  >
    <Text style={styles.h1}>{title}</Text>
    <Text style={styles.text}>Hi {playerName},</Text>
    <Text style={styles.text}>{message}</Text>
    <CTA href={tournamentUrl} label={ctaLabel} />
  </EmailLayout>
)
