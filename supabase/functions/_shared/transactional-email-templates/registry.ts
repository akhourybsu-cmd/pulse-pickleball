/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

// Each entry pairs a renderable email with its subject and preview metadata.
// `component` is the React Email component, `subject` is either a string or a
// function of templateData. `previewData` is used by the dashboard preview.
export interface TemplateEntry {
  component: React.ComponentType<Record<string, unknown>>
  subject: string | ((data: Record<string, unknown>) => string)
  displayName?: string
  previewData?: Record<string, unknown>
  to?: string
}

import { GuestClaimInviteEmail } from './guest-claim-invite.tsx'
import { RegistrationConfirmationEmail } from './registration-confirmation.tsx'
import { RegistrationApprovedEmail } from './registration-approved.tsx'
import { RegistrationWaitlistedEmail } from './registration-waitlisted.tsx'
import { RoundRobinConfirmationEmail } from './round-robin-confirmation.tsx'
import { TeamAssignmentEmail } from './team-assignment.tsx'
import { CourtAssignmentEmail } from './court-assignment.tsx'
import { CalendarEventConfirmationEmail } from './calendar-event-confirmation.tsx'
import { TournamentNotificationEmail } from './tournament-notification.tsx'
import { TournamentReminderEmail } from './tournament-reminder.tsx'
import { EventReminderEmail } from './event-reminder.tsx'
import { GroupEventReminderEmail } from './group-event-reminder.tsx'
import { ContestedMatchAlertEmail } from './contested-match-alert.tsx'
import { MatchVerificationRequestEmail } from './match-verification-request.tsx'

export const TEMPLATES: Record<string, TemplateEntry> = {
  'guest-claim-invite': {
    component: GuestClaimInviteEmail, subject: 'Your PULSE guest profile is ready to claim',
    displayName: 'Guest profile invitation', previewData: { claimUrl: 'https://pulsepb.com' },
  },
  'registration-confirmation': {
    component: RegistrationConfirmationEmail,
    subject: (d: React.ComponentProps<typeof RegistrationConfirmationEmail>) => `Registration received: ${d.eventName ?? 'your event'}`,
    displayName: 'Registration Confirmation',
    previewData: {
      playerName: 'Alex',
      eventName: 'Summer Slam Doubles',
      eventDate: 'Sat, Jul 12 · 9:00 AM',
      eventLocation: 'Pickleball Palace · Tampa, FL',
      divisionName: '4.0 Mixed Doubles',
      teamName: 'Alex & Jordan',
      eventUrl: 'https://pulsepb.com',
    },
  },
  'registration-approved': {
    component: RegistrationApprovedEmail,
    subject: (d: React.ComponentProps<typeof RegistrationApprovedEmail>) => `Confirmed: ${d.eventName ?? 'your event'}`,
    displayName: 'Registration Approved',
    previewData: {
      playerName: 'Alex',
      eventName: 'Summer Slam Doubles',
      divisionName: '4.0 Mixed Doubles',
      eventDate: 'Sat, Jul 12 · 9:00 AM',
      eventLocation: 'Pickleball Palace · Tampa, FL',
      eventUrl: 'https://pulsepb.com',
    },
  },
  'registration-waitlisted': {
    component: RegistrationWaitlistedEmail,
    subject: (d: React.ComponentProps<typeof RegistrationWaitlistedEmail>) => `Waitlisted: ${d.eventName ?? 'your event'}`,
    displayName: 'Registration Waitlisted',
    previewData: {
      playerName: 'Alex',
      eventName: 'Summer Slam Doubles',
      position: 3,
      eventUrl: 'https://pulsepb.com',
    },
  },
  'round-robin-confirmation': {
    component: RoundRobinConfirmationEmail,
    subject: (d: React.ComponentProps<typeof RoundRobinConfirmationEmail>) => `You're in: ${d.eventName ?? 'Round Robin'}`,
    displayName: 'Round Robin Confirmation',
    previewData: {
      playerName: 'Alex',
      eventName: 'Friday Night Round Robin',
      eventDate: 'Fri, Jul 11 · 6:30 PM',
      eventLocation: 'Tampa, FL',
      format: 'Rotating Partners · 4 rounds',
      eventUrl: 'https://pulsepb.com',
    },
  },
  'team-assignment': {
    component: TeamAssignmentEmail,
    subject: (d: React.ComponentProps<typeof TeamAssignmentEmail>) => `Paired with ${d.partnerName ?? 'your partner'}`,
    displayName: 'Team Assignment',
    previewData: {
      playerName: 'Alex',
      partnerName: 'Jordan Rivera',
      eventName: 'Summer Slam Doubles',
      divisionName: '4.0 Mixed Doubles',
      teamName: 'Alex & Jordan',
      eventUrl: 'https://pulsepb.com',
    },
  },
  'court-assignment': {
    component: CourtAssignmentEmail,
    subject: (d: React.ComponentProps<typeof CourtAssignmentEmail>) =>
      `Court ${d.courtNumber ?? ''} — ${d.eventName ?? 'your match'}`,
    displayName: 'Court Assignment',
    previewData: {
      playerName: 'Alex',
      courtNumber: '4',
      matchTime: '10:45 AM',
      opponentTeam: 'Smith / Patel',
      divisionName: '4.0 Mixed Doubles',
      eventName: 'Summer Slam Doubles',
      matchUrl: 'https://pulsepb.com',
    },
  },
  'calendar-event-confirmation': {
    component: CalendarEventConfirmationEmail,
    subject: (d: React.ComponentProps<typeof CalendarEventConfirmationEmail>) => `Confirmed: ${d.eventTitle ?? 'your booking'}`,
    displayName: 'Calendar Event Confirmation',
    previewData: {
      playerName: 'Alex',
      eventTitle: 'Court 3 · 90 min',
      eventDate: 'Sun, Jul 13 · 4:00 PM',
      eventLocation: 'Pickleball Palace · Tampa, FL',
      notes: 'Bring your own paddle. Doors open 15 min early.',
      eventUrl: 'https://pulsepb.com',
    },
  },
  'tournament-notification': {
    component: TournamentNotificationEmail,
    subject: (d: React.ComponentProps<typeof TournamentNotificationEmail>) =>
      `${d.tournamentName ?? 'Tournament'}: ${d.title ?? 'Update'}`,
    displayName: 'Tournament Notification',
    previewData: {
      playerName: 'Alex',
      tournamentName: 'Summer Slam Doubles',
      title: 'Bracket released',
      message:
        'Your bracket is live. First match check-in opens 30 minutes before your scheduled start time.',
      tournamentUrl: 'https://pulsepb.com',
      ctaLabel: 'View Bracket',
    },
  },
  'tournament-reminder': {
    component: TournamentReminderEmail,
    subject: (d: React.ComponentProps<typeof TournamentReminderEmail>) =>
      `${d.tournamentName ?? 'Your tournament'} starts ${d.startsIn ?? 'soon'}`,
    displayName: 'Tournament Reminder',
    previewData: {
      playerName: 'Alex',
      tournamentName: 'Summer Slam Doubles',
      startsIn: 'tomorrow',
      eventDate: 'Sat, Jul 12 · 9:00 AM',
      eventLocation: 'Pickleball Palace · Tampa, FL',
      checkInWindow: '30 min before your first match',
      tournamentUrl: 'https://pulsepb.com',
    },
  },
  'event-reminder': {
    component: EventReminderEmail,
    subject: (d: React.ComponentProps<typeof EventReminderEmail>) =>
      `Reminder: ${d.eventName ?? 'your event'} starts ${d.startsIn ?? 'soon'}`,
    displayName: 'Event Reminder',
    previewData: {
      playerName: 'Alex',
      eventName: 'Friday Night Round Robin',
      startsIn: 'in 1 hour',
      eventDate: 'Fri, Jul 11 · 6:30 PM',
      eventLocation: 'Pickleball Palace · Tampa, FL',
      eventUrl: 'https://pulsepb.com',
    },
  },
  'group-event-reminder': {
    component: GroupEventReminderEmail,
    subject: (d: React.ComponentProps<typeof GroupEventReminderEmail>) =>
      `${d.groupName ?? 'Group'}: ${d.eventName ?? 'event'} ${d.startsIn ?? 'soon'}`,
    displayName: 'Group Event Reminder',
    previewData: {
      playerName: 'Alex',
      groupName: 'Tampa Bay Pickleball',
      eventName: 'Open Play',
      startsIn: 'in 2 hours',
      eventDate: 'Sat, Jul 12 · 5:00 PM',
      eventLocation: 'Pickleball Palace',
      eventUrl: 'https://pulsepb.com',
    },
  },
  'contested-match-alert': {
    component: ContestedMatchAlertEmail,
    subject: 'A match score has been contested',
    displayName: 'Contested Match Alert',
    previewData: {
      recipientName: 'Admin',
      contesterName: 'Alex Chen',
      matchSummary: 'Court 4 · 4.0 Mixed Doubles · Round 2',
      reason: 'Score disagrees with what was played',
      matchUrl: 'https://pulsepb.com',
    },
  },
  'match-verification-request': {
    component: MatchVerificationRequestEmail,
    subject: ({ submittedByName }: React.ComponentProps<typeof MatchVerificationRequestEmail> = {}) =>
      `${submittedByName ?? 'A player'} entered a match — verify the result`,
    displayName: 'Match Verification Request',
    previewData: {
      recipientName: 'Jordan',
      submittedByName: 'Alex Chen',
      matchSummary: '4.0 Mixed Doubles · Court 3',
      score: '11–9, 8–11, 11–7',
      partner: 'Sam Rivera',
      opponents: 'Taylor Brooks & Morgan Lee',
      playedAt: 'Saturday, June 20 · 2:15 PM',
      location: 'Pickleball Palace',
      verifyUrl: 'https://pulsepb.com',
    },
  },
}
