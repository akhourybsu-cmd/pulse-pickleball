/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'
import { Body, Button, Container, Head, Heading, Html, Img, Link, Preview, Section, Text } from 'npm:@react-email/components@0.0.22'

interface AccountEmailProps {
  confirmationUrl: string
  recipient: string
}

export const SignupEmail = (props: AccountEmailProps) => <AccountEmail {...props} recovery={false} />
export const RecoveryEmail = (props: AccountEmailProps) => <AccountEmail {...props} recovery />

function AccountEmail({ confirmationUrl, recipient, recovery }: AccountEmailProps & { recovery: boolean }) {
  const title = recovery ? 'Reset your password' : 'Welcome to PULSE'
  const label = recovery ? 'Reset password' : 'Confirm email'
  return <Html lang="en" dir="ltr">
    <Head />
    <Preview>{recovery ? 'Choose a new password for PULSE Pickleball' : 'Confirm your email to get on court'}</Preview>
    <Body style={{ backgroundColor: '#f7f5f0', color: '#1b1d21', fontFamily: 'Arial, Helvetica, sans-serif' }}>
      <Container style={{ maxWidth: '520px', margin: '0 auto', padding: '24px 12px' }}>
        <Section style={{ textAlign: 'center', paddingBottom: '20px' }}>
          <Img src="https://pulsepb.com/pulse-icon-192.png" alt="PULSE Pickleball" width="64" height="64"
            style={{ display: 'block', margin: '0 auto', borderRadius: '14px' }} />
        </Section>
        <Section style={{ backgroundColor: '#ffffff', borderRadius: '20px', borderTop: '4px solid #d6a336', padding: '24px' }}>
          <Heading style={{ fontSize: '25px', lineHeight: '32px', margin: '0 0 16px' }}>{title}</Heading>
          <Text style={{ fontSize: '16px', lineHeight: '24px', wordBreak: 'break-word' }}>
            {recovery
              ? 'We received a request to change your PULSE Pickleball password. Open the secure link and follow the steps on your device.'
              : <>Confirm <strong>{recipient}</strong> to finish setting up your account and start tracking your matches.</>}
          </Text>
          <Section style={{ textAlign: 'center', padding: '10px 0' }}>
            <Button href={confirmationUrl} style={{ backgroundColor: '#d6a336', color: '#151719', padding: '15px 24px',
              fontSize: '16px', fontWeight: 700, borderRadius: '32px', textDecoration: 'none' }}>{label}</Button>
          </Section>
          <Text style={{ fontSize: '14px', lineHeight: '21px', color: '#50565e' }}>
            Use the newest email and keep this link private. If the button doesn’t work, copy the full link into your browser.
          </Text>
          <Link href={confirmationUrl} style={{ display: 'block', wordBreak: 'break-all', color: '#323c46', fontSize: '13px', lineHeight: '19px' }}>
            {confirmationUrl}
          </Link>
          <Text style={{ margin: '20px 0 0', borderTop: '1px solid #e1dfd9', paddingTop: '16px', color: '#50565e', fontSize: '13px', lineHeight: '20px' }}>
            {recovery ? 'Didn’t request a reset? Ignore this email. Your password will stay the same.'
              : 'If you didn’t create this account, you can ignore this email.'}
          </Text>
        </Section>
        <Text style={{ textAlign: 'center', fontSize: '13px' }}>
          <Link href="https://pulsepb.com" style={{ color: '#454b54' }}>PULSE Pickleball · pulsepb.com</Link>
        </Text>
      </Container>
    </Body>
  </Html>
}
