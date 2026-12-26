import { format } from "date-fns";
import { LeagueSessionPicker, LeagueProgress } from "@/components/leagues/LeagueSessionPicker";
import { leagueSessionTime } from "@/components/leagues/PlayerLeagueStage";
import { useLeagueSessionFilter } from "@/hooks/useLeagueSessionFilter";
import { sessionOrder, openSession, sessionProgress, matchScheduleConflict } from "@/lib/leagues/weeklyPlay";
import { useLeagueWorkspace } from '@/hooks/useLeagueWorkspace';
import { matchesFilter, matchQueue, type MatchFilter } from "@/lib/leagues/matchQueue";
import { parseWholeNumber, validateMatchInputs, validateScorePair } from '@/lib/leagues/operations';
import { useLeagueSeasons } from '@/hooks/useLeagueSeasons';
import { leagueErrorMessage } from '@/lib/leagues/data';
import { useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from 'react-router-dom';
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Plus, Info, CalendarClock, ChevronRight, Swords, ShieldAlert,
  Gavel, Flag, Check, ChevronDown, Calendar as CalendarIcon, Search,
} from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import type {
  League, LeagueSeason, LeagueSession, LeagueTeam, LeagueMatch,
  LeagueMatchStatus, LeagueMember,
} from "@/lib/leagues/types";
import { logLeagueAction } from "@/lib/leagues/audit";
import { resolvePlayerName } from "@/lib/matchDisplay";
import { LeagueScoreFields } from "@/components/leagues/LeagueScoreFields";
import { LeagueMatchSide } from '@/components/leagues/LeaguePlayerName';
import { leaguePlayerName, matchPlayerLabel } from '@/lib/leagues/playerIdentity';
import type { LeagueMatchSubstitution } from '@/lib/leagues/types';
import { sideName } from "@/lib/leagues/matchSides";
import { cn } from "@/lib/utils";
import { reviewConflict, reviewMatch } from "@/lib/leagues/reviewMatch";
import {
  EmptyState, TabSkeleton, LeagueTabProps,
  FormShell, FormSection, FormRow, FIELD_H, SeasonSelect,
} from "./_shared";

interface PlayerRow {
  id: string;
  display_name: string | null;
  full_name: string | null;
  first_name?: string | null;
  last_name?: string | null;
}

const STATUS_TONE: Record<LeagueMatchStatus, string> = {
  scheduled:       "bg-muted text-muted-foreground",
  in_progress:     "bg-primary/15 text-primary",
  score_submitted: "bg-amber-500/15 text-amber-600",
  verified:        "bg-emerald-500/15 text-emerald-500",
  disputed:        "bg-destructive/15 text-destructive",
  canceled:        "bg-slate-500/15 text-slate-500",
  forfeit:         "bg-slate-500/15 text-slate-500",
};

export function MatchesTab({ league, dataVersion, onMutated, onNavigate }: LeagueTabProps) {
  const { seasons, season, seasonId, setSeasonId, loading: seasonsLoading, error: seasonsError, retry } = useLeagueSeasons(league.id, dataVersion);
  const { matches, members: seasonMembers, teams, sessions, profilesById, substitutions, loading: rowsLoading, error: rowsError, reload } = useLeagueWorkspace(league.id, seasonId, dataVersion, ['matches', 'members', 'teams', 'sessions']);
  const loading = seasonsLoading || rowsLoading;
  const error = seasonsError ?? rowsError;
  const members = seasonMembers.filter(m => m.status === 'active');

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<LeagueMatch | null>(null);
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const review = params.get("review");
  const statusFilter: MatchFilter = review === "score_submitted" || review === "disputed" || review === "open" || review === "done"
    ? review : review === "true" ? "needs_review" : "all";
  const setStatusFilter = (filter: MatchFilter) => {
    const next = new URLSearchParams(params);
    if (filter === "all") next.delete("review");
    else next.set("review", filter === "needs_review" ? "true" : filter);
    setParams(next, { replace: true, state: location.state, preventScrollReset: true });
    setCollapsedDays({});
  };
  const ladder = league.league_type === "ladder";
  const finished = league.status === "archived" || season?.status === "completed" || season?.status === "archived";
  const { selected, select } = useLeagueSessionFilter(sessions);
  const availableSessions = sessionOrder(sessions.filter(openSession));
  const scopedMatches = selected ? matches.filter(m => m.session_id === selected.id) : matches;
  const progress = sessionProgress(scopedMatches);
  const [query, setQuery] = useState("");
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>({});
  useEffect(() => {
    setQuery("");
    setCollapsedDays({});
    setEditing(null);
    setCreateOpen(false);
  }, [seasonId, selected?.id]);

  const nameOf = (id: string | null): string | null =>
    id ? (profilesById[id] ? resolvePlayerName(profilesById[id]) : null) : null;

  const q = query.trim().toLowerCase();
  const inQuery = (m: LeagueMatch) => {
    if (!q) return true;
    const teamA = teams.find((t) => t.id === m.team_a_id)?.name ?? "";
    const teamB = teams.find((t) => t.id === m.team_b_id)?.name ?? "";
    const names = [
      teamA, teamB, sessions.find(s => s.id === m.session_id)?.name,
      nameOf(m.player_a_id), nameOf(m.player_b_id),
      nameOf(m.player_c_id), nameOf(m.player_d_id),
      m.court_number ? `court ${m.court_number}` : "",
    ].filter(Boolean).join(" ").toLowerCase();
    return names.includes(q);
  };

  const visible = scopedMatches.filter(m => matchesFilter(m, statusFilter) && inQuery(m));
  const { groups, dayKeys, ordered } = matchQueue(visible, sessions, collapsedDays);
  const reviewing = statusFilter === "needs_review" || statusFilter === "score_submitted" || statusFilter === "disputed";
  const disputes = visible.filter(m => m.status === "disputed");
  const current = editing && matches.find(m => m.id === editing.id);
  const stale = !!editing && (!current || current.updated_at !== editing.updated_at);



  if (error) return <EmptyState title="Couldn't load this season" desc={leagueErrorMessage(error)} action={{ label: 'Try again', onClick: () => { void retry(); void reload(); } }} />;
  if (loading) return <TabSkeleton lines={3} />;
  if (seasons.length === 0) {
    return <EmptyState title="Create a season first" desc="Choose a season before scheduling games." action={onNavigate && { label: "Set up season", onClick: () => onNavigate("seasons") }} />;
  }

  return (
    <div className="space-y-3">
      {onNavigate && league.league_type === "ladder" && (
        <button
          type="button"
          onClick={() => onNavigate("ladder")}
          className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          ← Back to ladder
        </button>
      )}
      <div className="grid min-w-0 gap-2 sm:grid-cols-2">
        <SeasonSelect seasons={seasons} value={seasonId} onChange={setSeasonId} />
        <LeagueSessionPicker sessions={sessions} selected={selected} onChange={select} />
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {!ladder && onNavigate && <Button variant="outline" className="h-11 flex-1 gap-1.5 px-2 sm:flex-none sm:px-4"
          onClick={() => onNavigate("sessions", selected?.id)}><CalendarIcon aria-hidden />{availableSessions.length || finished ? "Sessions" : "Plan a session"}</Button>}
        {!ladder && !finished && (!selected || openSession(selected)) && availableSessions.length > 0 && <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="h-11 flex-1 gap-1 px-2 font-bold sm:flex-none sm:px-4">
              <Plus className="w-4 h-4 mr-1.5" />New match
            </Button>
          </DialogTrigger>
          {createOpen && seasonId && (
            <MatchEditor
              mode="create"
              league={league} seasonId={seasonId}
              matches={matches} preferredSession={selected}
              sessions={availableSessions} teams={teams.filter(t => t.status === "active")} members={members} profilesById={profilesById}
              initial={null}
              substitutions={substitutions}
              onDone={async (saved) => {
                setCreateOpen(false);
                if (saved?.session_id) select(saved.session_id);
                setQuery("");
                setCollapsedDays({});
                await reload();
                onMutated();
              }}
            />
          )}
        </Dialog>}
      </div>
      {selected?.status === "draft" && <p className="rounded-xl bg-muted/60 px-3 py-2 text-sm">
        Draft · Publish this session in Sessions to share the matches with players.
      </p>}
      {progress.total > 0 && (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1"><LeagueProgress progress={progress} /></div>
          {onNavigate && progress.confirmed > 0 && selected?.status !== "draft" && (
            <Button variant="ghost" className="h-11 gap-1 px-1 text-sm text-primary" onClick={() => onNavigate("standings", selected?.id)}>
              Standings <ChevronRight aria-hidden />
            </Button>
          )}
        </div>
      )}
      {ladder && league.rating_eligible && <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <Info className="size-4 shrink-0" />Verified ladder games and corrections update PULSE Ratings.
      </p>}

      {disputes.length > 0 && (
        <button
          type="button"
          onClick={() => setEditing(disputes[0])}
          className="w-full flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-left hover:bg-destructive/10 transition-colors"
        >
          <div className="h-9 w-9 rounded-lg bg-destructive/15 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4 text-destructive" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-destructive">
              {disputes.length === 1 ? "1 disputed match needs review" : `${disputes.length} disputed matches need review`}
            </div>
            <div className="text-xs text-destructive/80 mt-0.5">
              {disputes.length === 1 ? "Review the score" : "Review the first dispute"}
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-destructive shrink-0" />
        </button>
      )}

      {scopedMatches.length === 0 ? (
        <EmptyState
          icon={<Swords className="w-5 h-5" />}
          title={selected ? "No matches in this session" : "No league matches yet"}
          desc={finished ? "There are no games recorded for this season." : ladder ? "Generate matchups from Ladder & weeks." : availableSessions.length ? "Choose New match to assign players and a court." : "Plan a session, then choose opponents and courts."}
          action={ladder && !finished && onNavigate ? { label: "Open ladder", onClick: () => onNavigate("ladder") } : undefined}
        />
      ) : (() => {
        const totals = {
          all: scopedMatches.length,
          open: progress.scheduled,
          needs_review: progress.review,
          done: scopedMatches.length - progress.review - progress.scheduled,
        };

        const todayKey = format(new Date(), "yyyy-MM-dd");

        return (
          <div className="space-y-3">
            {/* Filter chips + search */}
            <div className="flex min-w-0 flex-col gap-2 xl:flex-row">
              <div className="grid grid-cols-2 gap-1 sm:flex sm:flex-wrap sm:items-center">
                {([
                  ["all", "All", totals.all],
                  ["open", "Scheduled", totals.open],
                  ["needs_review", "Needs review", totals.needs_review],
                  ["done", "Closed", totals.done],
                ] as const).map(([key, label, count]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    aria-pressed={statusFilter === key}
                    className={cn(
                      "min-h-11 justify-center px-2 sm:px-3 rounded-xl sm:rounded-full text-xs font-semibold border transition-colors inline-flex items-center gap-1.5",
                      statusFilter === key
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card border-border/60 text-muted-foreground hover:text-foreground hover:border-border",
                    )}
                  >
                    {label}
                    <span className={cn(
                      "text-xs font-bold tabular-nums px-1.5 rounded",
                      statusFilter === key ? "bg-primary-foreground/20" : "bg-muted",
                    )}>{count}</span>
                  </button>
                ))}
              </div>
              <div className="relative xl:ml-auto xl:w-64">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Search matches"
                  placeholder="Player, team, session or court"
                  className="h-11 pl-8 text-base sm:text-sm"
                />
              </div>
            </div>

            {(statusFilter === "disputed" || statusFilter === "score_submitted") && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-sm">
                <span className="font-semibold">{statusFilter === "disputed" ? "Score disputes" : "Submitted scores"} · {visible.length}</span>
                <Button variant="ghost" size="sm" onClick={() => setStatusFilter("all")}>Show all matches</Button>
              </div>
            )}
            {visible.length === 0 ? (
              <EmptyState
                icon={<Swords className="w-5 h-5" />}
                title={reviewing && !q ? "Review complete" : "Nothing matches your filters"}
                desc={reviewing && !q ? "No more scores in this queue." : "Clear your search or choose a different filter."}
                action={statusFilter === "disputed" || statusFilter === "score_submitted" ? undefined : {
                  label: "Show all matches", onClick: () => { setQuery(""); setStatusFilter("all"); },
                }}
              />
            ) : (
              <div className="space-y-4">
                {dayKeys.map((key) => {
                  const list = groups.get(key)!;
                  const collapsed = collapsedDays[key] ?? false;
                  const session = key.startsWith("session:")
                    ? sessions.find((s) => s.id === key.slice(8)) ?? null
                    : null;
                  const dayIso = key.startsWith("day:")
                    ? key.slice(4)
                    : session?.scheduled_date ?? null;
                  const fmtDay = (iso: string) =>
                    new Date(iso + "T00:00:00").toLocaleDateString(undefined, {
                      weekday: "short", month: "short", day: "numeric",
                      year: new Date(iso).getFullYear() !== new Date().getFullYear() ? "numeric" : undefined,
                    });
                  const label = session
                    ? session.name + (session.scheduled_date ? ` · ${fmtDay(session.scheduled_date)}` : "")
                    : key === "unscheduled"
                      ? "Unscheduled"
                      : fmtDay(key.slice(4));
                  const isToday = dayIso === todayKey;

                  return (
                    <section key={key}>
                      <button
                        type="button"
                        onClick={() => setCollapsedDays((s) => ({ ...s, [key]: !collapsed }))}
                        aria-expanded={!collapsed}
                        className="min-h-11 w-full flex items-center gap-2 mb-2 group"
                      >
                        <ChevronDown className={cn(
                          "w-4 h-4 text-muted-foreground transition-transform",
                          collapsed && "-rotate-90",
                        )} />
                        <CalendarIcon className="w-3.5 h-3.5 text-muted-foreground" />
                        <span className="min-w-0 text-left text-sm font-semibold text-foreground [overflow-wrap:anywhere]">
                          {label}
                        </span>
                        {isToday && (
                          <span className="text-xs font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-primary/15 text-primary">
                            Today
                          </span>
                        )}
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {list.length} match{list.length === 1 ? "" : "es"}
                        </span>
                        <div className="flex-1 h-px bg-border/60 ml-2" />
                      </button>

                      {!collapsed && (
                        <ul className="rounded-xl border border-border/70 bg-card overflow-hidden divide-y divide-border/60">
                          {list.map((m) => {
                            const teamA = teams.find((t) => t.id === m.team_a_id);
                            const teamB = teams.find((t) => t.id === m.team_b_id);
                            const scoreShown = m.team_a_score !== null && m.team_b_score !== null;
                            const aWon = scoreShown && (m.team_a_score ?? 0) > (m.team_b_score ?? 0);
                            const bWon = scoreShown && (m.team_b_score ?? 0) > (m.team_a_score ?? 0);
                            const timeLabel = m.scheduled_time
                              ? new Date(m.scheduled_time).toLocaleTimeString(undefined, {
                                  hour: "numeric", minute: "2-digit",
                                })
                              : session?.start_time ? leagueSessionTime(session.start_time) : null;
                            return (
                              <li key={m.id}>
                                <button
                                  type="button"
                                  onClick={() => setEditing(m)}
                                  className="group pulse-press w-full text-left hover:bg-muted/40 transition-colors"
                                >
                                  <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:grid-cols-[40px_minmax(0,1fr)_auto_minmax(0,1fr)] xl:grid-cols-[56px_minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5">
                                    {/* Court pill — the primary anchor */}
                                    <div className="col-span-3 sm:col-span-1 flex sm:flex-col items-center gap-1">
                                      <div className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">Court</div>
                                      <div className="text-lg font-black tabular-nums leading-none">
                                        {m.court_number ?? "—"}
                                      </div>
                                    </div>

                                    <TeamCell name={<LeagueMatchSide match={m} ids={[m.player_a_id, m.player_b_id]} nameOf={id => leaguePlayerName(profilesById[id])} substitutions={substitutions} teamName={teamA?.name} />} won={aWon} align="right" />
                                    <div className="flex items-center gap-1.5 font-black tabular-nums px-1">
                                      {scoreShown ? (
                                        <>
                                          <span className={cn("text-lg leading-none", aWon ? "text-primary" : "text-muted-foreground")}>{m.team_a_score}</span>
                                          <span className="text-muted-foreground text-xs">–</span>
                                          <span className={cn("text-lg leading-none", bWon ? "text-primary" : "text-muted-foreground")}>{m.team_b_score}</span>
                                        </>
                                      ) : (
                                        <span className="text-xs uppercase tracking-wider text-muted-foreground font-bold">vs</span>
                                      )}
                                    </div>
                                    <TeamCell name={<LeagueMatchSide match={m} ids={[m.player_c_id, m.player_d_id]} nameOf={id => leaguePlayerName(profilesById[id])} substitutions={substitutions} teamName={teamB?.name} />} won={bWon} align="left" />

                                    <div className="col-span-3 sm:col-span-4 xl:col-span-1 flex flex-wrap xl:flex-col items-center xl:items-end justify-between gap-2 min-w-0">
                                      <span className={cn(
                                        "text-[11px] font-semibold capitalize px-2 py-1 rounded-lg",
                                        STATUS_TONE[m.status],
                                      )}>{m.status.replace("_", " ")}</span>
                                      {timeLabel && (
                                        <span className="text-xs text-muted-foreground inline-flex items-center gap-0.5">
                                          <CalendarClock className="w-2.5 h-2.5" />{timeLabel}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}


      {editing && (
        <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
          <MatchEditor
            key={`${editing.id}:${editing.updated_at}`}
            mode="edit"
            league={league} seasonId={seasonId as string}
            matches={matches}
            sessions={sessions} teams={teams} members={members} profilesById={profilesById}
            initial={editing}
            substitutions={substitutions}
            onDone={async () => { setEditing(null); await reload(); onMutated(); }}
            stale={stale}
            onReload={() => { setEditing(null); void reload(); }}
            onSaveAndNext={async (saved) => {
              const index = ordered.findIndex(m => m.id === saved.id);
              const remaining = index < 0 ? [] : ordered.slice(index + 1);
              const fresh = await reload();
              onMutated();
              const byId = new Map(fresh.data?.matches.map(m => [m.id, m]));
              const next = remaining.map(m => byId.get(m.id)).find(row => row &&
                (!selected || row.session_id === selected.id) && matchesFilter(row, statusFilter) && inQuery(row) &&
                (statusFilter !== "all" || !matchesFilter(row, "done")));
              setEditing(!fresh.error && next ? next : null);
            }}
          />
        </Dialog>
      )}
    </div>
  );
}

/**
 * Team name cell for the scoreboard-style match card. Winner text is
 * bolder + primary-colored; loser is muted.
 */
function TeamCell({
  name, won, align,
}: {
  name: React.ReactNode;
  won: boolean;
  align: "left" | "right";
}) {
  return (
    <div className={cn("min-w-0", align === "right" ? "text-right" : "text-left")}>
      <div className={cn(
        "text-sm font-semibold break-words",
        won && "text-primary font-bold",
      )}>
        {name}
      </div>
    </div>
  );
}

/* ---------- match editor (create + edit) ---------- */

function MatchEditor({
  mode, league, seasonId, sessions, teams, members, profilesById, stale, onReload, initial, onDone,
  onSaveAndNext, substitutions, preferredSession, matches,
}: {
  mode: "create" | "edit";
  league: League;
  seasonId: string;
  matches: LeagueMatch[];
  preferredSession?: LeagueSession;
  sessions: LeagueSession[];
  teams: LeagueTeam[];
  members: LeagueMember[];
  profilesById: Record<string, PlayerRow>;
  initial: LeagueMatch | null;
  substitutions: LeagueMatchSubstitution[];
  onDone: (saved?: LeagueMatch) => Promise<void>;
  stale?: boolean;
  onReload?: () => void;
  onSaveAndNext?: (saved: LeagueMatch) => Promise<void> | void;
}) {
  const isTeamMode =
    league.league_type === "doubles" || league.league_type === "team";
  const singles = league.league_type === "singles" && !initial?.player_b_id && !initial?.player_d_id;
  const [resolveOpen, setResolveOpen] = useState(false);
  const [forfeitOpen, setForfeitOpen] = useState(false);
  const [sessionId, setSessionId] = useState(initial ? initial.session_id ?? "" : preferredSession?.id ?? sessions[0]?.id ?? "");
  const [courtNumber, setCourtNumber] = useState(initial?.court_number?.toString() ?? "");
  const [scheduledTime, setScheduledTime] = useState(
    initial?.scheduled_time ? toLocalInput(initial.scheduled_time) : "",
  );
  const [teamAId, setTeamAId] = useState<string | "none">(initial?.team_a_id ?? "none");
  const [teamBId, setTeamBId] = useState<string | "none">(initial?.team_b_id ?? "none");
  const [playerAId, setPlayerAId] = useState<string | "none">(initial?.player_a_id ?? "none");
  const [playerBId, setPlayerBId] = useState<string | "none">(initial?.player_b_id ?? "none");
  const [playerCId, setPlayerCId] = useState<string | "none">(initial?.player_c_id ?? "none");
  const [playerDId, setPlayerDId] = useState<string | "none">(initial?.player_d_id ?? "none");
  const [status, setStatus] = useState<LeagueMatchStatus>(initial?.status ?? "scheduled");
  const [teamAScore, setTeamAScore] = useState(initial?.team_a_score?.toString() ?? "");
  const [teamBScore, setTeamBScore] = useState(initial?.team_b_score?.toString() ?? "");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const savingRef = useRef(false);
  const session = sessions.find(s => s.id === sessionId);
  const sessionDate = session?.scheduled_date;
  const useSessionDate = !!sessionDate && (!scheduledTime || scheduledTime.slice(0, 10) === sessionDate);
  const keepUnscheduled = initial?.session_id === null && !sessionId;
  const hasScores = !!teamAScore.trim() && !!teamBScore.trim();
  const confirmsResult = hasScores && (status === "scheduled" || status === "in_progress")
    && (!initial || initial.status === "scheduled" || initial.status === "in_progress");

  const doSave = async (advance = false) => {
    if (savingRef.current || stale) return;
    if (session && !openSession(session) && (session.id !== initial?.session_id ||
        (["scheduled", "in_progress", "score_submitted", "disputed"].includes(status) && !confirmsResult))) {
      setProblem("Reopen this session before scheduling more play.");
      return;
    }
    const inputError = validateMatchInputs({ seasonId, session, keepUnscheduled, court: courtNumber,
      players: [playerAId, playerBId, playerCId, playerDId].map(id => id === 'none' ? null : id),
      teamA: teamAId === 'none' ? null : teamAId, teamB: teamBId === 'none' ? null : teamBId,
      scoreA: teamAScore, scoreB: teamBScore, status });
    if (inputError) { setProblem(inputError); return; }
    if (scheduledTime && (!Number.isFinite(new Date(scheduledTime).getTime()) ||
        toLocalInput(new Date(scheduledTime).toISOString()) !== scheduledTime.slice(0, 16))) {
      setProblem("Choose a valid date and time.");
      return;
    }
    const nextStatus = confirmsResult ? "verified" : status;
    const payload = {
      league_id: league.id,
      season_id: seasonId,
      session_id: sessionId || null,
      court_number: courtNumber ? Number(courtNumber) : null,
      scheduled_time: initial?.scheduled_time && scheduledTime === toLocalInput(initial.scheduled_time)
        ? initial.scheduled_time : scheduledTime ? new Date(scheduledTime).toISOString() : null,
      team_a_id: isTeamMode && teamAId !== "none" ? teamAId : null,
      team_b_id: isTeamMode && teamBId !== "none" ? teamBId : null,
      player_a_id: playerAId === "none" ? null : playerAId,
      player_b_id: playerBId === "none" ? null : playerBId,
      player_c_id: playerCId === "none" ? null : playerCId,
      player_d_id: playerDId === "none" ? null : playerDId,
      status: nextStatus,
      team_a_score: parseWholeNumber(teamAScore),
      team_b_score: parseWholeNumber(teamBScore),
      // rating_status intentionally not set — stays at 'not_connected' default.
    };

    const conflict = league.league_type === "ladder" ? null : matchScheduleConflict(payload, matches, initial);
    if (conflict) { setProblem(conflict); return; }
    savingRef.current = true;
    setSaving(true);
    setProblem("");
    try {
      const q = mode === "create"
        ? supabase.from("league_matches" as never).insert(payload as never).select().single()
        : supabase.from("league_matches" as never).update(payload as never).eq("id", initial!.id)
          .eq("updated_at", initial!.updated_at).select().maybeSingle();

      const { data, error } = await q;
      if (error || !data) {
        if (error) setProblem(leagueErrorMessage(error));
        else {
          toast.error("This match changed. Reopen it to review the current result.");
          if (mode === "edit") onReload?.();
        }
        return;
      }
      const saved = data as unknown as LeagueMatch;
      await logLeagueAction({
        leagueId: league.id, seasonId,
        action: mode === "create" ? "match.created" : "match.updated",
        entityType: "league_match", entityId: saved.id,
        oldValue: initial ? {
          status: initial.status,
          team_a_id: initial.team_a_id, team_b_id: initial.team_b_id,
          team_a_score: initial.team_a_score, team_b_score: initial.team_b_score,
        } : null,
        newValue: payload,
      });
      toast.success(saved.status === "verified"
        ? session?.status === "draft" ? "Score saved. Publish the session to update standings." : "Result confirmed and added to standings"
        : mode === "create" ? "Match scheduled" : "Match updated");
      if (advance && onSaveAndNext) await onSaveAndNext(saved);
      else await onDone(saved);
    } catch (error) {
      setProblem(leagueErrorMessage(error));
      return;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  // Player pool = members with a profile we already know about.
  const playerPool = members.map((m) => ({
    id: m.user_id,
    label: matchPlayerLabel(initial, m.user_id, leaguePlayerName(profilesById[m.user_id]), substitutions),
  })).sort((a, b) => a.label.localeCompare(b.label));

  // Live side names for the scoreboard: team name when teams are on,
  // otherwise the picked player names, otherwise a "Side A/B" placeholder.
  const nameOf = (id: string | "none"): string | null => {
    if (!id || id === "none") return null;
    return matchPlayerLabel(initial, id, leaguePlayerName(profilesById[id]), substitutions);
  };
  const teamAName = teams.find((t) => t.id === teamAId)?.name ?? null;
  const teamBName = teams.find((t) => t.id === teamBId)?.name ?? null;
  const sideAName = sideName(isTeamMode ? teamAName : null, [nameOf(playerAId), nameOf(playerBId)], "Side A");
  const sideBName = sideName(isTeamMode ? teamBName : null, [nameOf(playerCId), nameOf(playerDId)], "Side B");
  const needsReview = initial?.status === "disputed" || initial?.status === "score_submitted";
  const unchangedReview = needsReview && status === initial.status &&
    sessionId === (initial.session_id ?? "") && courtNumber === String(initial.court_number ?? "") &&
    scheduledTime === (initial.scheduled_time ? toLocalInput(initial.scheduled_time) : "") &&
    teamAId === (initial.team_a_id ?? "none") && teamBId === (initial.team_b_id ?? "none") &&
    playerAId === (initial.player_a_id ?? "none") && playerBId === (initial.player_b_id ?? "none") &&
    playerCId === (initial.player_c_id ?? "none") && playerDId === (initial.player_d_id ?? "none");
  const showTeams = isTeamMode && (!!teams.length || !!initial?.team_a_id || !!initial?.team_b_id);
  const scoreFields = (
    <FormSection label={mode === "create" ? "Result (optional)" : "Match score"}>
      <LeagueScoreFields sideA={sideAName} sideB={sideBName} a={teamAScore} b={teamBScore} disabled={saving || stale}
        setA={score => { setTeamAScore(score); setProblem(""); }}
        setB={score => { setTeamBScore(score); setProblem(""); }} />
      <p className="text-xs leading-relaxed text-muted-foreground">
        {initial?.status === "verified"
          ? "To change a confirmed lineup, save the match as Scheduled first. Then update the players and confirm again."
          : "Leave blank until played. Both scores confirm a scheduled match. Tap the winning score first or enter any score."}
      </p>
    </FormSection>
  );
  const showAdminActions = mode === "edit" && initial && (
    initial.status === "disputed" || initial.status === "score_submitted"
    || initial.status === "scheduled" || initial.status === "in_progress"
  );

  return (
    <>
      <FormShell
        icon={<Swords className="w-5 h-5" />}
        tone="primary"
        size="lg"
        kicker={mode === "create" ? "New matchup" : "Matchup"}
        title={mode === "create" ? "Schedule a match" : "Edit match"}
        subtitle={league.league_type === "ladder" && league.rating_eligible
          ? "Confirmed results update standings and PULSE Ratings."
          : mode === "edit" ? [session?.name, courtNumber && "Court " + courtNumber].filter(Boolean).join(" · ")
          : "Set the court, time and players. You can add the result later."}
        primaryLabel={confirmsResult ? "Confirm result" : mode === "create" ? "Save match" : "Save changes"}
        error={problem}
        primaryLoading={saving}
        onPrimary={() => doSave()}
        primaryDisabled={stale || unchangedReview}
        secondary={mode === "edit" && !needsReview && onSaveAndNext ? (
          <Button
            type="button"
            variant="outline"
            className="h-12"
            disabled={saving || stale}
            onClick={() => void doSave(true)}
          >
            Save & next <ChevronRight className="w-4 h-4 ml-1" />
          </Button>
        ) : undefined}
      >
        {stale && <div role="alert" className="space-y-2 rounded-xl border border-border bg-muted p-3 text-sm">
          <p>This match changed. Review the latest result before making edits.</p>
          <Button type="button" variant="outline" onClick={onReload}>Reload matches</Button>
        </div>}
        {mode === "edit" && (needsReview ? (
          <FormSection label="Submitted score">
            <div className="space-y-2 text-sm font-semibold">
              <div className="flex items-center justify-between gap-2"><span className="[overflow-wrap:anywhere]">{sideAName}</span><span className="text-xl">{teamAScore || "–"}</span></div>
              <div className="flex items-center justify-between gap-2"><span className="[overflow-wrap:anywhere]">{sideBName}</span><span className="text-xl">{teamBScore || "–"}</span></div>
            </div>
            <Button type="button" disabled={saving || stale} onClick={() => setResolveOpen(true)} className="h-11 w-full gap-2">
              <Gavel className="size-4" />{initial.status === "disputed" ? "Resolve dispute" : "Review score"}
            </Button>
          </FormSection>
        ) : scoreFields)}
        <FormSection label="When & where">
          <FormRow label="Session">
            <Select value={sessionId || "none"} onValueChange={id => {
              const nextId = id === "none" ? "" : id;
              const nextDate = sessions.find(s => s.id === nextId)?.scheduled_date;
              if (scheduledTime && nextId !== sessionId) {
                setScheduledTime(nextDate ? nextDate + scheduledTime.slice(10) : "");
              }
              setSessionId(nextId);
              setProblem("");
            }}>
              <SelectTrigger aria-label="Session" className="h-auto min-h-11 min-w-0 text-left [&>span]:line-clamp-2 [&>span]:text-sm [&>span]:[overflow-wrap:anywhere]"><SelectValue /></SelectTrigger>
              <SelectContent className="league-menu max-w-[calc(100vw-3rem)]">
                {initial?.session_id === null && <SelectItem value="none">No session</SelectItem>}
                {sessions.filter(s => openSession(s) || s.id === initial?.session_id).map((s) => (
                  <SelectItem key={s.id} value={s.id} className="min-h-11 [overflow-wrap:anywhere]">
                    {s.name}{s.scheduled_date ? ` · ${s.scheduled_date}` : ""}{s.status === "draft" ? " · Draft" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormRow>
          <div className={cn("grid gap-3", useSessionDate ? "grid-cols-[minmax(4rem,1fr)_minmax(0,1.7fr)]" : "sm:grid-cols-2")}>
            <FormRow label="Court #">
              <Input aria-label="Court number" inputMode="numeric" type="number" min="1" max={session?.court_count ?? undefined} value={courtNumber}
                onChange={(e) => setCourtNumber(e.target.value)} className={FIELD_H} />
            </FormRow>
            <FormRow label={useSessionDate ? "Start time" : "Scheduled at"}>
              <Input type={useSessionDate ? "time" : "datetime-local"} value={useSessionDate ? scheduledTime.slice(11) : scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value && useSessionDate ? sessionDate + "T" + e.target.value : e.target.value)}
                className={FIELD_H} />
            </FormRow>
          </div>
          {session && <p className="text-xs leading-relaxed text-muted-foreground">
            {session.court_count ? `${session.court_count} courts. ` : ""}
            {!scheduledTime && (session.start_time ? `Uses the ${leagueSessionTime(session.start_time)} session start unless you set a game time.` : "Set a start time or leave it open.")}
            {session.status === "draft" && " Players can see this match once you publish the session."}
          </p>}
        </FormSection>

        <FormSection label="Matchup">
          {showTeams && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {([
                { label: "Team A", val: teamAId, set: setTeamAId },
                { label: "Team B", val: teamBId, set: setTeamBId },
              ] as const).map((side) => (
                <div key={side.label} className="rounded-lg border border-border/60 bg-card p-2.5 space-y-2">
                  <div className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                    {side.label}
                  </div>
                  <Select value={side.val} onValueChange={side.set}>
                    <SelectTrigger aria-label={side.label} className="h-auto min-h-11 text-left [&>span]:line-clamp-2 [&>span]:[overflow-wrap:anywhere]"><SelectValue placeholder="Pick team" /></SelectTrigger>
                    <SelectContent className="league-menu">
                      <SelectItem value="none">No team</SelectItem>
                      {teams.map((t) => (
                        <SelectItem key={t.id} value={t.id} disabled={t.id === (side.label === "Team A" ? teamBId : teamAId)} className="min-h-11 [overflow-wrap:anywhere]">{t.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
          )}
          {/* Player line-ups — always available for per-match roster tracking */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {([
              { label: "Side A", slots: [
                { val: playerAId, set: setPlayerAId },
                { val: playerBId, set: setPlayerBId },
              ] },
              { label: "Side B", slots: [
                { val: playerCId, set: setPlayerCId },
                { val: playerDId, set: setPlayerDId },
              ] },
            ] as const).map((side) => (
              <div key={side.label} className="rounded-lg border border-border/60 bg-card p-2.5 space-y-2">
                <div className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                  {side.label}
                </div>
                {side.slots.slice(0, singles ? 1 : 2).map((slot, i) => (
                  <Select key={i} value={slot.val} onValueChange={slot.set}>
                    <SelectTrigger aria-label={`${side.label} player ${i + 1}`} className="h-11"><SelectValue placeholder="Add player" /></SelectTrigger>
                    <SelectContent className="league-menu">
                      <SelectItem value="none">Add player</SelectItem>
                      {slot.val !== 'none' && !playerPool.some(p => p.id === slot.val) && <SelectItem value={slot.val}>{nameOf(slot.val)} · assigned to this match</SelectItem>}
                      {playerPool.map((p) => (
                        <SelectItem key={p.id} value={p.id} className="min-h-11 [overflow-wrap:anywhere]" disabled={p.id !== slot.val && [playerAId, playerBId, playerCId, playerDId].includes(p.id)}>{p.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ))}
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {showTeams
              ? "Pick two teams for team standings. Leave both teams empty and assign players for individual standings."
              : singles ? "Choose one player on each side." : "Choose a different player for each spot."}
          </p>
        </FormSection>
        {mode === "create" && scoreFields}

        <FormSection label="Status">
          <Select value={status} onValueChange={(v) => setStatus(v as LeagueMatchStatus)}>
            <SelectTrigger aria-label="Match status" className={FIELD_H}><SelectValue /></SelectTrigger>
            <SelectContent className="league-menu">
              <SelectItem value="scheduled">Scheduled</SelectItem>
              <SelectItem value="in_progress">In progress</SelectItem>
              <SelectItem value="score_submitted">Score submitted</SelectItem>
              {!needsReview && <SelectItem value="verified">Verified</SelectItem>}
              <SelectItem value="disputed">Disputed</SelectItem>
              <SelectItem value="canceled">Canceled</SelectItem>
              {initial?.status === 'forfeit' && <SelectItem value="forfeit">Forfeit</SelectItem>}
            </SelectContent>
          </Select>
        </FormSection>

        {/* Admin escape hatches — kept out of the footer so an accidental
            tap can't nuke a match. */}
        {showAdminActions && !stale && isTeamMode && initial.team_a_id && initial.team_b_id && (
          <FormSection label="Admin actions">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button" variant="outline" size="sm"
                disabled={saving} onClick={() => setForfeitOpen(true)}
                className="flex-1 h-11 text-muted-foreground hover:text-foreground"
              >
                <Flag className="w-3.5 h-3.5 mr-1.5" />
                Mark forfeit
              </Button>
            </div>
          </FormSection>
        )}
      </FormShell>

      {mode === "edit" && initial && !stale && (
        <>
          <ResolveDisputeDialog
            open={resolveOpen}
            onOpenChange={setResolveOpen}
            match={initial}
            sideAName={sideName(teams.find((team) => team.id === initial.team_a_id)?.name, [nameOf(initial.player_a_id ?? "none"), nameOf(initial.player_b_id ?? "none")], "Side A")}
            sideBName={sideName(teams.find((team) => team.id === initial.team_b_id)?.name, [nameOf(initial.player_c_id ?? "none"), nameOf(initial.player_d_id ?? "none")], "Side B")}
            onNext={onSaveAndNext && (() => onSaveAndNext(initial))}
            onDone={async () => { setResolveOpen(false); await onDone(); }}
          />
          <ForfeitMatchDialog
            open={forfeitOpen}
            onOpenChange={setForfeitOpen}
            match={initial}
            teams={teams}
            onDone={async () => { setForfeitOpen(false); await onDone(); }}
          />
        </>
      )}
    </>
  );
}

/* ---------- admin action dialogs ---------- */

/**
 * Admin-only. Overrides the disputed match with a canonical score and
 * flips status directly to 'verified' via the resolve_league_match_dispute
 * RPC. Shows the player-submitted dispute reason as read-only context.
 */
function ResolveDisputeDialog({
  open, onOpenChange, match, sideAName, sideBName, onDone, onNext,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  match: LeagueMatch;
  sideAName: string;
  sideBName: string;
  onNext?: () => void | Promise<void>;
  onDone: () => void | Promise<void>;
}) {
  const [aScore, setAScore] = useState(
    match.team_a_score !== null ? String(match.team_a_score) : "",
  );
  const [bScore, setBScore] = useState(
    match.team_b_score !== null ? String(match.team_b_score) : "",
  );
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const savingRef = useRef(false);

  const submit = async (advance = false) => {
    if (savingRef.current) return;
    const validation = validateScorePair(aScore, bScore, true);
    if (validation) { setErrorMessage(validation); return; }
    const a = parseWholeNumber(aScore);
    const b = parseWholeNumber(bScore);
    if (a === null || b === null) return;
    savingRef.current = true;
    setSaving(true);
    setErrorMessage(null);
    try {
      await reviewMatch(match, { action: "resolve", a, b, reason: note });
    } catch (error) {
      if (reviewConflict(error)) {
        toast.error(leagueErrorMessage(error));
        await onDone();
      } else setErrorMessage(leagueErrorMessage(error));
      return;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
    toast.success("Official score verified");
    if (advance && onNext) await onNext();
    else await onDone();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!savingRef.current) onOpenChange(next); }}>
      <FormShell
        icon={<Gavel className="w-5 h-5" />}
        tone="amber"
        kicker="Official result"
        title={match.status === "disputed" ? "Resolve dispute" : "Review score"}
        subtitle="Set the official score — this verifies the match."
        primaryLabel="Verify score"
        primaryLoading={saving}
        onPrimary={() => submit()}
        secondary={onNext ? (
          <Button variant="outline" className="h-12" onClick={() => void submit(true)} disabled={saving}>
            Verify & next <ChevronRight className="size-4" />
          </Button>
        ) : undefined}
      >
        {match.dispute_reason && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs">
            <div className="font-semibold text-destructive mb-1 inline-flex items-center gap-1">
              <ShieldAlert className="w-3 h-3" /> Player reason
            </div>
            <div className="italic text-destructive/90 [overflow-wrap:anywhere]">
              "{match.dispute_reason}"
            </div>
          </div>
        )}
        <FormSection label="Final score">
          <LeagueScoreFields sideA={sideAName} sideB={sideBName} a={aScore} b={bScore} disabled={saving}
            setA={score => { setAScore(score); setErrorMessage(null); }}
            setB={score => { setBScore(score); setErrorMessage(null); }} />
        </FormSection>
        <FormRow label="Resolution note (optional)" hint="Kept in the audit log.">
          <Textarea rows={2} value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g., 'confirmed via kiosk photo'" />
        </FormRow>
        {errorMessage && <p role="alert" className="rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-sm">{errorMessage}</p>}
      </FormShell>
    </Dialog>
  );
}

/**
 * Admin-only from this surface — captains use the player-side action
 * we'll wire in LeagueMatchActions. Records which team gets the win
 * via forfeit_winner_team_id.
 */
function ForfeitMatchDialog({
  open, onOpenChange, match, teams, onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  match: LeagueMatch;
  teams: LeagueTeam[];
  onDone: () => void | Promise<void>;
}) {
  const [winnerId, setWinnerId] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const teamAName = teams.find((t) => t.id === match.team_a_id)?.name ?? "Team A";
  const teamBName = teams.find((t) => t.id === match.team_b_id)?.name ?? "Team B";

  const submit = async () => {
    if (!match.team_a_id || !match.team_b_id) {
      toast.error("Both teams must be set before recording a forfeit"); return;
    }
    if (!winnerId) { toast.error("Pick the winning team"); return; }
    setSaving(true);
    try {
      await reviewMatch(match, { action: "forfeit", winner: winnerId, reason });
    } catch (error) {
      toast.error(leagueErrorMessage(error));
      if (reviewConflict(error)) await onDone();
      return;
    } finally {
      setSaving(false);
    }
    toast.success("Match recorded as forfeit");
    await onDone();
  };

  return (
    <AlertDialog open={open} onOpenChange={next => { if (!saving) onOpenChange(next); }}>
      <AlertDialogContent className="league-menu w-[calc(100%-2rem)] rounded-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-amber-600" />
            Mark match as forfeit
          </AlertDialogTitle>
          <AlertDialogDescription>
            The winning team gets a win and the other team gets a loss. This clears any submitted scores. No points are added.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-3 py-2">
          <div className="space-y-1.5">
            <Label className="text-xs">Winning team</Label>
            <Select value={winnerId} onValueChange={setWinnerId}>
              <SelectTrigger aria-label="Winning team" className="h-11"><SelectValue placeholder="Pick a team" /></SelectTrigger>
              <SelectContent className="league-menu">
                {match.team_a_id && (
                  <SelectItem value={match.team_a_id}>{teamAName}</SelectItem>
                )}
                {match.team_b_id && (
                  <SelectItem value={match.team_b_id}>{teamBName}</SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Reason (optional)</Label>
            <Textarea aria-label="Forfeit reason" rows={2} value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., 'no-show', 'season withdrawal', 'medical'" />
          </div>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={event => { event.preventDefault(); void submit(); }} disabled={saving || !winnerId}
            className="bg-amber-600 hover:bg-amber-700"
          >
            {saving ? "Saving…" : "Record forfeit"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/* ---------- primitives ---------- */

function toLocalInput(iso: string): string {
  // datetime-local wants "YYYY-MM-DDTHH:mm" in the *local* zone. Do the
  // conversion here so re-opening an edit dialog shows the same wall-
  // clock time the admin picked.
  const d = new Date(iso);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

