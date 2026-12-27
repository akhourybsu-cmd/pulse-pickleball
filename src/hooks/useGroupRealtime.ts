import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { GroupMessage } from './useGroupChat';
import type { GroupPost } from './useGroupPosts';
import type { PostComment } from './useGroupPostComments';
import type { GroupEvent } from './useGroupEvents';
import { deliverGroupMessage, groupChatKey } from '@/lib/chat/groupMessageState';
import { watchChatConnection, type ChatConnection } from '@/lib/chat/liveSync';
import { applyRemoteReactionDelta } from '@/lib/chat/reactions';
import { withAuthDeadline } from '@/lib/authDeadline';
import { useAuthState } from '@/hooks/useAuthState';

/**
 * Granular realtime: patch React Query caches in place instead of invalidating.
 * This keeps the feed/chat snappy and avoids re-running the multi-query fetch
 * for every reaction or comment that streams in.
 *
 * Messages from this sender also arrive on other devices. Reconcile them
 * by durable message id instead of discarding self-originated inserts.
 */
export function useGroupRealtime(groupId: string | undefined, circle = false) {
  const queryClient = useQueryClient();
  const { user } = useAuthState();
  const currentUserId = user?.id ?? null;
  const [connection, setConnection] = useState<ChatConnection>('ready');

  useEffect(() => {
    setConnection('ready');
    if (!groupId || !currentUserId) return;

    const messagesKey = groupChatKey(groupId, currentUserId);
    let disposed = false;
    const pendingProfiles = new Set<string>();
    const live = watchChatConnection(
      () => queryClient.invalidateQueries({ queryKey: messagesKey, exact: true }),
      setConnection,
    );
    const postsKey = ['group-posts', groupId];

    const hydrateProfile = async (userId: string) => {
      // Try cache first via any existing message/post with the same author
      const fromMessages = (queryClient.getQueryData<GroupMessage[]>(messagesKey) || [])
        .find((m) => m.user_id === userId && m.profile)?.profile;
      if (fromMessages) return fromMessages;
      const fromPosts = (queryClient.getQueryData<GroupPost[]>(postsKey) || [])
        .find((p) => p.user_id === userId)?.profile;
      if (fromPosts) return fromPosts;
      const { data } = await withAuthDeadline(signal => supabase
        .from('profiles_public')
        .select('id, display_name, full_name, avatar_url, current_rating')
        .eq('id', userId)
        .abortSignal(signal)
        .maybeSingle()).catch(() => ({ data: undefined }));
      return data || undefined;
    };

    const membersKey = ['group-members', groupId, currentUserId];
    const detailKey = ['group-detail', groupId, currentUserId];
    type Member = { id: string; user_id: string; role: string; status: string };
    const roster = () => queryClient.getQueryData<{ members: Member[] }>(membersKey)?.members;
    const refreshRoster = () => {
      if (disposed) return;
      void queryClient.invalidateQueries({ queryKey: ['group-members', groupId] });
      void queryClient.invalidateQueries({ queryKey: ['group-detail', groupId] });
      if (circle) void queryClient.invalidateQueries({ queryKey: ['group-inbox', currentUserId] });
    };

    const channel = supabase
      .channel(`group_realtime_${groupId}`)

      // ===== Messages =====
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'group_messages',
        filter: `group_id=eq.${groupId}`,
      }, (payload) => {
        const row = payload.new as GroupMessage;
        if (disposed || row.group_id !== groupId) return;
        // Render first. A slow profile request must never hold up a message,
        // reorder a burst, or bring a deleted message back into the chat.
        const rows = queryClient.setQueryData<GroupMessage[]>(messagesKey,
          (previous = []) => deliverGroupMessage(previous, row));
        if (row.user_id === currentUserId || pendingProfiles.has(row.user_id) ||
            rows?.some(message => message.user_id === row.user_id && message.profile)) return;
        pendingProfiles.add(row.user_id);
        void hydrateProfile(row.user_id).then(profile => {
          if (disposed || !profile) return;
          queryClient.setQueryData<GroupMessage[]>(messagesKey, current => current?.map(message =>
            message.user_id === row.user_id && !message.profile ? { ...message, profile } : message));
        }).catch(() => live.schedule()).finally(() => pendingProfiles.delete(row.user_id));
      })
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'group_messages',
        filter: `group_id=eq.${groupId}`,
      }, (payload) => {
        const row = payload.new as GroupMessage;
        if (disposed || row.group_id !== groupId) return;
        queryClient.setQueryData<GroupMessage[]>(messagesKey, (prev = []) =>
          prev.map((m) => (m.id === row.id ? { ...m, ...row } : (
            // If this row was pinned, unpin any others to keep single-pin invariant.
            row.is_pinned && m.is_pinned ? { ...m, is_pinned: false } : m
          ))),
        );
      })
      .on('postgres_changes', {
        // Postgres DELETE payloads may contain only the primary key.
        event: 'DELETE', schema: 'public', table: 'group_messages',
      }, (payload) => {
        const { id } = payload.old as Pick<GroupMessage, 'id'>;
        if (disposed || !id) return;
        queryClient.setQueryData<GroupMessage[]>(messagesKey, rows =>
          rows?.some(row => row.id === id) ? rows.filter(row => row.id !== id) : undefined);
      })

      // Message reactions are patched independently so a busy chat does not
      // refetch its entire history whenever someone taps an emoji.
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'group_message_reactions',
      }, (payload) => {
        const row = (payload.eventType === 'DELETE' ? payload.old : payload.new) as {
          message_id?: string;
          user_id?: string;
          emoji?: string;
        };
        if (disposed || !row.message_id || !row.emoji || row.user_id === currentUserId) return;

        if (!queryClient.getQueryData<GroupMessage[]>(messagesKey)?.some(message => message.id === row.message_id)) return;
        queryClient.setQueryData<GroupMessage[]>(messagesKey, (prev = []) =>
          prev.map((message) => {
            if (message.id !== row.message_id) return message;
            const delta = payload.eventType === 'INSERT' ? 1 : payload.eventType === 'DELETE' ? -1 : 0;
            return delta === 0
              ? message
              : {
                  ...message,
                  reactions: applyRemoteReactionDelta(message.reactions ?? [], row.emoji!, delta),
                };
          }),
        );
      })

      // ===== Posts =====
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'group_posts',
        filter: `group_id=eq.${groupId}`,
      }, async (payload) => {
        const row = payload.new as GroupPost;
        if (row.user_id === currentUserId) {
          // Self post: optimistic row is already in cache. Swap temp id for real.
          queryClient.setQueryData<GroupPost[]>(postsKey, (prev = []) => {
            if (prev.some((p) => p.id === row.id)) return prev;
            const idx = prev.findIndex(
              (p) => p.id.startsWith('temp-') && p.user_id === row.user_id && p.content === row.content,
            );
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = { ...next[idx], ...row, id: row.id };
              return next;
            }
            return prev;
          });
          return;
        }
        const profile = await hydrateProfile(row.user_id);
        queryClient.setQueryData<GroupPost[]>(postsKey, (prev = []) => {
          if (prev.some((p) => p.id === row.id)) return prev;
          const newPost = {
            ...row,
            profile,
            reactions: [],
            comment_count: 0,
            participant_count: 0,
            user_joined: false,
          } as GroupPost;
          // Keep pinned-first ordering, otherwise prepend.
          const pinned = prev.filter((p) => p.pinned);
          const rest = prev.filter((p) => !p.pinned);
          return row.pinned ? [newPost, ...pinned, ...rest] : [...pinned, newPost, ...rest];
        });
      })
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'group_posts',
        filter: `group_id=eq.${groupId}`,
      }, (payload) => {
        const row = payload.new as GroupPost;
        // A newly approved post may not have been visible when this feed
        // loaded. Reconcile its author and engagement before displaying it.
        const cached = queryClient.getQueryData<GroupPost[]>(postsKey);
        if (row.approval_status === 'published' && cached && !cached.some((post) => post.id === row.id)) {
          void queryClient.invalidateQueries({ queryKey: postsKey });
          return;
        }
        queryClient.setQueryData<GroupPost[]>(postsKey, (prev = []) =>
          prev.map((p) => (p.id === row.id ? { ...p, ...row } : p)),
        );
      })
      .on('postgres_changes', {
        event: 'DELETE', schema: 'public', table: 'group_posts',
        filter: `group_id=eq.${groupId}`,
      }, (payload) => {
        const oldRow = payload.old as Pick<GroupPost, 'id'>;
        queryClient.setQueryData<GroupPost[]>(postsKey, (prev = []) =>
          prev.filter((p) => p.id !== oldRow.id),
        );
      })

      // ===== Post reactions (patch single post) =====
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'group_post_reactions',
      }, (payload) => {
        const row = (payload.new || payload.old) as Partial<{
          post_id: string;
          user_id: string;
          emoji: string;
        }>;
        if (!row?.post_id) return;
        const isSelf = row.user_id === currentUserId;
        if (isSelf) return; // optimistic already applied
        queryClient.setQueryData<GroupPost[]>(postsKey, (prev = []) =>
          prev.map((p) => {
            if (p.id !== row.post_id) return p;
            const reactions = [...(p.reactions || [])];
            const entry = reactions.find((r) => r.emoji === row.emoji);
            if (payload.eventType === 'INSERT') {
              if (entry) entry.count += 1;
              else reactions.push({ emoji: row.emoji, count: 1, user_reacted: false });
            } else if (payload.eventType === 'DELETE') {
              if (entry) {
                entry.count = Math.max(0, entry.count - 1);
              }
            }
            return { ...p, reactions: reactions.filter((r) => r.count > 0) };
          }),
        );
      })

      // ===== Post comments (bump parent count + patch comments cache) =====
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'group_post_comments',
      }, async (payload) => {
        const row = (payload.new || payload.old) as Partial<PostComment>;
        if (!row?.post_id) return;
        const delta = payload.eventType === 'INSERT' ? 1
          : payload.eventType === 'DELETE' ? -1 : 0;
        if (delta !== 0) {
          queryClient.setQueryData<GroupPost[]>(postsKey, (prev = []) =>
            prev.map((p) =>
              p.id === row.post_id
                ? { ...p, comment_count: Math.max(0, (p.comment_count || 0) + delta) }
                : p,
            ),
          );
        }
        // If a comments sheet is open for this post, patch its cache too.
        const commentsKey = ['post-comments', row.post_id];
        const cached = queryClient.getQueryData<PostComment[]>(commentsKey);
        if (!cached) return; // sheet not open
        if (payload.eventType === 'INSERT') {
          if (row.user_id === currentUserId) return; // optimistic handled it
          const { id, post_id, user_id, content, created_at, updated_at, parent_comment_id } = row;
          if (typeof id !== 'string' || typeof post_id !== 'string' || typeof user_id !== 'string' || typeof content !== 'string' || typeof created_at !== 'string' || typeof updated_at !== 'string') {
            void queryClient.invalidateQueries({ queryKey: commentsKey });
            return;
          }
          const profile = await hydrateProfile(user_id);
          queryClient.setQueryData<PostComment[]>(commentsKey, (prev = []) => {
            if (prev.some((c) => c.id === row.id)) return prev;
            const newC: PostComment = { id, post_id, user_id, content, created_at, updated_at, parent_comment_id: parent_comment_id ?? null, profile, replies: [] };
            if (row.parent_comment_id) {
              return prev.map((c) =>
                c.id === row.parent_comment_id
                  ? { ...c, replies: [...(c.replies || []), newC] }
                  : c,
              );
            }
            return [...prev, newC];
          });
        } else if (payload.eventType === 'DELETE') {
          queryClient.setQueryData<PostComment[]>(commentsKey, (prev = []) =>
            prev
              .filter((c) => c.id !== row.id)
              .map((c) => ({ ...c, replies: (c.replies || []).filter((r) => r.id !== row.id) })),
          );
        }
      })

      // ===== LFG participants (patch participant_count on the post) =====
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'group_post_participants',
      }, (payload) => {
        const row = (payload.new || payload.old) as Partial<{
          post_id: string;
          user_id: string;
        }>;
        if (!row?.post_id || row.user_id === currentUserId) return;
        const delta = payload.eventType === 'INSERT' ? 1
          : payload.eventType === 'DELETE' ? -1 : 0;
        if (!delta) return;
        queryClient.setQueryData<GroupPost[]>(postsKey, (prev = []) =>
          prev.map((p) =>
            p.id === row.post_id
              ? { ...p, participant_count: Math.max(0, (p.participant_count || 0) + delta) }
              : p,
          ),
        );
      })

      // ===== Lower-frequency tables — invalidate as before =====
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'group_events',
        filter: `group_id=eq.${groupId}`,
      }, () => {
        queryClient.invalidateQueries({ queryKey: ['group-events', groupId] });
      })
      // RSVP changes patch the affected event's rsvp counts in place
      // instead of invalidating the entire events list. Pre-patch, 20
      // concurrent RSVPs to one event caused 20 full ['group-events']
      // refetches. Mirrors the post-reactions patch pattern above.
      // Self-originated changes are skipped — the optimistic update
      // in useGroupEvents.toggleRSVP already applied them locally.
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'group_event_rsvps',
      }, (payload) => {
        const newRow = payload.new as { event_id?: string; user_id?: string; status?: GroupEvent['user_rsvp'] } | null;
        const oldRow = payload.old as { event_id?: string; user_id?: string; status?: GroupEvent['user_rsvp'] } | null;
        const eventId = newRow?.event_id ?? oldRow?.event_id;
        if (!eventId) return;
        const userId = newRow?.user_id ?? oldRow?.user_id;
        if (userId === currentUserId) return; // optimistic already applied

        const key = ['group-events', groupId];
        queryClient.setQueryData<GroupEvent[]>(key, (prev) => {
          if (!prev) return prev;
          // Skip if the event isn't in this group's cached list (the
          // subscription is unfiltered by group_id since rsvps don't
          // carry one; non-matching events are just no-ops).
          const idx = prev.findIndex((e) => e.id === eventId);
          if (idx === -1) return prev;
          const event = prev[idx];
          const rsvps = { ...(event.rsvps ?? { going: 0, maybe: 0, not_going: 0, waitlist: 0 }) };
          const bump = (status: GroupEvent['user_rsvp'], delta: number) => {
            if (!status) return;
            (rsvps as Record<string, number>)[status] = Math.max(
              0,
              ((rsvps as Record<string, number>)[status] || 0) + delta,
            );
          };
          if (payload.eventType === 'INSERT') {
            bump(newRow?.status, +1);
          } else if (payload.eventType === 'DELETE') {
            bump(oldRow?.status, -1);
          } else if (payload.eventType === 'UPDATE') {
            if (oldRow?.status !== newRow?.status) {
              bump(oldRow?.status, -1);
              bump(newRow?.status, +1);
            }
          }
          const next = [...prev];
          next[idx] = { ...event, rsvps };
          return next;
        });
      })
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'group_members',
        filter: `group_id=eq.${groupId}`,
      }, payload => {
        // A read receipt is also a membership update. Skip two full roster
        // requests for each reader when neither their role nor status changed.
        if (circle && payload.eventType === 'UPDATE') {
          const row = payload.new as Member;
          const prior = roster()?.find(member => member.id === row.id);
          if (prior && row.status === prior.status && row.role === prior.role) return;
        }
        refreshRoster();
      });

    if (circle) {
      // DELETE may carry only the primary key and miss the group_id filter.
      channel.on('postgres_changes', {
        event: 'DELETE', schema: 'public', table: 'group_members',
      }, payload => {
        const id = (payload.old as { id?: string }).id;
        if (disposed || !id) return;
        const detail = queryClient.getQueryData<{ membership?: Member | null }>(detailKey);
        if (detail?.membership?.id === id) {
          queryClient.setQueryData(detailKey, { ...detail, membership: null });
          queryClient.removeQueries({ queryKey: messagesKey, exact: true });
          queryClient.removeQueries({ queryKey: membersKey, exact: true });
        } else if (!roster()?.some(member => member.id === id)) return;
        refreshRoster();
      });
    }
    channel.subscribe(live.status);

    return () => {
      disposed = true;
      live.close();
      void supabase.removeChannel(channel);
    };
  }, [currentUserId, groupId, queryClient, circle]);

  return connection;
}
