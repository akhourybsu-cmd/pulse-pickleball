/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'
import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from 'npm:@react-email/components@0.0.22'

import { BRAND, styles } from './styles.ts'

export interface LayoutProps {
  preview: string
  eyebrow?: string
  children: React.ReactNode
}

export const EmailLayout = ({ preview, eyebrow, children }: LayoutProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{preview}</Preview>
    <Body style={styles.main}>
      <Container style={styles.outer}>
        <Section style={styles.logoWrap}>
          <Img
            src={BRAND.logoUrl}
            alt="Pulse Pickleball"
            width="64"
            height="64"
            style={styles.logo}
          />
        </Section>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Container style={styles.card}>{children}</Container>
        <Text style={styles.footer}>
          <Link href={BRAND.siteUrl} style={styles.brandLink}>
            PULSE PICKLEBALL
          </Link>
          <br />
          You're receiving this because of activity on your account.
        </Text>
      </Container>
    </Body>
  </Html>
)

export const CTA = ({ href, label }: { href: string; label: string }) => (
  <Section style={styles.btnWrap}>
    <Button style={styles.button} href={href}>
      {label}
    </Button>
  </Section>
)

export const DetailBlock = ({
  rows,
}: {
  rows: Array<{ label: string; value: string | React.ReactNode }>
}) => (
  <Section style={styles.detailBlock}>
    {rows.map((r, i) => (
      <div key={i} style={{ marginBottom: i === rows.length - 1 ? 0 : '14px' }}>
        <Text style={styles.detailLabel}>{r.label}</Text>
        <Text style={styles.detailRow}>{r.value}</Text>
      </div>
    ))}
  </Section>
)

export { Heading, Text, Hr, Link, Section }
