import { createContext, useContext, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuthState } from '@/hooks/useAuthState';

/**
 * Who works at this venue.
 *
 * Staff identity has to reach deep into shared components — an individual post
 * card, a single chat bubble — that know nothing about venues and are used by
 * every ordinary community too. Threading a prop down through the feed, the
 * post list, the card and the header would touch a lot of generic code for one
 * venue feature.
 *
 * So it is context. Outside a provider `useStaffBadge` returns null, which
 * means non-venue communities render exactly as they always did with no
 * conditional at the call site.
 *
 * Roles come from `venue_staff`, not from group moderator status. A front desk
 * person should be able to speak for the venue without being handed moderation
 * powers over the community, and the venue owner should not have to remember to
 * keep two lists in sync.
 */

export type VenueRole = 'owner' | 'manager' | 'organizer' | 'staff';

export interface StaffBadge {
  role: VenueRole;
  /** What the badge says. */
  label: string;
}

export interface VenueStaffValue {
  byUser: Map<string, VenueRole>;
  venueName: string | null;
  accent: string | null;
}

export const VenueStaffContext = createContext<VenueStaffValue | null>(null);
const EMPTY_STAFF_IDS = new Set<string>();

/**
 * Deliberately generic wording. "Owner" and "Manager" are worth distinguishing
 * because they signal authority; an organizer or front-desk staffer just needs
 * to read as "this is the venue talking", so both say Staff.
 */
const ROLE_LABEL: Record<VenueRole, string> = {
  owner: 'Owner',
  manager: 'Manager',
  organizer: 'Staff',
  staff: 'Staff',
};

export const ROLE_RANK: Record<VenueRole, number> = {
  owner: 4,
  manager: 3,
  organizer: 2,
  staff: 1,
};

/** The badge for a user, or null when they aren't staff — or aren't in a venue. */
export function useStaffBadge(userId: string | null | undefined): StaffBadge | null {
  const context = useContext(VenueStaffContext);
  if (!context || !userId) return null;

  const role = context.byUser.get(userId);
  if (!role) return null;

  return { role, label: ROLE_LABEL[role] };
}

/** The venue accent, for tinting badges. Null outside a venue. */
export function useVenueStaffAccent(): string | null {
  return useContext(VenueStaffContext)?.accent ?? null;
}

/**
 * The venue staff IDs as a stable read-only set.
 *
 * Feed-level organization needs to group staff updates before it renders an
 * individual StaffBadge. Exposing the existing context map here avoids a
 * second request and keeps the definition of "venue staff" in one place.
 */
export function useVenueStaffUserIds(): ReadonlySet<string> {
  const byUser = useContext(VenueStaffContext)?.byUser;
  return useMemo(() => byUser ? new Set(byUser.keys()) : EMPTY_STAFF_IDS, [byUser]);
}

/**
 * The signed-in user's own role at a venue, independent of any provider.
 *
 * This is what gates the operations dashboard. It reads `venue_staff` rather
 * than group moderator status on purpose: running the courts and moderating the
 * conversation are different jobs, and a venue should be able to give the front
 * desk the first without handing over the second.
 */
export function useMyVenueRole(venueId: string | null | undefined): {
  role: VenueRole | null;
  loading: boolean;
  error: Error | null;
  refetch: () => unknown;
} {
  const { user, loading: authLoading } = useAuthState();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['my-venue-role', venueId, user?.id],
    enabled: !!venueId && !!user,
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async () => {
      if (!user) return null;

      const { data: rows, error } = await supabase
        .from('venue_staff_public')
        .select('role')
        .eq('venue_id', venueId!)
        .eq('user_id', user.id);

      if (error) throw error;

      // Strongest role wins if somehow there are several.
      return (rows ?? []).reduce<VenueRole | null>((best, row) => {
        const role = (row as { role: string | null }).role as VenueRole | null;
        if (!role || !(role in ROLE_RANK)) return best;
        return !best || ROLE_RANK[role] > ROLE_RANK[best] ? role : best;
      }, null);
    },
  });

  return { role: error ? null : data ?? null, loading: authLoading || isLoading, error: error as Error | null, refetch };
}

/** Roles allowed to run the venue's day. Organizers schedule; staff work it. */
export function canOperateVenue(role: VenueRole | null): boolean {
  return role === 'owner' || role === 'manager' || role === 'staff' || role === 'organizer';
}

/** Roles allowed to change the venue's identity and courts. */
export function canManageVenue(role: VenueRole | null): boolean {
  return role === 'owner' || role === 'manager';
}

/**
 * A tint for the whole message bubble or post card when the author is staff.
 *
 * The badge alone is easy to miss while scrolling a busy feed; a ring around
 * the thing itself is what makes staff posts findable rather than merely
 * labelled.
 */
export function useStaffEmphasis(userId: string | null | undefined): {
  isStaff: boolean;
  ringStyle: React.CSSProperties | undefined;
} {
  const badge = useStaffBadge(userId);
  const accent = useVenueStaffAccent();

  return {
    isStaff: !!badge,
    ringStyle: badge && accent ? { borderColor: `${accent}66` } : undefined,
  };
}
