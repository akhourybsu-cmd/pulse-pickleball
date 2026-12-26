import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { leagueProfiles, leagueRows } from '@/lib/leagues/data';
import { leaguePlayerName, matchPlayerIds } from '@/lib/leagues/playerIdentity';
import type { LeagueMatchSubstitution, LeagueSubstitute } from '@/lib/leagues/types';

/**
 * Reads the ladder state for a season: settings, roster, the active
 * (unfinalized) batch with its court groups + games, the current ladder
 * order (latest snapshot), the movements from the last finalized batch,
 * and finalized-batch history.
 *
 * Ladder tables aren't in the generated types yet, so reads use `as never`
 * casts (same pattern as the rest of League Play).
 */

export interface LadderSettings {
  id: string;
  league_id: string;
  season_id: string;
  batches_per_week: number;
  court_count: number;
  total_weeks: number | null;
  movement_rule: string;
  scoring_format: string;
  initial_order_source: "manual" | "pulse_rating" | "random" | "prior_season";
  status: "setup" | "active" | "paused" | "complete";
  auto_advance: boolean;
  self_report_scoring: boolean;
  updated_at: string;
}

export interface LadderBatch {
  id: string;
  week_number: number;
  batch_number: number;
  status: "generated" | "in_progress" | "complete" | "finalized" | "invalidated";
  start_snapshot_id: string;
  result_snapshot_id: string | null;
  session_id: string | null;
}

export interface LadderGroup {
  id: string;
  group_index: number;
  court_number: number | null;
  wave: number;
  player_ids: string[];
}

export interface LadderGame {
  id: string;
  updated_at: string;
  ladder_batch_group_id: string;
  ladder_game_number: number;
  player_a_id: string | null;
  player_b_id: string | null;
  player_c_id: string | null;
  player_d_id: string | null;
  team_a_score: number | null;
  team_b_score: number | null;
  status: string;
}

export interface LadderMovementRow {
  player_id: string;
  group_id: string;
  start_position: number;
  finish_position: number;
  direction: "up" | "stay" | "down";
  capped: "top" | "bottom" | null;
  wins: number;
  losses: number;
  points_for: number;
  points_against: number;
}

export interface LadderWeekSession {
  id: string;
  week_number: number;
  scheduled_date: string | null;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  court_count: number | null;
  capacity: number | null;
  status: string;
}

export interface LadderData {
  loading: boolean;
  error: string | null;
  settings: LadderSettings | null;
  memberIds: string[];
  nameOf: (id: string) => string;
  started: boolean;
  activeBatch: LadderBatch | null;
  groups: LadderGroup[];
  games: LadderGame[];
  substitutions: LeagueMatchSubstitution[];
  currentOrder: string[];
  lastMovements: LadderMovementRow[];
  lastFinalBatch: LadderBatch | null;
  lastFinalGroups: LadderGroup[];
  history: LadderBatch[];
  weekSessions: LadderWeekSession[];
  pendingSubRequests: number;
  /** Increments on every successful load — a stable signal children can
   *  depend on to refetch their own data after a mutation + refresh. */
  version: number;
  refresh: () => void;
}

export function useLadder(
  leagueId: string,
  seasonId: string | "",
  dataVersion = 0,
): LadderData {
  const loadedScope = useRef<string | null>(null);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const [data, setData] = useState<LadderData>({
    loading: true, error: null, settings: null, memberIds: [], nameOf: () => 'Name unavailable',
    started: false, activeBatch: null, groups: [], games: [], substitutions: [],
    currentOrder: [], lastMovements: [], lastFinalBatch: null,
    lastFinalGroups: [], history: [], weekSessions: [], pendingSubRequests: 0,
    version: 0, refresh,
  });

  useEffect(() => {
    if (!seasonId) { setData((d) => ({ ...d, loading: false })); return; }
    let cancelled = false;

    (async () => {
      setData((d) => ({ ...d, loading: loadedScope.current !== `${leagueId}:${seasonId}`, error: null }));

      const [{ data: settingsRow }, { data: mems }, { data: batchRows }, { data: snapRows },
             { data: sessRows }, { count: pendingCount }] =
        await Promise.all([
          supabase.from("ladder_settings" as never).select("*").eq("season_id", seasonId).maybeSingle().throwOnError(),
          supabase.from("league_members" as never).select("user_id")
            .eq("season_id", seasonId).eq("status", "active").neq("role", "manager").throwOnError(),
          supabase.from("ladder_batches" as never).select("*")
            .eq("season_id", seasonId)
            .order("week_number", { ascending: true })
            .order("batch_number", { ascending: true }).throwOnError(),
          supabase.from("ladder_snapshots" as never).select("*")
            .eq("season_id", seasonId)
            .order("week_number", { ascending: false })
            .order("batch_number", { ascending: false }).throwOnError(),
          supabase.from("league_sessions" as never).select("*")
            .eq("season_id", seasonId)
            .not("week_number", "is", null)
            .order("week_number", { ascending: true }).throwOnError(),
          supabase.from("ladder_sub_requests" as never)
            .select("id", { count: "exact", head: true })
            .eq("season_id", seasonId).eq("status", "pending").throwOnError(),
        ]);

      const settings = (settingsRow ?? null) as unknown as LadderSettings | null;
      const memberIds = ((mems ?? []) as Array<{ user_id: string }>).map((m) => m.user_id);
      const batches = (batchRows ?? []) as unknown as LadderBatch[];
      const snapshots = (snapRows ?? []) as unknown as Array<{ player_ids: string[] }>;
      const weekSessions = (sessRows ?? []) as unknown as LadderWeekSession[];

      const currentOrder = snapshots[0]?.player_ids ?? [];
      const activeBatch =
        batches.find((b) => b.status !== "finalized" && b.status !== "invalidated") ?? null;
      const history = batches.filter((b) => b.status === "finalized");

      // Active batch's groups + games.
      let groups: LadderGroup[] = [];
      let games: LadderGame[] = [];
      if (activeBatch) {
        const { data: grpRows } = await supabase.from("ladder_batch_groups" as never)
          .select("*").eq("batch_id", activeBatch.id)
          .order("group_index", { ascending: true }).throwOnError();
        groups = (grpRows ?? []) as unknown as LadderGroup[];
        if (groups.length) {
          const { data: gameRows } = await supabase.from("league_matches" as never)
            .select("*").in("ladder_batch_group_id", groups.map((g) => g.id)).throwOnError();
          games = (gameRows ?? []) as unknown as LadderGame[];
        }
      }

      // Movements + groups from the most recently finalized batch (for
      // the "why each player finished" breakdown).
      let lastMovements: LadderMovementRow[] = [];
      let lastFinalGroups: LadderGroup[] = [];
      const lastFinal = [...history].sort(
        (a, b) => b.week_number - a.week_number || b.batch_number - a.batch_number,
      )[0] ?? null;
      if (lastFinal) {
        const [{ data: mv }, { data: fg }] = await Promise.all([
          supabase.from("ladder_movements" as never).select("*").eq("batch_id", lastFinal.id).throwOnError(),
          supabase.from("ladder_batch_groups" as never).select("*")
            .eq("batch_id", lastFinal.id).order("group_index", { ascending: true }).throwOnError(),
        ]);
        lastMovements = (mv ?? []) as unknown as LadderMovementRow[];
        lastFinalGroups = (fg ?? []) as unknown as LadderGroup[];
      }

      // Resolve identities only after reading the actual game slots: temporary
      // fill-ins deliberately do not occupy the regular player's ladder snapshot.
      const scope = { league_id: leagueId, season_id: seasonId };
      const [substitutions, bench] = await Promise.all([
        leagueRows<LeagueMatchSubstitution>('league_match_substitutions', scope),
        leagueRows<LeagueSubstitute>('league_substitutes', scope),
      ]);
      const profiles = await leagueProfiles([
        ...memberIds, ...snapshots.flatMap(s => s.player_ids ?? []),
        ...games.flatMap(matchPlayerIds), ...groups.flatMap(g => g.player_ids),
        ...lastFinalGroups.flatMap(g => g.player_ids), ...lastMovements.map(m => m.player_id),
        ...bench.map(s => s.user_id), ...substitutions.flatMap(s => [s.in_player_id, s.out_player_id]),
      ]);
      const names = Object.fromEntries(profiles.map(p => [p.id, leaguePlayerName(p)]));
      const nameOf = (id: string) => names[id] ?? 'Name unavailable';

      if (!cancelled) {
        loadedScope.current = `${leagueId}:${seasonId}`;
        setData((prev) => ({
          loading: false, error: null, settings, memberIds, nameOf,
          started: !!activeBatch || history.length > 0, activeBatch, groups, games, substitutions,
          currentOrder, lastMovements, lastFinalBatch: lastFinal,
          lastFinalGroups, history, weekSessions,
          pendingSubRequests: pendingCount ?? 0,
          version: prev.version + 1, refresh,
        }));
      }
    })().catch((e) => {
      // Surface the failure instead of silently rendering an empty ladder
      // (which reads as "nothing generated yet" and invites a bad re-run).
      console.error("useLadder load failed:", e);
      if (!cancelled) {
        toast.error(
          e instanceof Error ? `Couldn't load the ladder: ${e.message}` : "Couldn't load the ladder",
        );
        setData((d) => ({ ...d, loading: false, error: "Could not load the ladder. Please try again." }));
      }
    });

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leagueId, seasonId, dataVersion, tick]);

  if (seasonId && loadedScope.current !== `${leagueId}:${seasonId}` && !data.error) return { ...data, loading: true };
  return data;
}
