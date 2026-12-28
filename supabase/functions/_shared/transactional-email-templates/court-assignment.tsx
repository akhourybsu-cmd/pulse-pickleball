/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { EmailLayout, CTA, DetailBlock, Text } from './_layout.tsx'
import { styles } from './styles.ts'

interface Props {
  playerName?: string
  courtNumber?: string
  matchTime?: string
  opponentTeam?: string
  divisionName?: string
  eventName?: string
  matchUrl?: string
}

export const CourtAssignmentEmail = ({
  playerName = 'Player',
  courtNumber = '—',
  matchTime,
  opponentTeam,
  divisionName,
  eventName,
  matchUrl = 'https://pulsepb.com',
}: Props) => (
  <EmailLayout
    preview={`Court ${courtNumber} — your match is ready`}
    eyebrow="Court Assignment"
  >
    <Text style={styles.h1}>Court {courtNumber}. You're up.</Text>
    <Text style={styles.text}>
      {playerName}, head to the court. Report within 10 minutes to avoid forfeit.
    </Text>
    <DetailBlock
      rows={[
        { label: 'Court', value: `Court ${courtNumber}` },
        ...(matchTime ? [{ label: 'Time', value: matchTime }] : []),
        ...(opponentTeam ? [{ label: 'Opponent', value: opponentTeam }] : []),
        ...(divisionName ? [{ label: 'Division', value: divisionName }] : []),
        ...(eventName ? [{ label: 'Event', value: eventName }] : []),
      ]}
    />
    <CTA href={matchUrl} label="Open Match" />
  </EmailLayout>
)
