import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Group, GroupMember } from '@/hooks/useGroups';
import { useAuthState } from '@/hooks/useAuthState';

/**
 * A group plus the viewer's membership.
 *
 * Extracted so the standard community page, the venue shell and the route that
 * chooses between them all read the SAME query under the SAME key. React Query
 * then serves the second and third from cache, so dispatching on group type
 * costs nothing, and no surface can end up with a stale or differently-shaped
 * copy of the group.
 */

export const GROUP_DETAIL_KEY = (groupId: string | undefined) => ['group-detail', groupId] as const;

export const GROUP_VENUE_SELECT =
  '*, venues:venue_id (id, owner_id, name, slug, logo_url, cover_image_url, logo_crop, cover_crop, logo_image_fit, ' +
  'cover_image_fit, logo_shape, cover_focal_point, primary_color, ' +
  'secondary_color, accent_color, background_color, surface_color, text_color, logo_background_color, chat_background_color, chat_incoming_color, chat_outgoing_color, tagline, welcome_headline, welcome_message, city, state, phone, ' +
  'email, website_url, hours_of_operation, timezone, amenities)';

export function useGroupDetail(groupId: string | undefined, verifyMembership = false) {
  const { user, loading: authLoading } = useAuthState();
  const query = useQuery({
    queryKey: [...GROUP_DETAIL_KEY(groupId), user?.id],
    enabled: !!groupId && !!user,
    staleTime: verifyMembership ? 0 : 60 * 1000,
    refetchOnWindowFocus: verifyMembership,
    refetchOnMount: verifyMembership ? 'always' : true,
    queryFn: async () => {
      if (!user) throw new Error('not-authenticated');

      // Group and membership are independent, so they go in parallel.
      // maybeSingle on membership: a non-member legitimately has zero rows and
      // single() would treat that as an error.
      const [groupRes, memberRes] = await Promise.all([
        supabase.from('groups').select(GROUP_VENUE_SELECT).eq('id', groupId!).single(),
        supabase
          .from('group_members')
          .select('*')
          .eq('group_id', groupId!)
          .eq('user_id', user.id)
          .maybeSingle(),
      ]);

      if (groupRes.error) throw groupRes.error;
      if (memberRes.error) throw memberRes.error;

      const group = {
        ...(groupRes.data as any),
        venue: (groupRes.data as any).venues || null,
      } as Group;

      return { group, membership: (memberRes.data as GroupMember | null) ?? null };
    },
  });

  return {
    group: query.data?.group ?? null,
    membership: query.data?.membership ?? null,
    // Do not display a cached thread on re-entry before confirming access.
    loading: authLoading || query.isLoading || (verifyMembership && !!user && !!groupId && !query.isFetchedAfterMount && !query.isError),
    isError: query.isError,
    refetch: query.refetch,
  };
}
