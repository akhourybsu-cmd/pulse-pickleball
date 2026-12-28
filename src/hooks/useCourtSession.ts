import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { withAuthDeadline } from "@/lib/authDeadline";
import { useAuthState } from "@/hooks/useAuthState";
import { useToast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";

interface Profile {
  full_name: string;
  display_name: string | null;
  current_rating: number | null;
}

const unknownPlayer: Profile = { full_name: "Player", display_name: null, current_rating: null };

async function readSession(id: string | null, userId: string, kiosk: boolean, signal: AbortSignal) {
  const query = supabase.from("sessions")
    .select("id, name, created_by, num_courts, start_time, qr_join_url, courts:court_id(name)")
    .eq("status", "active");
  const { data: session, error } = await (id ? query.eq("id", id)
    : query.order("created_at", { ascending: false }).limit(1)).abortSignal(signal).maybeSingle();
  if (error) throw error;
  if (!session) return null;
  if (kiosk && session.created_by !== userId) return { denied: true } as const;

  // Do not fetch or subscribe to player data until the session is authorized.
  const [presence, queue, tickets] = await Promise.all([
    (kiosk ? supabase.from("check_ins").select("id") : supabase.from("check_ins").select("id, player_id"))
      .eq("session_id", session.id).eq("status", "active").abortSignal(signal),
    supabase.from("queue_entries").select("id, player_id, box_number, profiles:player_id (display_name, full_name, current_rating)")
      .eq("session_id", session.id).eq("status", "waiting").order("joined_at").abortSignal(signal),
    supabase.from("match_tickets").select(`
      id, court_number, status, team1_player1_id, team1_player2_id, team2_player1_id, team2_player2_id,
      team1_player1:profiles!match_tickets_team1_player1_id_fkey (display_name, full_name, current_rating),
      team1_player2:profiles!match_tickets_team1_player2_id_fkey (display_name, full_name, current_rating),
      team2_player1:profiles!match_tickets_team2_player1_id_fkey (display_name, full_name, current_rating),
      team2_player2:profiles!match_tickets_team2_player2_id_fkey (display_name, full_name, current_rating)
    `).eq("session_id", session.id).in("status", ["on-deck", "live"]).order("court_number").abortSignal(signal),
  ]);
  if (presence.error || queue.error || tickets.error) throw presence.error || queue.error || tickets.error;
  return {
    denied: false as const,
    session,
    checkIns: presence.data as { id: string; player_id?: string }[],
    queueEntries: queue.data.map(entry => ({
      ...entry, profiles: { id: entry.player_id, ...(entry.profiles ?? unknownPlayer) },
    })),
    matchTickets: tickets.data.map(ticket => ({
      ...ticket,
      team1_player1: ticket.team1_player1 ?? unknownPlayer,
      team1_player2: ticket.team1_player2 ?? unknownPlayer,
      team2_player1: ticket.team2_player1 ?? unknownPlayer,
      team2_player2: ticket.team2_player2 ?? unknownPlayer,
    })),
  };
}

export function useCourtSession(id: string | null, kiosk = false) {
  const { user, isAuthenticated, loading } = useAuthState();
  const userId = isAuthenticated && !loading ? user?.id : undefined;
  const navigate = useNavigate();
  const { toast } = useToast();
  const result = useQuery({
    queryKey: ["court-session", id, userId, kiosk],
    enabled: !!userId && (!kiosk || !!id),
    queryFn: () => withAuthDeadline(signal => readSession(id, userId!, kiosk, signal)),
    staleTime: 0, gcTime: 0, retry: false,
    refetchInterval: kiosk ? 5000 : 30000,
    refetchOnWindowFocus: true,
  });
  const { data, refetch } = result;
  const board = data?.denied === false ? data : null;
  const sessionId = board?.session.id;
  useEffect(() => {
    if (!sessionId || !userId) return;
    let active = true;
    let change: ReturnType<typeof setTimeout> | undefined;
    let exit: ReturnType<typeof setTimeout> | undefined;
    const changed = () => {
      if (!active || change !== undefined) return;
      change = setTimeout(() => {
        change = undefined;
        if (active) void refetch();
      }, 120);
    };
    const filter = { event: "*" as const, schema: "public", filter: "session_id=eq." + sessionId };
    // RealtimeChannel handles rejoining. Creating channels in a reconnect
    // timeout leaked subscriptions when navigating away or losing the network.
    let connected = false;
    const channel = supabase.channel((kiosk ? "kiosk_" : "session_") + sessionId)
      .on("postgres_changes", { ...filter, table: "check_ins" }, changed)
      .on("postgres_changes", { ...filter, table: "queue_entries" }, changed)
      .on("postgres_changes", { ...filter, table: "match_tickets" }, payload => {
        if (!active) return;
        changed();
        if (kiosk || payload.eventType !== "INSERT") return;
        const t = payload.new;
        if ([t.team1_player1_id, t.team1_player2_id, t.team2_player1_id, t.team2_player2_id].includes(userId)) {
          toast({ title: "🎾 You're Up!", description: "Report to Court " + t.court_number, duration: 10000 });
        }
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "sessions", filter: "id=eq." + sessionId }, payload => {
        if (!active) return;
        if (kiosk || payload.new.status !== "completed") return changed();
        if (exit !== undefined) return;
        toast({ title: "Session Ended", description: "This session has been closed by the admin", variant: "destructive" });
        exit = setTimeout(() => navigate("/player/dashboard"), 3000);
      })
      .subscribe(status => {
        if (status !== "SUBSCRIBED") return;
        if (connected) changed();
        connected = true;
      });
    return () => {
      active = false;
      clearTimeout(change);
      clearTimeout(exit);
      void supabase.removeChannel(channel);
    };
  }, [sessionId, userId, kiosk, toast, navigate, refetch]);
  return { board, userId, denied: data?.denied, refetch, loading: result.isLoading, failed: result.isError || result.isPaused };
}
