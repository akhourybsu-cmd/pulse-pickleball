import { useEffect, useMemo, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { ROLE_RANK, VenueStaffContext, type VenueRole, type VenueStaffValue } from './venueStaff';

export function VenueStaffProvider({
  venueId,
  venueName,
  accent,
  children,
}: {
  venueId: string | null | undefined;
  venueName?: string | null;
  accent?: string | null;
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ['venue-staff', venueId],
    enabled: !!venueId,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      // The view exposes identity and role only; who invited whom stays
      // between managers.
      const { data: rows, error } = await supabase
        .from('venue_staff_public')
        .select('user_id, role')
        .eq('venue_id', venueId!);

      if (error) throw error;
      return rows ?? [];
    },
  });

  // Ownership and staff-role changes should repaint badges and permissions in
  // every open venue surface. Without this, a transferred owner could remain
  // labelled Manager (or the former owner as Owner) until the five-minute
  // query stale time elapsed.
  useEffect(() => {
    if (!venueId) return;

    const channel = supabase
      .channel(`venue-staff-live-${venueId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'venue_staff',
          filter: `venue_id=eq.${venueId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['venue-staff', venueId] });
          void queryClient.invalidateQueries({ queryKey: ['my-venue-role', venueId] });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, venueId]);

  const value = useMemo<VenueStaffValue>(() => {
    const byUser = new Map<string, VenueRole>();

    for (const row of data ?? []) {
      const userId = (row as { user_id: string | null }).user_id;
      const role = (row as { role: string | null }).role as VenueRole | null;
      if (!userId || !role || !(role in ROLE_RANK)) continue;

      // Someone can hold more than one staff row; show the strongest.
      const existing = byUser.get(userId);
      if (!existing || ROLE_RANK[role] > ROLE_RANK[existing]) {
        byUser.set(userId, role);
      }
    }

    return { byUser, venueName: venueName ?? null, accent: accent ?? null };
  }, [data, venueName, accent]);

  return <VenueStaffContext.Provider value={value}>{children}</VenueStaffContext.Provider>;
}
