import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { format, isToday, isTomorrow, differenceInHours, parseISO } from "date-fns";
import { 
  Trophy,
  Calendar, 
  ChevronRight, 
  CheckCircle2,
  Clock,
  Bell
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DashboardModuleSkeleton } from "@/components/layout/DashboardModuleSkeleton";
import { MatchConfirmationDialog } from "@/components/matches/MatchConfirmationDialog";
import { useDialogSelection } from "@/components/ui/use-dialog-selection";
import { countsForRating } from "@/lib/matchHistory";
import { formatRatingChange, resolveParticipantName } from "@/lib/matchDisplay";
import type { ScoreReview } from "@/lib/confirmMatchScore";
import { matchHistoryPath } from '@/lib/navigation/matchLink';
import { withAuthDeadline } from '@/lib/authDeadline';
import { Button } from '@/components/ui/button';

interface ActionItem {
  id: string;
  type: "verify_match" | "event_soon";
  title: string;
  description: string;
  link: string;
  review?: ScoreReview;
  urgency: "high" | "medium" | "low";
  timestamp?: string;
}

interface SystemUpdate {
  id: string;
  type: "match_recorded" | "event_confirmed" | "rating_updated";
  title: string;
  description: string;
  timestamp: string;
  link?: string;
}

interface ActivityModuleProps {
  userId: string | undefined;
}

interface ActivityEvent {
  id: string;
  name: string;
  date: string;
  start_time?: string | null;
  status: string;
  voided: boolean | null;
}

export const ActivityModule = ({ userId }: ActivityModuleProps) => {
  const navigate = useNavigate();
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [alerts, setAlerts] = useState<ActionItem[]>([]);
  const [systemUpdates, setSystemUpdates] = useState<SystemUpdate[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadedFor, setLoadedFor] = useState<string>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const review = useDialogSelection<{ viewerId: string; match: ScoreReview }>();
  const { select } = review;
  useEffect(() => { select(null); }, [userId, select]);

  useEffect(() => {
    let cancelled = false;
    if (!userId) return;

    setLoading(true);
    setError(false);
    const fetchActivity = async (signal: AbortSignal) => {
      const actions: ActionItem[] = [];
      const timeAlerts: ActionItem[] = [];
      const updates: SystemUpdate[] = [];
      const now = new Date();
      const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

      // These four panels are independent. Fetch them together so the module
      // costs one network round trip instead of four sequential waits.
      const [pendingResult, upcomingResult, approvedResult, registrationsResult] = await Promise.all([
        supabase
          .from("match_participants")
          .select(`
            team,
            match:matches!inner (
              id,
              match_date,
              team1_score,
              team2_score,
              status,
              created_at,
              other_location,
              count_for_rating,
              rating_eligible, match_type, source,
              court:courts(name),
              approvals:match_approvals(player_id,approved),
              lineup:match_participants(
                team,player_id,
                profiles:profiles_public!match_participants_player_id_fkey(display_name,full_name),
                guest:guest_players!match_participants_guest_player_id_fkey(display_name)
              )
            )
          `)
          .eq("player_id", userId)
          .eq("match.status", "pending")
          .not("match.voided", "is", true).abortSignal(signal),
        supabase
          .from("round_robin_players")
          .select("event_id")
          .eq("player_id", userId)
          .eq("active", true).abortSignal(signal),
        supabase
          .from("match_participants")
          .select(`
            team,
            match:matches!inner (
              id,
              match_date,
              team1_score,
              team2_score,
              status,
              updated_at
            ),
            rating_change
          `)
          .eq("player_id", userId)
          .eq("match.status", "approved")
          .not("match.voided", "is", true)
          .gte("match.updated_at", sevenDaysAgo.toISOString())
          .order("match(updated_at)", { ascending: false })
          .limit(5).abortSignal(signal),
        supabase
          .from("round_robin_players")
          .select("id, joined_at, event_id")
          .eq("player_id", userId)
          .eq("active", true)
          .gte("joined_at", sevenDaysAgo.toISOString())
          .order("joined_at", { ascending: false })
          .limit(3).abortSignal(signal),
      ]);

      const partial = [pendingResult, upcomingResult, approvedResult, registrationsResult].some(result => result.error);
      const pendingMatches = pendingResult.data;
      const recentApprovedMatches = approvedResult.data;
      const rrEventIds = [...new Set([
        ...(upcomingResult.data ?? []).map((registration) => registration.event_id),
        ...(registrationsResult.data ?? []).map((registration) => registration.event_id),
      ])];
      const rrEventsResult = rrEventIds.length > 0
        ? await supabase
            .from("round_robin_events")
            .select("id, name, date, start_time, status, voided")
            .in("id", rrEventIds).abortSignal(signal)
        : { data: [], error: null };
      const rrEventsById = new Map<string, ActivityEvent>(
        (rrEventsResult.data ?? [])
          .filter(event => !event.voided && event.status !== "voided" && event.status !== "completed")
          .map(event => [event.id, event]),
      );
      const today = format(now, 'yyyy-MM-dd');
      const endDate = format(in48Hours, 'yyyy-MM-dd');
      const upcomingRREvents = (upcomingResult.data ?? [])
        .map((registration) => ({ event: rrEventsById.get(registration.event_id) }))
        .filter(({ event }) => event && event.date >= today && event.date <= endDate);
      const recentEventRegs = (registrationsResult.data ?? [])
        .map((registration) => ({
          ...registration,
          event: rrEventsById.get(registration.event_id),
        }));

      for (const { team, match } of pendingMatches ?? []) {
        // verified_by can include a legacy verification that never cast an approval vote.
        if (!match?.approvals.some(vote => vote.player_id === userId && vote.approved === null)) continue;
        if (team !== 1 && team !== 2) continue;
        const partner = match.lineup.find(slot => slot.team === team && slot.player_id !== userId);
        const opponents = match.lineup.filter(slot => slot.team !== team);
        const mine = team === 1 ? match.team1_score : match.team2_score;
        const theirs = team === 1 ? match.team2_score : match.team1_score;
        actions.push({
          id: `verify-${match.id}`,
          type: "verify_match",
          title: `Your team ${mine}–${theirs}`,
          description: `${format(parseISO(match.match_date), "MMM d")} · vs ${opponents.map(resolveParticipantName).join(" & ")}`,
          link: matchHistoryPath(match.id),
          review: {
            match_id: match.id, match_date: match.match_date, my_team: team,
            team1_score: match.team1_score, team2_score: match.team2_score,
            is_ranked: countsForRating(match),
            partner_name: partner ? resolveParticipantName(partner) : "",
            opponent1_name: resolveParticipantName(opponents[0]),
            opponent2_name: opponents[1] ? resolveParticipantName(opponents[1]) : "",
            court_name: match.other_location || match.court?.name || "Location not recorded",
          },
          urgency: "high",
          timestamp: match.created_at ?? match.match_date,
        });
      }

      if (upcomingRREvents) {
        for (const reg of upcomingRREvents) {
          const event = reg.event as unknown as ActivityEvent;
          // Database dates are local calendar dates, not UTC midnight.
          const eventDate = parseISO(`${event.date}${event.start_time ? `T${event.start_time}` : ''}`);
          if (event.start_time && (eventDate < now || eventDate > in48Hours)) continue;
          const hoursUntil = differenceInHours(eventDate, now);
          const timeLabel = event.start_time ? ` at ${format(eventDate, 'h:mm a')}` : '';
          
          timeAlerts.push({
            id: `event-${event.id}`,
            type: "event_soon",
            title: event.name,
            description: isToday(eventDate) 
              ? `Today${timeLabel}`
              : isTomorrow(eventDate)
              ? `Tomorrow${timeLabel}`
              : `${format(eventDate, "EEE, MMM d")}${timeLabel}`,
            link: `/round-robin/${event.id}`,
            urgency: event.start_time && hoursUntil < 12 ? "high" : "medium",
            timestamp: eventDate.toISOString(),
          });
        }
      }

      // 3. Venue bookings removed — venue surface archived in player beta.


      if (recentApprovedMatches) {
        for (const p of recentApprovedMatches) {
          const match = p.match;
          if (!match) continue;
          const mine = p.team === 2 ? match.team2_score : match.team1_score;
          const theirs = p.team === 2 ? match.team1_score : match.team2_score;
          const rating = formatRatingChange(p.rating_change);
          updates.push({
            id: `approved-${match.id}`,
            type: "match_recorded",
            title: mine === theirs ? "Match tied" : mine > theirs ? "Match won" : "Match lost",
            description: `${mine}–${theirs}${rating ? " · " + rating + " PULSE" : ""}`,
            timestamp: match.updated_at ?? match.match_date,
            link: matchHistoryPath(match.id),
          });
        }
      }

      if (recentEventRegs) {
        for (const reg of recentEventRegs) {
          const event = reg.event as unknown as ActivityEvent;
          if (event) {
            updates.push({
              id: `reg-${reg.id}`,
              type: "event_confirmed",
              title: "Event Registration",
              description: `Registered for ${event.name}`,
              timestamp: reg.joined_at,
              link: `/round-robin/${event.id}`,
            });
          }
        }
      }

      // Sort by timestamp/urgency
      actions.sort((a, b) => (b.timestamp ?? "").localeCompare(a.timestamp ?? ""));
      timeAlerts.sort((a, b) => new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime());
      updates.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      return { actions, timeAlerts, updates: updates.slice(0, 5), incomplete: partial || !!rrEventsResult.error };
    };

    void withAuthDeadline(fetchActivity).then(({ actions, timeAlerts, updates, incomplete }) => {
      if (cancelled) return;
      setError(incomplete);
      setActionItems(actions);
      setAlerts(timeAlerts);
      setSystemUpdates(updates);
    }).catch(() => {
      if (cancelled) return;
      setError(true);
      setActionItems([]);
      setAlerts([]);
      setSystemUpdates([]);
    }).finally(() => {
      if (cancelled) return;
      setLoadedFor(userId);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [userId, attempt]);

  if (!userId) return null;

  if (loading || loadedFor !== userId) {
    return <DashboardModuleSkeleton count={2} />;
  }

  const hasContent = actionItems.length > 0 || alerts.length > 0 || systemUpdates.length > 0;
  const retry = error && (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm" role="status">
      <p className="font-medium">{hasContent ? "Some activity couldn’t load" : "Activity couldn't load"}</p>
      <Button variant="outline" size="sm" className="min-h-11" onClick={() => setAttempt(value => value + 1)}>
        Try again
      </Button>
    </div>
  );
  if (!hasContent && error) return retry;
  if (!hasContent) {
    return (
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-500/10">
          <CheckCircle2 className="h-5 w-5 text-emerald-700 dark:text-emerald-300" aria-hidden />
        </div>
        <div>
          <p className="text-sm font-semibold text-foreground">All caught up</p>
          <p className="mt-0.5 text-xs text-muted-foreground">No requests or matches to confirm</p>
        </div>
      </div>
    );
  }

  const selected = review.displayed;
  return (
    <div className="play-controls space-y-5">
      {selected?.viewerId === userId && (
        <MatchConfirmationDialog
          key={userId + selected.match.match_id}
          match={selected.match}
          pending
          viewerId={userId}
          open={!!review.selected}
          onClose={() => select(null)}
          afterClose={review.afterClose}
          onRefresh={() => setAttempt(value => value + 1)}
          onProblem={() => navigate(matchHistoryPath(selected.match.match_id))}
          problemLabel="View match or report a problem"
        />
      )}
      {retry}
      {actionItems.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <h3 className="text-sm font-semibold">Scores to confirm</h3>
            <Badge className="text-[11px] px-1.5 py-0">
              {actionItems.length}
            </Badge>
          </div>
          <div className="space-y-2">
            {actionItems.map((item) => (
              <button
                key={item.id}
                onClick={() => item.review && select({ viewerId: userId, match: item.review })}
                className="group flex min-h-14 w-full items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-400/10 p-3 text-left transition-[transform,background-color,border-color] hover:bg-amber-400/20 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive focus-visible:ring-offset-2 focus-visible:ring-offset-card motion-reduce:transform-none"
              >
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-amber-300 text-slate-950">
                  <Trophy className="h-5 w-5" aria-hidden />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">{item.title}</p>
                  <p className="text-xs text-muted-foreground truncate">{item.description}</p>
                </div>
                <ChevronRight className="h-4 w-4 flex-shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Time-Sensitive Alerts */}
      {alerts.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Clock className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-medium text-muted-foreground">Coming Up</h3>
          </div>
          <div className="space-y-2">
            {alerts.map((item) => (
              <button
                key={item.id}
                onClick={() => navigate(item.link)}
                className="group flex min-h-14 w-full items-center gap-3 rounded-xl border border-border/40 bg-primary/5 p-3 text-left transition-[transform,background-color,border-color] hover:border-primary/25 hover:bg-primary/10 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card motion-reduce:transform-none"
              >
                <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Calendar className="w-4 h-4 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{item.title}</p>
                  <p className="text-xs text-muted-foreground">{item.description}</p>
                </div>
                <ChevronRight className="h-4 w-4 flex-shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* System Updates Feed */}
      {systemUpdates.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Bell className="w-4 h-4 text-muted-foreground" />
            <h3 className="text-sm font-medium text-muted-foreground">Recent Updates</h3>
          </div>
          <div className="space-y-1">
            {systemUpdates.map((update) => (
              <button
                key={update.id}
                onClick={() => update.link && navigate(update.link)}
                className="group flex min-h-12 w-full items-center gap-3 rounded-xl p-2.5 text-left pulse-press hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transform-none"
              >
                <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                  {update.type === "match_recorded" && <CheckCircle2 className="w-3.5 h-3.5 text-primary" />}
                  {update.type === "event_confirmed" && <Calendar className="w-3.5 h-3.5 text-primary" />}
                  {update.type === "rating_updated" && <Bell className="w-3.5 h-3.5 text-primary" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-foreground">{update.title}</p>
                  <p className="text-xs text-muted-foreground truncate">{update.description}</p>
                </div>
                <span className="text-[10px] text-muted-foreground flex-shrink-0">
                  {format(parseISO(update.timestamp), "MMM d")}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
