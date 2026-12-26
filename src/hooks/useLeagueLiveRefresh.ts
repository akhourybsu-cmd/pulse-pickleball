import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';

/** Coalesce scoring bursts; refresh on focus/reconnect even without Realtime. */
export function useLeagueLiveRefresh(leagueId: string | undefined, refresh: () => void) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    if (!leagueId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      if (timer || document.visibilityState === 'hidden') return;
      // A busy league may keep sending results for several minutes. Never defer a refresh indefinitely.
      timer = setTimeout(() => {
        timer = undefined;
        if (document.visibilityState !== 'hidden') latest.current();
      }, 350);
    };
    const channel = supabase.channel(`league-operations:${leagueId}:${crypto.randomUUID()}`);
    for (const table of ['league_members', 'league_matches', 'league_seasons', 'league_sessions', 'league_teams', 'league_substitutes', 'league_match_substitutions', 'ladder_sub_requests', 'ladder_week_sitouts', 'ladder_batches']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `league_id=eq.${leagueId}` }, update);
    }
    channel.on('postgres_changes', { event: '*', schema: 'public', table: 'leagues', filter: `id=eq.${leagueId}` }, update);
    let connected = false;
    let reconnecting = false;
    let lastCheck = Date.now();
    channel.subscribe(status => {
      connected = status === 'SUBSCRIBED';
      if (connected && reconnecting) update();
      reconnecting = !connected;
    });
    const fallback = setInterval(() => {
      if (connected && Date.now() - lastCheck < 60_000) return;
      lastCheck = Date.now();
      update();
    }, 20_000);
    window.addEventListener('online', update);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearTimeout(timer); clearInterval(fallback);
      window.removeEventListener('online', update);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
      void supabase.removeChannel(channel);
    };
  }, [leagueId]);
}
