import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { toggleOwnReaction, type ReactionSummary } from '@/lib/chat/reactions';
import { withAuthDeadline } from '@/lib/authDeadline';
import { beforeMessage, compareMessages, readChatWindow, type ChatCursor } from '@/lib/chat/history';
import { deliverGroupMessage, groupChatKey, mergeGroupWindow } from '@/lib/chat/groupMessageState';
import { useAuthState } from '@/hooks/useAuthState';

export interface GroupMessage {
  id: string;
  group_id: string;
  user_id: string;
  content: string;
  created_at: string;
  updated_at: string;
  is_pinned?: boolean;
  pinned_by?: string | null;
  pinned_at?: string | null;
  edited_at?: string | null;
  image_url?: string | null;
  /** Stable sender-generated id used to reconcile HTTP/realtime delivery. */
  client_id?: string | null;
  /** Client-only fields for optimistic UI. Never persisted. */
  _status?: 'sending' | 'sent' | 'failed';
  _clientId?: string;
  reactions?: GroupMessageReaction[];
  profile?: {
    id: string;
    display_name: string | null;
    full_name: string;
    avatar_url: string | null;
  };
}

export type GroupMessageReaction = ReactionSummary;

const MESSAGE_PAGE_SIZE = 100;

async function fetchGroupMessagesPage(
  groupId: string,
  currentUserId: string | null,
  signal: AbortSignal,
  before?: ChatCursor,
): Promise<GroupMessage[]> {
  // Fetch the NEWEST page (descending + limit), then reverse to chronological
  // for display. Ordering ascending + limit(100) returned the OLDEST 100
  // messages instead — in an active group you'd be stuck looking at ancient
  // history, never the recent chat.
  let query = supabase
    .from('group_messages')
    .select('*')
    .eq('group_id', groupId)
    .order('created_at', { ascending: false }).order('id', { ascending: false });

  if (before) query = query.or(beforeMessage(before));

  const { data: messagesData, error } = await query.limit(MESSAGE_PAGE_SIZE).abortSignal(signal);

  if (error) throw error;

  const rows = messagesData ?? [];

  const userIds = [...new Set(rows.map(m => m.user_id))];
  const messageIds = rows.map((m) => m.id);
  const [{ data: profilesData }, reactionsResult] = await Promise.all([
    userIds.length
      ? supabase
          .from('profiles_public')
          .select('id, display_name, full_name, avatar_url')
          .in('id', userIds).abortSignal(signal)
      : Promise.resolve({ data: [] as NonNullable<GroupMessage['profile']>[] }),
    messageIds.length
      ? supabase
          .from('group_message_reactions')
          .select('message_id, user_id, emoji')
          .in('message_id', messageIds).abortSignal(signal)
      : Promise.resolve({ data: [] }),
  ]);

  const profilesMap = new Map((profilesData || []).map(p => [p.id, p]));
  const reactionsByMessage = new Map<string, Map<string, GroupMessageReaction>>();

  for (const row of (reactionsResult.data ?? []) as Array<{
    message_id: string;
    user_id: string;
    emoji: string;
  }>) {
    const byEmoji = reactionsByMessage.get(row.message_id) ?? new Map<string, GroupMessageReaction>();
    const reaction = byEmoji.get(row.emoji) ?? {
      emoji: row.emoji,
      count: 0,
      hasReacted: false,
    };
    reaction.count += 1;
    if (row.user_id === currentUserId) reaction.hasReacted = true;
    byEmoji.set(row.emoji, reaction);
    reactionsByMessage.set(row.message_id, byEmoji);
  }

  return rows.map(m => ({
    ...m,
    profile: profilesMap.get(m.user_id),
    reactions: [...(reactionsByMessage.get(m.id)?.values() ?? [])],
    _status: 'sent' as const,
  })) as GroupMessage[];
}

export function useGroupChat(groupId: string | undefined) {
  const { user } = useAuthState();
  const currentUserId = user?.id ?? null;
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => groupChatKey(groupId, currentUserId), [groupId, currentUserId]);
  const [hasOlder, setHasOlder] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const initializedForGroup = useRef<string | undefined>();
  const synced = useRef<{ key: typeof queryKey; cursor?: GroupMessage }>();

  const { data: messages = [], isLoading: loading, isError, refetch } = useQuery({
    queryKey,
    queryFn: async ({ signal: querySignal }) => {
      const before = queryClient.getQueryData<GroupMessage[]>(queryKey) ?? [];
      // A live row may beat the reconnect fetch. It cannot prove that the
      // interval between that row and the last completed page was delivered.
      const anchor = synced.current?.key === queryKey
        ? synced.current.cursor
        : before.slice().reverse().find(row => !row._clientId);
      const page = await withAuthDeadline(signal => readChatWindow(
        cursor => fetchGroupMessagesPage(groupId!, currentUserId, signal, cursor),
        MESSAGE_PAGE_SIZE, anchor,
      ));
      if (!querySignal.aborted) synced.current = { key: queryKey, cursor: page.at(-1) ?? anchor };
      const current = queryClient.getQueryData<GroupMessage[]>(queryKey) ?? [];
      return mergeGroupWindow(before, current, page, MESSAGE_PAGE_SIZE);
    },
    // Realtime keeps an open chat fresh. Refetch on mount also closes the gap
    // for messages sent while this screen was not subscribed.
    staleTime: 15_000,
    gcTime: 2 * 60 * 1000,
    refetchOnMount: 'always',
    enabled: !!groupId && !!currentUserId,
  });

  useEffect(() => {
    initializedForGroup.current = undefined;
    setHasOlder(true);
    setLoadingOlder(false);
  }, [queryKey]);

  useEffect(() => {
    if (initializedForGroup.current === groupId || loading) return;
    initializedForGroup.current = groupId;
    setHasOlder(messages.length >= MESSAGE_PAGE_SIZE);
  }, [groupId, loading, messages.length]);

  const loadOlder = useCallback(async () => {
    if (!groupId || loadingOlder || !hasOlder) return;
    const cached = queryClient.getQueryData<GroupMessage[]>(queryKey) ?? [];
    const oldest = cached.find((message) => !message.id.startsWith('temp-'));
    if (!oldest) {
      setHasOlder(false);
      return;
    }

    setLoadingOlder(true);
    try {
      const page = (await withAuthDeadline(signal => fetchGroupMessagesPage(groupId, currentUserId, signal, oldest))).reverse();
      queryClient.setQueryData<GroupMessage[]>(queryKey, (current = []) => {
        const known = new Set(current.map((message) => message.id));
        return [...page.filter((message) => !known.has(message.id)), ...current];
      });
      setHasOlder(page.length === MESSAGE_PAGE_SIZE);
    } catch (error: unknown) {
      toast({
        title: 'Could not load earlier messages',
        description: getErrorMessage(error, 'Please try again'),
        variant: 'destructive',
      });
    } finally {
      setLoadingOlder(false);
    }
  }, [currentUserId, groupId, hasOlder, loadingOlder, queryClient, queryKey, toast]);

  const sendMessage = useCallback(async (content: string, imageUrl?: string, clientId: string = crypto.randomUUID()) => {
    if (!groupId || !currentUserId || (!content.trim() && !imageUrl)) return;
    const cached = queryClient.getQueryData<GroupMessage[]>(queryKey) ?? [];
    const original = cached.find(row => row.user_id === currentUserId && row.client_id === clientId);
    if (original && original._status !== 'failed') return;
    const payload = {
      group_id: groupId, user_id: currentUserId, content: content.trim(), client_id: clientId,
      ...(imageUrl ? { image_url: imageUrl } : {}),
    };
    const now = new Date().toISOString();
    const optimistic: GroupMessage = {
      ...payload, id: 'temp-' + clientId, created_at: now, updated_at: now,
      profile: cached.find(row => row.user_id === currentUserId)?.profile,
      _clientId: clientId, _status: 'sending',
    };
    queryClient.setQueryData<GroupMessage[]>(queryKey, rows => original
      ? rows?.map(row => row === original ? { ...row, _status: 'sending' as const } : row)
      : [...(rows ?? []), optimistic]);

    const pending = () => queryClient.getQueryData<GroupMessage[]>(queryKey)
      ?.some(row => row._clientId === clientId && row._status === 'sending');
    const confirm = (row: GroupMessage) => queryClient.setQueryData<GroupMessage[]>(queryKey,
      rows => rows && deliverGroupMessage(rows, row));
    try {
      const { data, error } = await withAuthDeadline(signal => supabase.from('group_messages')
        .insert(payload).select().abortSignal(signal).single());
      if (error || !data) throw error ?? new Error('Message acknowledgement missing');
      if (pending()) confirm(data as GroupMessage);
    } catch {
      if (!pending()) return;
      // A lost response or a unique-key conflict may still mean it was saved.
      const existing = await withAuthDeadline(signal => supabase.from('group_messages')
        .select('*').eq('group_id', groupId).eq('user_id', currentUserId)
        .eq('client_id', clientId).abortSignal(signal).maybeSingle()).catch(() => null);
      if (!pending()) return;
      if (existing?.data) {
        confirm(existing.data as GroupMessage);
        return;
      }
      queryClient.setQueryData<GroupMessage[]>(queryKey, rows =>
        rows?.map(row => row._clientId === clientId ? { ...row, _status: 'failed' as const } : row));
    }
  }, [groupId, currentUserId, queryClient, queryKey]);

  const retryMessage = useCallback(async (clientId: string) => {
    const row = queryClient.getQueryData<GroupMessage[]>(queryKey)
      ?.find(message => message._clientId === clientId && message._status === 'failed');
    if (row && row.user_id === currentUserId) await sendMessage(row.content, row.image_url ?? undefined, clientId);
  }, [currentUserId, queryClient, queryKey, sendMessage]);

  const deleteMessageMutation = useMutation({
    mutationFn: async (messageId: string) => {
      const { error } = await supabase
        .from('group_messages')
        .delete()
        .eq('id', messageId);
      if (error) throw error;
    },
    onMutate: async (messageId) => {
      const prev = queryClient.getQueryData<GroupMessage[]>(queryKey);
      queryClient.setQueryData<GroupMessage[]>(queryKey, (p = []) =>
        p.filter((m) => m.id !== messageId),
      );
      return { prev };
    },
    onError: (error: unknown, _id, ctx) => {
      const removed = ctx?.prev?.find(row => row.id === _id);
      if (removed) queryClient.setQueryData<GroupMessage[]>(queryKey, rows =>
        !rows || rows.some(row => row.id === _id) ? rows : [...rows, removed].sort(compareMessages));
      toast({ title: 'Error', description: getErrorMessage(error, 'Failed to delete'), variant: 'destructive' });
    },
  });

  const editMessageMutation = useMutation({
    mutationFn: async ({ messageId, content }: { messageId: string; content: string }) => {
      const { error } = await supabase.rpc('edit_group_message', {
        p_message_id: messageId,
        p_content: content.trim(),
      });
      if (error) throw error;
    },
    onMutate: async ({ messageId, content }) => {
      const prev = queryClient.getQueryData<GroupMessage[]>(queryKey);
      queryClient.setQueryData<GroupMessage[]>(queryKey, (p = []) =>
        p.map((m) =>
          m.id === messageId
            ? { ...m, content: content.trim(), edited_at: new Date().toISOString() }
            : m,
        ),
      );
      return { prev };
    },
    onError: (error: unknown, _v, ctx) => {
      const prior = ctx?.prev?.find(row => row.id === _v.messageId);
      if (prior) queryClient.setQueryData<GroupMessage[]>(queryKey, rows => rows?.map(row =>
        row.id === _v.messageId && row.content === _v.content.trim()
          ? { ...row, content: prior.content, edited_at: prior.edited_at } : row));
      toast({ title: 'Error', description: getErrorMessage(error, 'Failed to update message'), variant: 'destructive' });
    },
  });

  // Converted from a manual async to a proper mutation so each in-flight
  // pin toggle owns its own `prev` snapshot via onMutate/onError context.
  // Pre-conversion, two rapid clicks shared a closure pattern that could
  // rollback to a stale snapshot if the calls interleaved with failures.
  const togglePinMessageMutation = useMutation({
    mutationFn: async ({ messageId, pinned }: { messageId: string; pinned: boolean }) => {
      const { error } = await supabase.rpc('set_group_message_pin', {
        p_message_id: messageId,
        p_pinned: pinned,
      });
      if (error) throw error;
    },
    onMutate: async ({ messageId, pinned }) => {
      const prev = queryClient.getQueryData<GroupMessage[]>(queryKey);
      queryClient.setQueryData<GroupMessage[]>(queryKey, (p = []) =>
        p.map((m) => {
          if (m.id === messageId) return { ...m, is_pinned: pinned };
          if (pinned && m.is_pinned) return { ...m, is_pinned: false };
          return m;
        }),
      );
      return { prev };
    },
    onSuccess: (_d, { pinned }) => {
      toast({ title: pinned ? 'Pinned' : 'Unpinned' });
    },
    onError: (error: unknown, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData<GroupMessage[]>(queryKey, rows => rows?.map(row => {
        const prior = ctx.prev?.find(item => item.id === row.id);
        return prior && (row.id === _v.messageId || (_v.pinned && prior.is_pinned))
          ? { ...row, is_pinned: prior.is_pinned } : row;
      }));
      toast({ title: 'Error', description: getErrorMessage(error, 'Failed to update pin'), variant: 'destructive' });
    },
  });

  const toggleReactionMutation = useMutation({
    mutationFn: async ({ messageId, emoji }: { messageId: string; emoji: string }) => {
      const { error } = await supabase.rpc('toggle_group_message_reaction', {
        p_message_id: messageId,
        p_emoji: emoji,
      });
      if (error) throw error;
    },
    onMutate: async ({ messageId, emoji }) => {
      const previous = queryClient.getQueryData<GroupMessage[]>(queryKey);
      queryClient.setQueryData<GroupMessage[]>(queryKey, (current = []) =>
        current.map((message) => {
          if (message.id !== messageId) return message;
          return { ...message, reactions: toggleOwnReaction(message.reactions ?? [], emoji) };
        }),
      );
      return { previous };
    },
    onError: (error: unknown, _variables, context) => {
      const prior = context?.previous?.find(row => row.id === _variables.messageId);
      if (prior) queryClient.setQueryData<GroupMessage[]>(queryKey, rows => rows?.map(row =>
        row.id === prior.id ? { ...row, reactions: toggleOwnReaction(row.reactions ?? [], _variables.emoji) } : row));
      toast({
        title: 'Reaction failed',
        description: getErrorMessage(error, 'Please try again'),
        variant: 'destructive',
      });
    },
  });

  // Stable actions let a long thread skip renders while the composer changes.
  const { mutateAsync: edit } = editMessageMutation;
  const { mutate: pin } = togglePinMessageMutation;
  const { mutate: react } = toggleReactionMutation;
  const editMessage = useCallback((messageId: string, content: string) =>
    edit({ messageId, content }), [edit]);
  const togglePinMessage = useCallback((messageId: string, pinned: boolean) =>
    pin({ messageId, pinned }), [pin]);
  const toggleReaction = useCallback((messageId: string, emoji: string) =>
    react({ messageId, emoji }), [react]);

  return {
    messages,
    loading,
    isError,
    hasOlder,
    loadingOlder,
    loadOlder,
    sending: messages.some(row => row._status === 'sending'),
    sendMessage,
    retryMessage,
    deleteMessage: deleteMessageMutation.mutateAsync,
    editMessage,
    togglePinMessage,
    toggleReaction,
    refetch,
  };
}
