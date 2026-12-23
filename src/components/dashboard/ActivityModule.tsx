import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { format, isToday, isTomorrow, differenceInHours, parseISO } from "date-fns";
import { 
  AlertCircle, 
  Calendar, 
  ChevronRight, 
  CheckCircle2,
  Clock,
  Bell
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DashboardModuleSkeleton } from "@/components/layout/DashboardModuleSkeleton";
import { MatchVerificationDialog } from "./MatchVerificationDialog";
import { matchHistoryPath } from '@/lib/navigation/matchLink';
import { withAuthDeadline } from '@/lib/authDeadline';
import { Button } from '@/components/ui/button';

interface ActionItem {
  id: string;
  type: "verify_match" | "event_soon" | "booking_soon" | "check_in";
  title: string;
  description: string;
  link: string;
  matchId?: string;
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

interface ActivityMatch {
  id: string;
  match_date: string;
  team1_score: number;
  team2_score: number;
  verified_by: string[] | null;
  created_at?: string;
  updated_at: string;
}

interface ActivityEvent {
  id: string;
  name: string;
  date: string;
  start_time?: string | null;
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
  const [verifyDialogOpen, setVerifyDialogOpen] = useState(false);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setVerifyDialogOpen(false);
    setSelectedMatchId(null);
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
            match_id,
            match:matches!inner (
              id,
              match_date,
              team1_score,
              team2_score,
              status,
              verified_by,
              created_at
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

      for (const result of [pendingResult, upcomingResult, approvedResult, registrationsResult]) {
        if (result.error) throw result.error;
      }

      const pendingMatches = pendingResult.data;
      const recentApprovedMatches = approvedResult.data;
      const rrEventIds = [...new Set([
        ...(upcomingResult.data ?? []).map((registration) => registration.event_id),
        ...(registrationsResult.data ?? []).map((registration) => registration.event_id),
      ])];
      const rrEventsResult = rrEventIds.length > 0
        ? await supabase
            .from("round_robin_events")
            .select("id, name, date, start_time, location")
            .in("id", rrEventIds).abortSignal(signal)
        : { data: [], error: null };
      if (rrEventsResult.error) {
        throw rrEventsResult.error;
      }
      const rrEventsById = new Map(
        (rrEventsResult.data ?? []).map((event) => [event.id, event as ActivityEvent]),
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

      if (pendingMatches) {
        for (const p of pendingMatches) {
          const match = p.match as unknown as ActivityMatch;
          // Check if user hasn't verified yet
          const verifiedBy = match.verified_by || [];
          if (!verifiedBy.includes(userId)) {
            actions.push({
              id: `verify-${match.id}`,
              type: "verify_match",
              title: "Verify Match Result",
              description: `${match.team1_score}-${match.team2_score} on ${format(parseISO(match.match_date), "MMM d")}`,
              link: `/player/matches`,
              matchId: match.id,
              urgency: "high",
              timestamp: match.created_at,
            });
          }
        }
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
          const match = p.match as unknown as ActivityMatch;
          updates.push({
            id: `approved-${match.id}`,
            type: "match_recorded",
            title: "Match Recorded",
            description: `${match.team1_score}-${match.team2_score}${p.rating_change ? ` (${p.rating_change > 0 ? '+' : ''}${p.rating_change.toFixed(2)})` : ''}`,
            timestamp: match.updated_at,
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
      actions.sort((a, b) => (a.urgency === "high" ? -1 : 1));
      timeAlerts.sort((a, b) => new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime());
      updates.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      return { actions, timeAlerts, updates: updates.slice(0, 5) };
    };

    void withAuthDeadline(fetchActivity).then(({ actions, timeAlerts, updates }) => {
      if (cancelled) return;
      setActionItems(actions);
      setAlerts(timeAlerts);
      setSystemUpdates(updates);
    }).catch(() => {
      if (!cancelled) setError(true);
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

  if (error) {
    return (
      <div className="px-3 py-6 text-center" role="status">
        <p className="text-sm font-semibold">Activity couldn't load</p>
        <p className="mt-1 text-xs text-muted-foreground">Check your connection and try again.</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => setAttempt(value => value + 1)}>
          Try again
        </Button>
      </div>
    );
  }

  const hasContent = actionItems.length > 0 || alerts.length > 0 || systemUpdates.length > 0;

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

  const handleActionClick = (item: ActionItem) => {
    if (item.type === "verify_match" && item.matchId) {
      setSelectedMatchId(item.matchId);
      setVerifyDialogOpen(true);
    } else {
      navigate(item.link);
    }
  };

  const handleMatchVerified = (matchId: string) => {
    setActionItems((prev) => prev.filter((item) => item.matchId !== matchId));
  };

  return (
    <div className="play-controls space-y-5">
      {/* Match Verification Dialog */}
      <MatchVerificationDialog
        matchId={selectedMatchId}
        open={verifyDialogOpen}
        onOpenChange={setVerifyDialogOpen}
        onVerified={handleMatchVerified}
      />

      {/* Action Required Section */}
      {actionItems.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <AlertCircle className="w-4 h-4 text-destructive" />
            <h3 className="text-sm font-medium text-destructive">Action Required</h3>
            <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
              {actionItems.length}
            </Badge>
          </div>
          <div className="space-y-2">
            {actionItems.map((item) => (
              <button
                key={item.id}
                onClick={() => handleActionClick(item)}
                className="group flex min-h-14 w-full items-center gap-3 rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-left transition-[transform,background-color,border-color] hover:bg-destructive/10 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive focus-visible:ring-offset-2 focus-visible:ring-offset-card motion-reduce:transform-none"
              >
                <div className="w-9 h-9 rounded-full bg-destructive/20 flex items-center justify-center flex-shrink-0">
                  <AlertCircle className="w-4 h-4 text-destructive" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">{item.title}</p>
                  <p className="text-xs text-muted-foreground truncate">{item.description}</p>
                </div>
                <ChevronRight className="h-4 w-4 flex-shrink-0 text-destructive transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" />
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
                className="group flex min-h-12 w-full items-center gap-3 rounded-xl p-2.5 text-left transition-[transform,background-color] hover:bg-muted/50 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transform-none"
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
                  {format(new Date(update.timestamp), "MMM d")}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
