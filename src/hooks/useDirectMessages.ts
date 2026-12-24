import { useDmInboxState as useDirectMessagesState } from './useDmInbox';
import {
  createContext,
  createElement,
  useState,
  useEffect,
  useCallback,
  useContext,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getErrorCode } from '@/lib/getErrorMessage';
import { watchChatConnection, type ChatConnection } from '@/lib/chat/liveSync';
import { beforeMessage, readChatWindow, type ChatCursor } from '@/lib/chat/history';
import { withAuthDeadline } from '@/lib/authDeadline';
import { toast } from 'sonner';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useLocation } from 'react-router-dom';
import { useAuthState } from '@/hooks/useAuthState';
import {
  mergeDirectMessageRealtime,
  mergeDirectMessageSnapshot,
  reconcileDirectMessageAck,
} from '@/lib/chat/directMessageState';

export interface ConversationParticipant {
  id: string;
  user_id: string;
  display_name: string | null;
  full_name: string | null;
  avatar_url: string | null;
  current_rating: number | null;
}

export interface DirectMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  client_id?: string | null;
  /** Set on optimistic rows pre-server-ACK so the realtime handler can
   *  swap by client id rather than blind-appending a duplicate. */
  _clientId?: string;
  /** Lifecycle: 'sending' while the network request is in flight,
   *  'sent' after server confirms, 'failed' on error (retry-able). */
  _status?: 'sending' | 'sent' | 'failed';
}

export interface ConversationPreview {
  id: string;
  updated_at: string;
  participant: ConversationParticipant;
  lastMessage: DirectMessage | null;
  unreadCount: number;
  isMuted: boolean;
  leftAt: string | null;
}

type DirectMessagesValue = ReturnType<typeof useDirectMessagesState>;
const DirectMessagesContext = createContext<DirectMessagesValue | null>(null);

/** Keep one inbox query + realtime channel alive for the entire player shell. */
export function DirectMessagesProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const isInboxRoute =
    location.pathname === '/player/social' ||
    location.pathname === '/player/friends' ||
    location.pathname.startsWith('/player/messages');
  const [ready, setReady] = useState(isInboxRoute);

  useEffect(() => {
    if (isInboxRoute) {
      setReady(true);
      return;
    }

    // Inbox previews are useful globally for the badge, but they should not
    // compete with auth + dashboard data during first paint. Start them as
    // soon as the browser is idle (or shortly after on older webviews).
    const browserWindow = window as typeof window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    if (browserWindow.requestIdleCallback) {
      const handle = browserWindow.requestIdleCallback(() => setReady(true), { timeout: 1800 });
      return () => browserWindow.cancelIdleCallback?.(handle);
    }

    const handle = window.setTimeout(() => setReady(true), 900);
    return () => window.clearTimeout(handle);
  }, [isInboxRoute]);

  const value = useDirectMessagesState(ready);
  return createElement(DirectMessagesContext.Provider, { value }, children);
}

export function useDirectMessages(): DirectMessagesValue {
  const shared = useContext(DirectMessagesContext);
  // The disabled fallback preserves standalone use in isolated component
  // harnesses while avoiding duplicate requests inside the player provider.
  const standalone = useDirectMessagesState(shared === null);
  return shared ?? standalone;
}

// How many messages to load per page. The thread opens on the newest page
// and pulls older messages on demand (no more fetching an entire history).
const DM_PAGE_SIZE = 40;

async function readMessages(id: string, signal: AbortSignal, before?: ChatCursor) {
  let page = supabase.from('direct_messages').select('*').eq('conversation_id', id)
    .order('created_at', { ascending: false }).order('id', { ascending: false });
  if (before) page = page.or(beforeMessage(before));
  const { data, error } = await page.limit(DM_PAGE_SIZE).abortSignal(signal);
  if (error) throw error;
  return (data ?? []) as DirectMessage[];
}

async function readMembership(id: string, userId: string, signal: AbortSignal) {
  const { data, error } = await supabase.from('conversation_participants')
    .select('user_id, is_muted, left_at, last_read_at').eq('conversation_id', id).abortSignal(signal);
  if (error) throw error;
  const viewer = data?.find(member => member.user_id === userId);
  const other = data?.find(member => member.user_id !== userId);
  if (!viewer || !other || signal.aborted) return null;

  const { data: profile, error: profileError } = await supabase.from('profiles_public')
    .select('id, display_name, full_name, avatar_url, current_rating')
    .eq('id', other.user_id).abortSignal(signal).maybeSingle();
  if (profileError) throw profileError;
  return {
    viewer: { isMuted: !!viewer.is_muted, leftAt: viewer.left_at, lastReadAt: viewer.last_read_at },
    participant: {
      id: other.user_id, user_id: other.user_id,
      display_name: profile?.display_name ?? null,
      full_name: profile?.full_name ?? null,
      avatar_url: profile?.avatar_url ?? null,
      current_rating: profile?.current_rating ?? null,
    },
  };
}

export function useConversation(conversationId: string | null) {
  const { user, profile } = useAuthState();
  const userId = user?.id ?? null;
  // Token refreshes replace the User object. Only a different account or
  // conversation should reset the thread, its scroll position, and subscription.
  const scope = useMemo(() => ({ key: `${userId}:${conversationId}` }), [userId, conversationId]);
  const activeScopeRef = useRef<typeof scope | null>(scope);
  activeScopeRef.current = scope;
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [participant, setParticipant] = useState<ConversationParticipant | null>(null);
  const [viewerMembership, setViewerMembership] = useState<{
    isMuted: boolean;
    leftAt: string | null;
    lastReadAt: string | null;
  } | null>(null);
  // True when the conversation has no other participant visible to this
  // user — an invalid id, or a conversation they're not part of (RLS
  // returns zero rows for both cases). Without this the page rendered
  // an empty chat with "Player" as the header, indistinguishable from
  // a real conversation.
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadedScopeKey, setLoadedScopeKey] = useState<string | null>(null);
  const [resolvedParticipantScope, setResolvedParticipantScope] = useState<string | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const fetchSequenceRef = useRef(0);
  const [connection, setConnection] = useState<ChatConnection>('ready');
  const latest = useRef<DirectMessage>();
  const reads = useRef<Promise<void> | null>(null);
  const pendingSends = useRef(new Set<string>());

  const fetchMessages = useCallback(async () => {
    if (!conversationId || !userId || activeScopeRef.current !== scope) return;
    const requestSequence = ++fetchSequenceRef.current;
    const anchor = latest.current;
    setRefreshing(true);
    try {
      // Resolve access in parallel with history. Release the thread only when
      // both the viewer and the other participant have been verified.
      const [page, membership] = await withAuthDeadline(signal => Promise.all([
        readChatWindow(before => readMessages(conversationId, signal, before), DM_PAGE_SIZE, anchor),
        readMembership(conversationId, userId, signal),
      ]));
      if (activeScopeRef.current !== scope || fetchSequenceRef.current !== requestSequence) return;
      setLoadedScopeKey(scope.key);
      setResolvedParticipantScope(scope.key);
      setParticipant(membership?.participant ?? null);
      setViewerMembership(membership?.viewer ?? null);
      setNotFound(!membership);
      setLoadError(false);
      if (!membership) {
        latest.current = undefined;
        setMessages([]);
        setHasMore(false);
        return;
      }
      if (!anchor) setHasMore(page.length === DM_PAGE_SIZE);
      latest.current = page.at(-1) ?? anchor;
      setMessages(previous => mergeDirectMessageSnapshot(previous, page));
    } catch (error: unknown) {
      console.error('Error fetching messages:', error);
      // Malformed id in the URL (not a uuid) errors before the
      // participant check runs — treat it as not-found, not a chat.
      if (
        activeScopeRef.current === scope &&
        fetchSequenceRef.current === requestSequence
      ) {
        setLoadedScopeKey(scope.key);
        setResolvedParticipantScope(scope.key);
        if (getErrorCode(error) === '22P02') setNotFound(true);
        else setLoadError(true);
      }
    } finally {
      if (
        activeScopeRef.current === scope &&
        fetchSequenceRef.current === requestSequence
      ) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [conversationId, userId, scope]);

  useEffect(() => {
    activeScopeRef.current = scope;
    fetchSequenceRef.current += 1;
    setMessages([]);
    setParticipant(null);
    setViewerMembership(null);
    setNotFound(false);
    setLoadError(false);
    setRefreshing(false);
    setLoadedScopeKey(null);
    setResolvedParticipantScope(null);
    setHasMore(false);
    setLoadingOlder(false);
    setLoading(!!conversationId);
    if (!conversationId || !userId) {
      setLoading(false);
      return;
    }

    latest.current = undefined;
    setConnection('ready');
    const pending = pendingSends.current;
    reads.current = fetchMessages();
    const live = watchChatConnection(async () => {
      // An early subscription must not cancel the initial read or leave a gap.
      await reads.current;
      if (activeScopeRef.current === scope) await fetchMessages();
    }, setConnection);

    const channel = supabase
      .channel(`dm-${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'direct_messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const incoming = payload.new as DirectMessage;
          if (activeScopeRef.current !== scope || incoming.conversation_id !== conversationId) return;
          if (incoming.sender_id === userId && incoming.client_id) pendingSends.current.delete(incoming.client_id);
          setMessages((previous) => mergeDirectMessageRealtime(previous, incoming));
        }
      )
      .subscribe(live.status);
    channelRef.current = channel;

    return () => {
      if (activeScopeRef.current === scope) activeScopeRef.current = null;
      fetchSequenceRef.current += 1;
      live.close();
      pending.clear();
      reads.current = null;
      if (channelRef.current === channel) channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [conversationId, fetchMessages, userId, scope]);

  const recoverAcknowledgedMessage = useCallback(async (clientId: string): Promise<boolean> => {
    if (!conversationId || !userId || activeScopeRef.current !== scope) return false;
    try {
      const { data, error } = await withAuthDeadline(signal => supabase
        .from('direct_messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .eq('sender_id', userId)
        .eq('client_id', clientId)
        .abortSignal(signal).maybeSingle());
      if (error || !data || activeScopeRef.current !== scope) return false;
      setMessages((previous) =>
        reconcileDirectMessageAck(previous, data as DirectMessage, clientId),
      );
      return true;
    } catch {
      return false;
    }
  }, [conversationId, userId, scope]);

  // The original send and a retry share one durable client id. A realtime echo
  // can win the race with the HTTP response, including a lost response.
  const deliver = useCallback(async (content: string, clientId: string) => {
    if (!conversationId || !userId || pendingSends.current.has(clientId)) return;
    pendingSends.current.add(clientId);
    try {
      const { data, error } = await withAuthDeadline(signal => supabase.from('direct_messages')
        .insert({ conversation_id: conversationId, sender_id: userId, content, client_id: clientId })
        .select('*').abortSignal(signal).single());
      if (error || !data) throw error ?? new Error('No acknowledgement');
      if (activeScopeRef.current === scope) {
        setMessages(previous => reconcileDirectMessageAck(previous, data as DirectMessage, clientId));
      }
    } catch {
      if (activeScopeRef.current !== scope || !pendingSends.current.has(clientId)) return;
      if (await recoverAcknowledgedMessage(clientId)) return;
      if (activeScopeRef.current !== scope || !pendingSends.current.has(clientId)) return;
      setMessages(previous => previous.map(row => row._clientId === clientId ? { ...row, _status: 'failed' as const } : row));
    } finally {
      pendingSends.current.delete(clientId);
    }
  }, [conversationId, userId, scope, recoverAcknowledgedMessage]);

  const sendMessage = useCallback(async (content: string): Promise<boolean> => {
    const trimmed = content.trim();
    if (!conversationId || !trimmed || activeScopeRef.current !== scope) return false;
    if (!userId) {
      toast.error('Not authenticated');
      return false;
    }

    const clientId = crypto.randomUUID();
    const optimistic: DirectMessage = {
      id: `temp-${clientId}`,
      conversation_id: conversationId,
      sender_id: userId,
      content: trimmed,
      created_at: new Date().toISOString(),
      client_id: clientId,
      _clientId: clientId,
      _status: 'sending',
    };
    setMessages(prev => [...prev, optimistic]);

    void deliver(trimmed, clientId);
    return true;
  }, [conversationId, deliver, userId, scope]);

  const retryMessage = useCallback(async (clientId: string) => {
    const target = messages.find(row => row._clientId === clientId && row._status === 'failed');
    if (!target || activeScopeRef.current !== scope || !userId || target.sender_id !== userId) return;
    setMessages(previous => previous.map(row => row._clientId === clientId ? { ...row, _status: 'sending' as const } : row));
    await deliver(target.content, clientId);
  }, [deliver, messages, userId, scope]);

  // Pull the previous page of (older) messages and prepend them. Keyed on the
  // oldest currently-loaded real message's timestamp; dedupes by id defensively.
  const loadOlder = useCallback(async () => {
    if (!conversationId || !userId || activeScopeRef.current !== scope) return;
    const oldest = messages.find((m) => !m._clientId);
    if (!oldest) return;
    setLoadingOlder(true);
    try {
      const data = await withAuthDeadline(signal => readMessages(conversationId, signal, oldest));
      if (activeScopeRef.current !== scope) return;
      const older = (data || []).slice().reverse();
      if (older.length) {
        setMessages((prev) => {
          const existing = new Set(prev.map((m) => m.id));
          const fresh = older.filter((m) => !existing.has(m.id));
          return [...fresh, ...prev];
        });
      }
      setHasMore((data || []).length === DM_PAGE_SIZE);
    } catch (error) {
      console.error('Error loading older messages:', error);
    } finally {
      if (activeScopeRef.current === scope) {
        setLoadingOlder(false);
      }
    }
  }, [conversationId, messages, userId, scope]);

  const visibleMessages = useMemo(
    () => userId && loadedScopeKey === scope.key
      ? messages.filter((message) => message.conversation_id === conversationId) : [],
    [conversationId, messages, loadedScopeKey, scope, userId],
  );

  return {
    messages: visibleMessages,
    loading: !!userId && !!conversationId && (loading ||
      loadedScopeKey !== scope.key || resolvedParticipantScope !== scope.key),
    loadError: resolvedParticipantScope === scope.key && loadError,
    refreshing,
    connection,
    hasMore,
    loadingOlder,
    loadOlder,
    participant: resolvedParticipantScope === scope.key ? participant : null,
    viewerMembership: resolvedParticipantScope === scope.key ? viewerMembership : null,
    currentUserId: userId,
    currentUserDisplayName: profile?.display_name || profile?.full_name || 'Someone',
    notFound: resolvedParticipantScope === scope.key && notFound,
    sendMessage,
    retryMessage,
    channelRef,
    refetch: fetchMessages,
  };
}
