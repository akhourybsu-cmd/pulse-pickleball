/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { EmailLayout, CTA, DetailBlock, Text } from './_layout.tsx'
import { styles } from './styles.ts'

interface Props {
  recipientName?: string
  contesterName?: string
  matchSummary?: string
  reason?: string
  matchUrl?: string
}

export const ContestedMatchAlertEmail = ({
  recipientName = 'Admin',
  contesterName = 'A player',
  matchSummary = 'a recent match',
  reason,
  matchUrl = 'https://pulsepb.com',
}: Props) => (
  <EmailLayout
    preview="A match score has been contested"
    eyebrow="Action needed"
  >
    <Text style={styles.h1}>Match contested.</Text>
    <Text style={styles.text}>
      {recipientName}, <strong>{contesterName}</strong> contested{' '}
      <strong>{matchSummary}</strong>.
    </Text>
    <DetailBlock
      rows={[
        { label: 'Match', value: matchSummary },
        { label: 'Contested By', value: contesterName },
        ...(reason ? [{ label: 'Reason', value: reason }] : []),
      ]}
    />
    <CTA href={matchUrl} label="Review Match" />
  </EmailLayout>
)
