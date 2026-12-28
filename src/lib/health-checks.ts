/**
 * System Health Checks
 * 
 * Edge case handlers and data integrity validators.
 * Run these periodically or on-demand to ensure system health.
 */

import { withAuthDeadline } from '@/lib/authDeadline';
import { supabase } from '@/integrations/supabase/client';

export interface HealthCheckResult {
  check: string;
  passed: boolean;
  message: string;
  count?: number;
  fixable?: boolean;
}

// =============================================================================
// MATCH HEALTH CHECKS
// =============================================================================

/**
 * Find matches with invalid scores (e.g., both teams have same score)
 */
export async function checkInvalidScores(signal: AbortSignal): Promise<HealthCheckResult> {
  const { data: matches } = await supabase
    .from('matches')
    .select('id, team1_score, team2_score')
    .not('voided', 'is', true)
    .limit(1000)
    .abortSignal(signal)
    .throwOnError();

  const invalid = matches?.filter(m => m.team1_score === m.team2_score) || [];

  return {
    check: 'invalid_scores',
    passed: invalid.length === 0,
    message: invalid.length === 0 
      ? 'All matches have valid scores'
      : `Found ${invalid.length} matches with tied scores`,
    count: invalid.length,
    fixable: true
  };
}

/**
 * Find duplicate matches (same players, same date, same event)
 */
async function checkDuplicateMatches(signal: AbortSignal): Promise<HealthCheckResult> {
  const { data: matches } = await supabase
    .from('matches')
    .select(`
      id,
      match_date,
      event_id,
      match_participants(player_id, guest_player_id)
    `)
    .not('voided', 'is', true)
    .order('match_date', { ascending: false })
    .limit(500)
    .abortSignal(signal)
    .throwOnError();

  // Group by date + event to find potential duplicates
  const potentialDuplicates: string[][] = [];
  const matchGroups = new Map<string, typeof matches>();

  for (const match of matches) {
    const key = `${match.match_date}_${match.event_id || 'manual'}`;
    if (!matchGroups.has(key)) {
      matchGroups.set(key, []);
    }
    matchGroups.get(key)!.push(match);
  }

  // Check each group for player overlap
  for (const group of matchGroups.values()) {
    if (group.length < 2) continue;

    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const players1 = new Set(group[i].match_participants?.map(p => p.player_id ?? p.guest_player_id).filter(Boolean) || []);
        const players2 = new Set(group[j].match_participants?.map(p => p.player_id ?? p.guest_player_id).filter(Boolean) || []);
        
        const overlap = [...players1].filter(p => players2.has(p));
        if (overlap.length >= 2) {
          potentialDuplicates.push([group[i].id, group[j].id]);
        }
      }
    }
  }

  return {
    check: 'duplicate_matches',
    passed: potentialDuplicates.length === 0,
    message: potentialDuplicates.length === 0
      ? 'No duplicate matches found'
      : `Found ${potentialDuplicates.length} potential duplicate match pairs`,
    count: potentialDuplicates.length,
    fixable: true
  };
}

/**
 * Find matches with missing participants
 */
async function checkMissingParticipants(signal: AbortSignal): Promise<HealthCheckResult> {
  const { data: matches } = await supabase
    .from('matches')
    .select(`
      id,
      match_format,
      match_participants(id)
    `)
    .not('voided', 'is', true)
    .limit(500)
    .abortSignal(signal)
    .throwOnError();

  const invalid = matches?.filter(m => {
    const expectedCount = m.match_format === 'singles' ? 2 : 4;
    return (m.match_participants?.length || 0) < expectedCount;
  }) || [];

  return {
    check: 'missing_participants',
    passed: invalid.length === 0,
    message: invalid.length === 0
      ? 'All matches have correct participant count'
      : `Found ${invalid.length} matches with missing participants`,
    count: invalid.length,
    fixable: false
  };
}

// =============================================================================
// EVENT HEALTH CHECKS
// =============================================================================

/**
 * Find events with invalid status transitions
 */
async function checkEventStatusIntegrity(signal: AbortSignal): Promise<HealthCheckResult> {
  const { data: events } = await supabase
    .from('unified_events')
    .select('id, status, end_time')
    .limit(500)
    .abortSignal(signal)
    .throwOnError();

  const now = new Date();
  const issues: string[] = [];

  events?.forEach(event => {
    const endTime = event.end_time ? new Date(event.end_time) : null;

    // Event ended but status not completed
    if (endTime && endTime < now && event.status !== 'completed' && event.status !== 'cancelled') {
      issues.push(event.id);
    }
  });

  return {
    check: 'event_status_integrity',
    passed: issues.length === 0,
    message: issues.length === 0
      ? 'All event statuses are valid'
      : `Found ${issues.length} events with potentially incorrect status`,
    count: issues.length,
    fixable: true
  };
}

/**
 * Find events with over-registration
 */
async function checkEventOverRegistration(signal: AbortSignal): Promise<HealthCheckResult> {
  const { data: events } = await supabase
    .from('unified_events')
    .select(`
      id,
      max_participants,
      event_registrations(id, status)
    `)
    .not('status', 'in', '("completed","cancelled")')
    .limit(500)
    .abortSignal(signal)
    .throwOnError();

  const overRegistered = events?.filter(event => {
    const confirmed = event.event_registrations?.filter((r: { status: string }) => 
      r.status === 'confirmed' || r.status === 'registered'
    ).length || 0;
    return event.max_participants && confirmed > event.max_participants;
  }) || [];

  return {
    check: 'event_over_registration',
    passed: overRegistered.length === 0,
    message: overRegistered.length === 0
      ? 'No events are over-registered'
      : `Found ${overRegistered.length} events with too many registrations`,
    count: overRegistered.length,
    fixable: true
  };
}

// =============================================================================
// USER HEALTH CHECKS
// =============================================================================

/**
 * Find profiles with invalid player_state
 */
async function checkPlayerStateIntegrity(signal: AbortSignal): Promise<HealthCheckResult> {
  // Find players marked as 'onboarding' but have matches
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, player_state')
    .eq('player_state', 'onboarding')
    .limit(500)
    .abortSignal(signal)
    .throwOnError();

  if (!profiles || profiles.length === 0) {
    return {
      check: 'player_state_integrity',
      passed: true,
      message: 'All player states are valid',
      count: 0
    };
  }

  // Check if any of these have matches
  const profileIds = profiles.map(p => p.id);
  const { data: participants } = await supabase
    .from('match_participants')
    .select('player_id')
    .in('player_id', profileIds)
    .abortSignal(signal)
    .throwOnError();

  const playersWithMatches = new Set(participants?.map(p => p.player_id) || []);
  const invalidCount = playersWithMatches.size;

  return {
    check: 'player_state_integrity',
    passed: invalidCount === 0,
    message: invalidCount === 0
      ? 'All player states are valid'
      : `Found ${invalidCount} players in 'onboarding' state with matches`,
    count: invalidCount,
    fixable: true
  };
}

// =============================================================================
// RATING HEALTH CHECKS
// =============================================================================

/**
 * Check for rating calculation inconsistencies
 */
async function checkRatingIntegrity(signal: AbortSignal): Promise<HealthCheckResult> {
  // Find matches where rating_eligible is true but no rating changes recorded
  const { data: matches } = await supabase
    .from('matches')
    .select(`
      id,
      rating_eligible,
      status,
      match_participants(rating_change)
    `)
    .eq('rating_eligible', true)
    .not('voided', 'is', true)
    .limit(500)
    .abortSignal(signal)
    .throwOnError();

  const noRatingChanges = matches?.filter(m => {
    return m.match_participants?.every(p => p.rating_change === null || p.rating_change === 0);
  }) || [];

  return {
    check: 'rating_integrity',
    passed: noRatingChanges.length === 0,
    message: noRatingChanges.length === 0
      ? 'All rated matches have proper rating changes'
      : `Found ${noRatingChanges.length} rated matches without rating changes`,
    count: noRatingChanges.length,
    fixable: true
  };
}

// =============================================================================
// RUN ALL CHECKS
// =============================================================================

export async function runAllHealthChecks(): Promise<HealthCheckResult[]> {
  const checks = {
    invalid_scores: checkInvalidScores,
    duplicate_matches: checkDuplicateMatches,
    missing_participants: checkMissingParticipants,
    event_status_integrity: checkEventStatusIntegrity,
    event_over_registration: checkEventOverRegistration,
    player_state_integrity: checkPlayerStateIntegrity,
    rating_integrity: checkRatingIntegrity,
  };
  return Promise.all(Object.entries(checks).map(async ([check, run]) => {
    try {
      return await withAuthDeadline(run);
    } catch {
      return { check, passed: false, fixable: false, message: "Couldn’t verify this check. Run it again." };
    }
  }));
}
