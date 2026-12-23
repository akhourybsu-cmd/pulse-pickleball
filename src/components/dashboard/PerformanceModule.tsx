import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { matchHistoryPath } from "@/lib/navigation/matchLink";
import { supabase } from "@/integrations/supabase/client";
import { formatDateEST } from "@/lib/utils";
import { RecentResults } from "@/components/matches/RecentResults";
import { Trophy, ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardModuleSkeleton } from "@/components/layout/DashboardModuleSkeleton";
import { PremiumMatchCard } from "@/components/matches/PremiumMatchCard";
import { resolvePlayerName, resolveParticipantName, didTeamWin } from "@/lib/matchDisplay";

interface Participant {
  id: string;
  name: string;
  avatar_url: string | null;
}

interface MatchQueryRow {
  id: string;
  match_date: string;
  count_for_rating: boolean | null;
  team1_score: number;
  team2_score: number;
  source: string | null;
  verified_by: string[] | null;
  other_location: string | null;
  court: { name: string } | null;
}

interface ParticipationQueryRow {
  team: number;
  rating_change: number | null;
  match: MatchQueryRow | null;
}

interface ParticipantQueryRow {
  match_id: string;
  player_id: string | null;
  guest_player_id: string | null;
  team: number;
  player: {
    id: string;
    display_name: string | null;
    full_name: string | null;
    first_name: string | null;
    last_name: string | null;
    avatar_url: string | null;
  } | null;
  guest: { display_name: string; linked_user_id: string | null } | null;
}

interface Match {
  id: string;
  match_date: string;
  team1_score: number;
  team2_score: number;
  myTeam: 1 | 2;
  isRanked: boolean;
  partner: Participant | null;
  opponent1: Participant | null;
  opponent2: Participant | null;
  courtName: string;
  source: string | null;
  ratingChange: number | null;
  verifiedCount: number;
  totalPlayers: number;
}

interface PerformanceModuleProps {
  userId: string | undefined;
}

export const PerformanceModule = ({ userId }: PerformanceModuleProps) => {
  const history = useQuery({
    queryKey: ["dashboard-recent-results", userId],
    enabled: !!userId,
    retry: 1,
    staleTime: 0,
    queryFn: async ({ signal }) => {
      // Profile identity and match participation do not depend on each other.
      // Fetch both together, then use the match ids for the one dependent join.
      const [profileResult, participationResult] = await Promise.all([
        supabase
          .from("profiles_public")
          .select("display_name, full_name, first_name, last_name, avatar_url")
          .eq("id", userId!)
          .abortSignal(signal)
          .maybeSingle(),
        supabase
          .from("match_participants")
          .select(`
            team,
            rating_change,
            match:matches!inner (
              id,
              match_date,
              team1_score,
              team2_score,
              status,
              count_for_rating,
              source,
              verified_by,
              other_location,
              court:courts (name)
            )
          `)
          .eq("player_id", userId!)
          .eq("match.status", "approved")
          .not("match.voided", "is", true)
          .order("match(match_date)", { ascending: false })
          .order("match(created_at)", { ascending: false })
          .limit(10)
          .abortSignal(signal),
      ]);

      if (participationResult.error) throw participationResult.error;
      const meProfile = profileResult.data;
      const me = {
        name: meProfile ? resolvePlayerName(meProfile) : "You",
        avatarUrl: meProfile?.avatar_url || null,
      };
      const participations = (participationResult.data || []) as unknown as ParticipationQueryRow[];
      if (!participations.length) return { me, matches: [] };

      const validParticipations = participations.filter(
        (row): row is ParticipationQueryRow & { match: MatchQueryRow } => Boolean(row.match),
      );
      const matchIds = validParticipations.map((row) => row.match.id);

      // Include guest_player_id + guest join so the dashboard match
      // cards show guest names instead of resolving them to "Removed
      // player" — same bug the top-level MatchHistory had.
      const { data: allParticipants, error } = await supabase
        .from("match_participants")
        .select(`
          match_id,
          player_id,
          guest_player_id,
          team,
          player:profiles_public!match_participants_player_id_fkey(id, display_name, full_name, first_name, last_name, avatar_url),
          guest:guest_players!match_participants_guest_player_id_fkey(display_name, linked_user_id)
        `)
        .in("match_id", matchIds).abortSignal(signal);
      if (error) throw error;

      const participantRows = (allParticipants || []) as unknown as ParticipantQueryRow[];
      const participantsByMatch = participantRows.reduce<Record<string, ParticipantQueryRow[]>>((acc, p) => {
        if (!acc[p.match_id]) acc[p.match_id] = [];
        acc[p.match_id].push(p);
        return acc;
      }, {});

      const matchData: Match[] = validParticipations
        .map((p) => {
          const m = p.match;
          const parts = participantsByMatch[m.id] || [];
          const myTeam = (p.team as 1 | 2);

          // The joined column here is aliased `player` (not `profiles`)
          // so shape it up before the shared resolver looks at it.
          const toParticipant = (row: ParticipantQueryRow): Participant => ({
            id: row.player_id || row.guest?.linked_user_id || '',
            name: resolveParticipantName({
              player_id: row.player_id,
              guest_player_id: row.guest_player_id,
              profiles: row.player,
              guest: row.guest,
            }),
            avatar_url: row.player?.avatar_url || null,
          });

          const teammate = parts.find((r) => r.team === myTeam && r.player_id !== userId);
          const opps = parts.filter((r) => r.team !== myTeam);

          const courtName = m.other_location || m.court?.name || "Unknown Location";

          const verifiedBy: string[] = m.verified_by || [];
          const totalPlayers = parts.length || 4;

          return {
            id: m.id,
            match_date: m.match_date,
            team1_score: m.team1_score,
            team2_score: m.team2_score,
            myTeam,
            isRanked: m.count_for_rating !== false,
            partner: teammate ? toParticipant(teammate) : null,
            opponent1: opps[0] ? toParticipant(opps[0]) : null,
            opponent2: opps[1] ? toParticipant(opps[1]) : null,
            courtName,
            source: m.source ?? null,
            ratingChange: p.rating_change ?? null,
            verifiedCount: verifiedBy.length,
            totalPlayers,
          };
        });

      return { me, matches: matchData };
    },
  });

  if (history.isPending) return <DashboardModuleSkeleton count={1} rowHeight="h-28" showHeader={false} />;
  if (!history.data) return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-4">
      <p role="status" className="text-sm">Recent scores couldn’t load.</p>
      <Button variant="outline" onClick={() => void history.refetch()} className="min-h-11">Retry</Button>
    </div>
  );
  const { me, matches } = history.data;
  const recent = matches.slice(0, 5);
  const changes = recent.flatMap((m) => m.isRanked && m.ratingChange != null ? [m.ratingChange] : []);
  const average = changes.length ? changes.reduce((sum, n) => sum + n, 0) / changes.length : null;
  const groupedMatches = matches.reduce<Record<string, Match[]>>((groups, match) => {
    const month = formatDateEST(match.match_date, "MMMM yyyy");
    (groups[month] ??= []).push(match);
    return groups;
  }, {});

  return matches.length === 0 ? (
    <div className="text-center py-9 px-4 bg-muted/30 rounded-xl border border-border">
      <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mb-3">
        <Trophy className="w-6 h-6 text-primary" />
      </div>
      <p className="text-sm font-medium text-foreground mb-1">No matches yet</p>
      <p className="text-xs text-muted-foreground mb-4">
        Log your first match to start building your PULSE rating.
      </p>
      <Button asChild size="sm" className="play-action h-11 gap-1.5">
        <Link to="/player/matches/new">
          Record a match
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </Button>
    </div>
  ) : (
    <div className="space-y-3">
      <div className="rounded-2xl bg-[linear-gradient(125deg,#192c33,#14202b_55%,#181c25)] p-4 text-white">
        <RecentResults results={recent.map((match) => ({
          id: match.id,
          date: match.match_date,
          mine: match.myTeam === 1 ? match.team1_score : match.team2_score,
          theirs: match.myTeam === 1 ? match.team2_score : match.team1_score,
        }))} />
        {recent.length === 5 && (
          <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-white/80">
            <span>Last 5 · {Math.round(recent.filter(m => didTeamWin(m.myTeam, m.team1_score, m.team2_score)).length * 100 / 5)}% wins</span>
            {average !== null && <span>Avg. PULSE change {average > 0 ? "+" : ""}{average.toFixed(2)}</span>}
          </div>
        )}
      </div>
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl border bg-card px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          Match details ({matches.length})
          <ChevronDown className="h-4 w-4 group-open:rotate-180 motion-safe:transition-transform" aria-hidden />
        </summary>
        <div className="mt-4 space-y-4">
          {Object.entries(groupedMatches).map(([month, monthMatches]) => (
            <div key={month}>
              <h4 className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wider">
                {month}
              </h4>
              <div className="space-y-2">
                {monthMatches.map((match) => (
                  <PremiumMatchCard
                    key={match.id}
                    perspective="self"
                    matchId={match.id}
                    detailPath={matchHistoryPath(match.id)}
                    matchDate={match.match_date}
                    team1Score={match.team1_score}
                    team2Score={match.team2_score}
                    myTeam={match.myTeam}
                    won={didTeamWin(match.myTeam, match.team1_score, match.team2_score)}
                    playerId={userId}
                    playerName={me.name}
                    playerAvatarUrl={me.avatarUrl}
                    partnerName={match.partner?.name || ""}
                    partnerId={match.partner?.id || ""}
                    partnerAvatarUrl={match.partner?.avatar_url || null}
                    opponent1Name={match.opponent1?.name || ""}
                    opponent1Id={match.opponent1?.id || ""}
                    opponent1AvatarUrl={match.opponent1?.avatar_url || null}
                    opponent2Name={match.opponent2?.name || ""}
                    opponent2Id={match.opponent2?.id || ""}
                    opponent2AvatarUrl={match.opponent2?.avatar_url || null}
                    ratingChange={match.ratingChange}
                    isRanked={match.isRanked}
                    courtName={match.courtName}
                    source={match.source}
                    verifiedCount={match.verifiedCount}
                    totalPlayers={match.totalPlayers}
                    isCurrentUserVerified={false}
                    showVerifyActions={false}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
};
