import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { useToast } from '@/hooks/use-toast';
import { useAuthState } from '@/hooks/useAuthState';
import type { Tables } from '@/integrations/supabase/types';

export interface GroupMemberWithProfile {
  id: string;
  group_id: string;
  user_id: string;
  role: 'owner' | 'moderator' | 'member';
  status: 'active' | 'pending' | 'banned';
  joined_at: string;
  last_read_at: string | null;
  last_chat_read_at?: string | null;
  profile: {
    id: string;
    display_name: string | null;
    full_name: string;
    avatar_url: string | null;
    current_rating: number | null;
    gender: string | null;
  };
}

export async function fetchGroupMembers(groupId: string): Promise<{ members: GroupMemberWithProfile[]; pendingMembers: GroupMemberWithProfile[] }> {
  const membersData: Tables<'group_members'>[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from('group_members').select('*').eq('group_id', groupId)
      .order('joined_at', { ascending: true }).order('id').range(offset, offset + pageSize - 1);
    if (error) throw error;
    const page = data ?? [];
    membersData.push(...page);
    if (page.length < pageSize) break;
  }

  const userIds = [...new Set(membersData.map(m => m.user_id))];
  if (!userIds.length) return { members: [], pendingMembers: [] };
  const profilesMap = new Map<string, GroupMemberWithProfile['profile']>();
  for (let offset = 0; offset < userIds.length; offset += 200) {
    const { data, error } = await supabase.from('profiles_public')
      .select('id, display_name, full_name, avatar_url, current_rating, gender')
      .in('id', userIds.slice(offset, offset + 200));
    if (error) throw error;
    data?.forEach(profile => profilesMap.set(profile.id, profile));
  }

  const membersWithProfiles: GroupMemberWithProfile[] = membersData
    .map(m => {
      const profile = profilesMap.get(m.user_id);
      return {
        ...m,
        status: m.status as 'active' | 'pending' | 'banned',
        profile: profile
          ? profile
          : {
              id: m.user_id,
              display_name: null,
              full_name: 'Player',
              avatar_url: null,
              current_rating: null,
              gender: null,
            },
      };
    });

  return {
    members: membersWithProfiles.filter(m => m.status === 'active'),
    pendingMembers: membersWithProfiles.filter(m => m.status === 'pending'),
  };
}

async function requireMemberWrite(result: PromiseLike<{ data: { id: string } | null; error: unknown }>) {
  const { data, error } = await result;
  if (error) throw error;
  if (!data) throw new Error('This membership changed or your access no longer allows this action. Refresh the list and try again.');
}

export function useGroupMembers(groupId: string | undefined) {
  const { user } = useAuthState();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const cacheKey = ['group-members', groupId, user?.id];

  const { data, isLoading: loading, isError, refetch } = useQuery({
    queryKey: cacheKey,
    queryFn: () => fetchGroupMembers(groupId!),
    staleTime: 60 * 1000, // 1 minute
    gcTime: 5 * 60 * 1000, // 5 minutes
    enabled: !!groupId && !!user,
  });

  const members = data?.members || [];
  const pendingMembers = data?.pendingMembers || [];

  type CacheShape = { members: GroupMemberWithProfile[]; pendingMembers: GroupMemberWithProfile[] };
  const patchCache = (mutator: (prev: CacheShape) => CacheShape) => {
    queryClient.setQueryData<CacheShape>(cacheKey, previous => previous ? mutator(previous) : undefined);
    void queryClient.invalidateQueries({ queryKey: ['group-detail', groupId] });
    void queryClient.invalidateQueries({ queryKey: ['groups'] });
  };
  const onWriteError = (error: unknown, fallback: string) => {
    void queryClient.invalidateQueries({ queryKey: cacheKey });
    toast({ title: 'Membership not updated', description: getErrorMessage(error, fallback), variant: 'destructive' });
  };

  const approveMemberMutation = useMutation({
    mutationFn: async (memberId: string) => {
      if (!groupId) throw new Error('Choose a community first.');
      await requireMemberWrite(supabase
        .from('group_members')
        .update({ status: 'active' })
        .eq('group_id', groupId)
        .eq('id', memberId)
        .eq('role', 'member')
        .eq('status', 'pending')
        .select('id')
        .maybeSingle());
    },
    onSuccess: (_data, memberId) => {
      patchCache(previous => {
        const target = previous.pendingMembers.find(m => m.id === memberId);
        if (!target) return previous;
        return {
          members: [...previous.members, { ...target, status: 'active' }],
          pendingMembers: previous.pendingMembers.filter(m => m.id !== memberId),
        };
      });
      toast({ title: 'Approved', description: 'Member has been approved' });
    },
    onError: error => onWriteError(error, 'Failed to approve member'),
  });

  const rejectMemberMutation = useMutation({
    mutationFn: async (memberId: string) => {
      if (!groupId) throw new Error('Choose a community first.');
      await requireMemberWrite(supabase
        .from('group_members')
        .delete()
        .eq('group_id', groupId)
        .eq('id', memberId)
        .eq('status', 'pending')
        .eq('role', 'member')
        .select('id')
        .maybeSingle());
    },
    onSuccess: (_data, memberId) => {
      patchCache(previous => ({ ...previous, pendingMembers: previous.pendingMembers.filter(m => m.id !== memberId) }));
      toast({ title: 'Rejected', description: 'Join request has been rejected' });
    },
    onError: error => onWriteError(error, 'Failed to reject member'),
  });

  const updateRoleMutation = useMutation({
    mutationFn: async ({ memberId, role }: { memberId: string; role: 'moderator' | 'member' }) => {
      if (!groupId) throw new Error('Choose a community first.');
      await requireMemberWrite(supabase
        .from('group_members')
        .update({ role })
        .eq('group_id', groupId)
        .eq('id', memberId)
        .eq('status', 'active')
        .eq('role', role === 'member' ? 'moderator' : 'member')
        .select('id')
        .maybeSingle());
      return role;
    },
    onSuccess: (role, { memberId }) => {
      patchCache(previous => ({ ...previous, members: previous.members.map(m => m.id === memberId ? { ...m, role } : m) }));
      toast({
        title: 'Role Updated',
        description: `Member is now a ${role}`,
      });
    },
    onError: error => onWriteError(error, 'Failed to update role'),
  });

  const moderationMutation = useMutation({
    mutationFn: async ({ memberId, ban }: { memberId: string; ban: boolean }) => {
      if (!groupId) throw new Error('Choose a community first.');
      const row = supabase.from('group_members');
      await requireMemberWrite((ban ? row.update({ status: 'banned' }) : row.delete())
        .eq('group_id', groupId)
        .eq('id', memberId)
        .eq('status', 'active')
        .neq('role', 'owner')
        .select('id')
        .maybeSingle());
    },
    onSuccess: (_data, { memberId, ban }) => {
      patchCache(previous => ({ ...previous, members: previous.members.filter(m => m.id !== memberId) }));
      toast({ title: ban ? 'Member banned' : 'Member removed' });
    },
    onError: (error, { ban }) => onWriteError(error, ban ? 'Failed to ban member' : 'Failed to remove member'),
  });

  return {
    members,
    pendingMembers,
    loading,
    isError,
    approveMember: approveMemberMutation.mutateAsync,
    rejectMember: rejectMemberMutation.mutateAsync,
    updateRole: (memberId: string, role: 'moderator' | 'member') => 
      updateRoleMutation.mutateAsync({ memberId, role }),
    removeMember: (memberId: string) => moderationMutation.mutateAsync({ memberId, ban: false }),
    banMember: (memberId: string) => moderationMutation.mutateAsync({ memberId, ban: true }),
    refetch,
  };
}
