import { useQuery } from '@tanstack/react-query';
import { useAuthState } from '@/hooks/useAuthState';
import { supabase } from '@/integrations/supabase/client';
import { withAuthDeadline } from '@/lib/authDeadline';

export function usePlayerCommunityInvite(groupId?: string) {
  const { user } = useAuthState();
  const query = useQuery({
    queryKey: ['player-community-invite', groupId, user?.id],
    enabled: !!groupId && !!user,
    retry: false,
    queryFn: async () => {
      const { data, error } = await withAuthDeadline(signal => supabase
        .rpc('get_player_community_invite' as never, { p_group_id: groupId! } as never)
        .abortSignal(signal));
      if (error) throw error;
      return data as { invite_code: string | null; expires_at: string | null } | null;
    },
  });

  const rawInviteCode = query.data?.invite_code ?? null;
  const expiresAt = query.data?.expires_at ?? null;
  const isExpired = expiresAt !== null && Date.parse(expiresAt) <= Date.now();
  return {
    inviteCode: isExpired ? null : rawInviteCode,
    rawInviteCode,
    expiresAt,
    isExpired,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
}
