import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuthState } from '@/hooks/useAuthState';

interface OnlineUser {
  user_id: string;
  online_at: string;
  display_name?: string;
  avatar_url?: string;
}

// A player can have a phone and a desktop session on the same court.
export function distinctOnlinePlayers(state: Record<string, OnlineUser[]>) {
  const players = new Map<string, OnlineUser>();
  for (const connections of Object.values(state)) {
    for (const player of connections) {
      if (player.user_id) players.set(player.user_id, player);
    }
  }
  return Array.from(players.values());
}

export function useGroupPresence(groupId: string | undefined) {
  const { user, profile } = useAuthState();
  const userId = user?.id;
  const displayName = profile?.display_name || profile?.full_name || 'Player';
  const avatar = profile?.avatar_url;
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    setOnlineUsers([]);
    setIsConnected(false);
    if (!groupId || !userId) return;

    let active = true;
    const channel = supabase.channel(`group-presence-${groupId}`, {
      config: { presence: { key: userId } },
    });
    channel.on('presence', { event: 'sync' }, () => {
      if (!active) return;
      setOnlineUsers(distinctOnlinePlayers(channel.presenceState<OnlineUser>()));
    }).subscribe(status => {
      if (!active) return;
      const reset = () => {
        if (!active) return;
        setOnlineUsers([]);
        setIsConnected(false);
      };
      if (status !== 'SUBSCRIBED') return reset();
      setIsConnected(true);
      void channel.track({
        user_id: userId,
        online_at: new Date().toISOString(),
        display_name: displayName,
        avatar_url: avatar,
      }).then(result => { if (result !== 'ok') reset(); }).catch(reset);
    });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [groupId, userId, displayName, avatar]);

  const isOnline = useCallback((userId: string) =>
    onlineUsers.some(player => player.user_id === userId), [onlineUsers]);

  return { onlineUsers, onlineCount: onlineUsers.length, isOnline, isConnected };
}
