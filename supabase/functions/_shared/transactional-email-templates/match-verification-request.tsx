/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { EmailLayout, CTA, DetailBlock, Text } from './_layout.tsx'
import { styles } from './styles.ts'

interface Props {
  recipientName?: string
  submittedByName?: string
  matchSummary?: string
  score?: string
  opponents?: string
  partner?: string
  playedAt?: string
  location?: string
  verifyUrl?: string
}

export const MatchVerificationRequestEmail = ({
  recipientName = 'there',
  submittedByName = 'A player',
  matchSummary,
  score,
  opponents,
  partner,
  playedAt,
  location,
  verifyUrl = 'https://pulsepb.com',
}: Props) => (
  <EmailLayout
    preview="A match has been entered and needs your verification"
    eyebrow="Verification needed"
  >
    <Text style={styles.h1}>Verify your match.</Text>
    <Text style={styles.text}>
      {recipientName}, <strong>{submittedByName}</strong> entered a match result
      that involves you. Please review and confirm the details below.
    </Text>
    <DetailBlock
      rows={[
        ...(matchSummary ? [{ label: 'Match', value: matchSummary }] : []),
        ...(score ? [{ label: 'Score', value: score }] : []),
        ...(partner ? [{ label: 'Partner', value: partner }] : []),
        ...(opponents ? [{ label: 'Opponents', value: opponents }] : []),
        ...(playedAt ? [{ label: 'Played', value: playedAt }] : []),
        ...(location ? [{ label: 'Location', value: location }] : []),
        { label: 'Submitted By', value: submittedByName },
      ]}
    />
    <CTA href={verifyUrl} label="Review & Verify" />
    <Text style={styles.small}>
      If the score looks wrong, you can contest it from the same screen. Matches
      left unverified may auto-confirm after a waiting period.
    </Text>
  </EmailLayout>
)
