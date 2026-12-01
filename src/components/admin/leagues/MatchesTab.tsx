import { useLeagueWorkspace } from '@/hooks/useLeagueWorkspace';
import { parseWholeNumber, validateMatchInputs, validateScorePair } from '@/lib/leagues/operations';
import { useLeagueSeasons } from '@/hooks/useLeagueSeasons';
import { leagueErrorMessage } from '@/lib/leagues/data';
import { useEffect, useId, useRef, useState } from "react";
import { useSearchParams } from 'react-router-dom';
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
import { LeagueMatchSide } from '@/components/leagues/LeaguePlayerName';
import { leaguePlayerName, matchPlayerLabel } from '@/lib/leagues/playerIdentity';
import type { LeagueMatchSubstitution } from '@/lib/leagues/types';
import { sideName } from "@/lib/leagues/matchSides";
import { cn } from "@/lib/utils";
import { withAuthDeadline } from "@/lib/authDeadline";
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
  const { seasons, seasonId, setSeasonId, loading: seasonsLoading, error: seasonsError, retry } = useLeagueSeasons(league.id, dataVersion);
  const { matches, members: seasonMembers, teams, sessions, profilesById, substitutions, loading: rowsLoading, error: rowsError, reload } = useLeagueWorkspace(league.id, seasonId, dataVersion, ['matches', 'members', 'teams', 'sessions']);
  const loading = seasonsLoading || rowsLoading;
  const error = seasonsError ?? rowsError;
  const members = seasonMembers.filter(m => m.status === 'active');

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<LeagueMatch | null>(null);
  const [params] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "needs_review" | "done">(params.get('review') === 'true' ? 'needs_review' : 'all');
  const [query, setQuery] = useState("");
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>({});



  if (error) return <EmptyState title="Couldn't load this season" desc={leagueErrorMessage(error)} action={{ label: 'Try again', onClick: () => { void retry(); void reload(); } }} />;
  if (loading) return <TabSkeleton lines={3} />;
  if (seasons.length === 0) {
    return <EmptyState title="Create a season first" desc="Matches belong to a session, which belongs to a season." />;
  }

  return (
    <div className="space-y-3">
      {onNavigate && league.league_type === "ladder" && (
        <button
          type="button"
          onClick={() => onNavigate("ladder")}
          className="-ml-1 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          ← Back to ladder
        </button>
      )}
      <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-3 text-xs text-blue-700 dark:text-blue-300 flex gap-2">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          {league.league_type === 'ladder' && league.rating_eligible
            ? 'Verified ladder games contribute to PULSE Ratings. Correcting a result can also update ratings.'
            : 'These matches contribute to league standings, not PULSE Ratings.'}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <SeasonSelect seasons={seasons} value={seasonId} onChange={setSeasonId} className="flex-1" />
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button size="sm" disabled={sessions.length === 0} className="h-11 px-4 shrink-0 font-bold">
              <Plus className="w-4 h-4 mr-1.5" />New match
            </Button>
          </DialogTrigger>
          {createOpen && seasonId && sessions.length > 0 && (
            <MatchEditor
              mode="create"
              league={league} seasonId={seasonId}
              sessions={sessions} teams={teams} members={members} profilesById={profilesById}
              initial={null}
              substitutions={substitutions}
              onDone={async () => { setCreateOpen(false); await reload(); onMutated(); }}
            />
          )}
        </Dialog>
      </div>
      {sessions.length === 0 && (
        <p className="text-xs text-muted-foreground">
          Create a session on the Sessions tab before scheduling matches.
        </p>
      )}

      {/* Disputed matches need admin attention. Bright red-tinted banner
          + a jump link that scrolls to the first disputed row. */}
      {matches.filter((m) => m.status === "disputed").length > 0 && (
        <button
          type="button"
          onClick={() => {
            const first = matches.find((m) => m.status === "disputed");
            if (first) setEditing(first);
          }}
          className="w-full flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-left hover:bg-destructive/10 transition-colors"
        >
          <div className="h-9 w-9 rounded-lg bg-destructive/15 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4 text-destructive" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-destructive">
              {matches.filter((m) => m.status === "disputed").length} disputed match{matches.filter((m) => m.status === "disputed").length === 1 ? "" : "es"} need review
            </div>
            <div className="text-xs text-destructive/80 mt-0.5">
              Tap to open the first one and resolve
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-destructive shrink-0" />
        </button>
      )}

      {matches.length === 0 ? (
        <EmptyState
          icon={<Swords className="w-5 h-5" />}
          title="No league matches yet"
          desc={sessions.length > 0 ? "Schedule the first match to seed a session." : undefined}
        />
      ) : (() => {
        // Deterministic ordering: by day (asc), then court (asc, null last),
        // then scheduled_time, then id. Edits never re-shuffle the list.
        const nameOf = (id: string | null): string | null =>
          id ? (profilesById[id] ? resolvePlayerName(profilesById[id]) : null) : null;

        const inFilter = (m: LeagueMatch) => {
          if (statusFilter === "all") return true;
          if (statusFilter === "open") return m.status === "scheduled" || m.status === "in_progress";
          if (statusFilter === "needs_review") return m.status === "disputed" || m.status === "score_submitted";
          if (statusFilter === "done") return m.status === "verified" || m.status === "forfeit" || m.status === "canceled";
          return true;
        };
        const q = query.trim().toLowerCase();
        const inQuery = (m: LeagueMatch) => {
          if (!q) return true;
          const teamA = teams.find((t) => t.id === m.team_a_id)?.name ?? "";
          const teamB = teams.find((t) => t.id === m.team_b_id)?.name ?? "";
          const names = [
            teamA, teamB,
            nameOf(m.player_a_id), nameOf(m.player_b_id),
            nameOf(m.player_c_id), nameOf(m.player_d_id),
            m.court_number ? `court ${m.court_number}` : "",
          ].filter(Boolean).join(" ").toLowerCase();
          return names.includes(q);
        };

        const visible = matches.filter((m) => inFilter(m) && inQuery(m));

        // Group by week (session) first, falling back to scheduled_time day
        // when a match hasn't been tied to a week yet.
        const groups = new Map<string, LeagueMatch[]>();
        visible.forEach((m) => {
          const key = m.session_id
            ? `session:${m.session_id}`
            : m.scheduled_time
              ? `day:${new Date(m.scheduled_time).toISOString().slice(0, 10)}`
              : "unscheduled";
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key)!.push(m);
        });
        // Within each group, court asc (null last) then scheduled_time then id
        // — stable across edits.
        groups.forEach((list) => list.sort((a, b) => {
          const ac = a.court_number ?? Number.POSITIVE_INFINITY;
          const bc = b.court_number ?? Number.POSITIVE_INFINITY;
          if (ac !== bc) return ac - bc;
          const at = a.scheduled_time ? Date.parse(a.scheduled_time) : 0;
          const bt = b.scheduled_time ? Date.parse(b.scheduled_time) : 0;
          if (at !== bt) return at - bt;
          return a.id.localeCompare(b.id);
        }));

        const keySortDate = (key: string): string => {
          if (key.startsWith("day:")) return key.slice(4);
          if (key.startsWith("session:")) {
            const sess = sessions.find((s) => s.id === key.slice(8));
            return sess?.scheduled_date ?? "9999-12-31";
          }
          return "9999-12-32";
        };
        const dayKeys = Array.from(groups.keys()).sort((a, b) => {
          if (a === "unscheduled") return 1;
          if (b === "unscheduled") return -1;
          return keySortDate(a).localeCompare(keySortDate(b));
        });

        const totals = {
          all: matches.length,
          open: matches.filter((m) => m.status === "scheduled" || m.status === "in_progress").length,
          needs_review: matches.filter((m) => m.status === "disputed" || m.status === "score_submitted").length,
          done: matches.filter((m) => m.status === "verified" || m.status === "forfeit" || m.status === "canceled").length,
        };

        const todayKey = new Date().toISOString().slice(0, 10);

        return (
          <div className="space-y-3">
            {/* Filter chips + search */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex items-center gap-1 flex-wrap">
                {([
                  ["all", "All", totals.all],
                  ["open", "Scheduled", totals.open],
                  ["needs_review", "Needs review", totals.needs_review],
                  ["done", "Completed", totals.done],
                ] as const).map(([key, label, count]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={cn(
                      "h-8 px-3 rounded-full text-xs font-semibold border transition-colors inline-flex items-center gap-1.5",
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
              <div className="relative sm:ml-auto sm:w-64">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search team, player, court…"
                  className="h-8 pl-8 text-xs"
                />
              </div>
            </div>

            {visible.length === 0 ? (
              <EmptyState
                icon={<Swords className="w-5 h-5" />}
                title="Nothing matches your filters"
                desc="Try clearing the search or picking a different chip."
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
                        className="w-full flex items-center gap-2 mb-2 group"
                      >
                        <ChevronDown className={cn(
                          "w-4 h-4 text-muted-foreground transition-transform",
                          collapsed && "-rotate-90",
                        )} />
                        <CalendarIcon className="w-3.5 h-3.5 text-muted-foreground" />
                        <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                          {label}
                        </span>
                        {isToday && (
                          <span className="text-xs font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-primary/15 text-primary">
                            Today
                          </span>
                        )}
                        <span className="text-xs text-muted-foreground">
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
                              : null;
                            return (
                              <li key={m.id}>
                                <button
                                  type="button"
                                  onClick={() => setEditing(m)}
                                  className="group w-full text-left hover:bg-muted/40 transition-colors"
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

                                    <div className="col-span-3 sm:col-span-4 xl:col-span-1 flex xl:flex-col items-end justify-end gap-1 min-w-0">
                                      <span className={cn(
                                        "text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded",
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
            key={editing.id}
            mode="edit"
            league={league} seasonId={seasonId as string}
            sessions={sessions} teams={teams} members={members} profilesById={profilesById}
            initial={editing}
            substitutions={substitutions}
            onDone={async () => { setEditing(null); await reload(); onMutated(); }}
            onSaved={async (saved) => { await reload(); onMutated(); setEditing(saved); }}
            onSaveAndNext={async (saved) => {
              await reload();
              onMutated();
              // Find the next match in the current stable order (court asc within its group).
              // Use the freshly-sorted visible list from state — edits don't reshuffle.
              const ordered = [...matches].sort((a, b) => {
                const ak = a.session_id ?? a.scheduled_time?.slice(0, 10) ?? "~";
                const bk = b.session_id ?? b.scheduled_time?.slice(0, 10) ?? "~";
                if (ak !== bk) return ak.localeCompare(bk);
                const ac = a.court_number ?? Number.POSITIVE_INFINITY;
                const bc = b.court_number ?? Number.POSITIVE_INFINITY;
                if (ac !== bc) return ac - bc;
                return a.id.localeCompare(b.id);
              });
              const idx = ordered.findIndex((m) => m.id === saved.id);
              const next = idx >= 0 && idx < ordered.length - 1 ? ordered[idx + 1] : null;
              setEditing(next);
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
  mode, league, seasonId, sessions, teams, members, profilesById, initial, onDone,
  onSaved, onSaveAndNext, substitutions,
}: {
  mode: "create" | "edit";
  league: League;
  seasonId: string;
  sessions: LeagueSession[];
  teams: LeagueTeam[];
  members: LeagueMember[];
  profilesById: Record<string, PlayerRow>;
  initial: LeagueMatch | null;
  substitutions: LeagueMatchSubstitution[];
  onDone: () => Promise<void>;
  /** Edit mode: called after save; parent keeps the dialog open. */
  onSaved?: (saved: LeagueMatch) => Promise<void> | void;
  /** Edit mode: called to advance to the next match after save. */
  onSaveAndNext?: (saved: LeagueMatch) => Promise<void> | void;
}) {
  const isTeamMode =
    league.league_type === "doubles" || league.league_type === "team";
  const [resolveOpen, setResolveOpen] = useState(false);
  const [forfeitOpen, setForfeitOpen] = useState(false);
  const [sessionId, setSessionId] = useState(initial?.session_id ?? sessions[0]?.id ?? "");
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

  const doSave = async (): Promise<LeagueMatch | null> => {
    if (saving) return null;
    if (!sessionId) { toast.error("Session required"); return null; }
    if (isTeamMode && teamAId !== "none" && teamBId !== "none" && teamAId === teamBId) {
      toast.error("Team A and Team B must be different"); return null;
    }
    const session = sessions.find((s) => s.id === sessionId);
    const inputError = validateMatchInputs({ seasonId, session, court: courtNumber,
      players: [playerAId, playerBId, playerCId, playerDId].map(id => id === 'none' ? null : id),
      teamA: teamAId === 'none' ? null : teamAId, teamB: teamBId === 'none' ? null : teamBId,
      scoreA: teamAScore, scoreB: teamBScore, status });
    if (inputError) { toast.error(inputError); return null; }
    if (scheduledTime && !Number.isFinite(new Date(scheduledTime).getTime())) { toast.error('Choose a valid date and time'); return null; }
    const hasScores = !!teamAScore.trim() && !!teamBScore.trim();
    const nextStatus = hasScores && (status === 'scheduled' || status === 'in_progress')
      && (!initial || initial.status === 'scheduled' || initial.status === 'in_progress') ? 'verified' : status;
    setSaving(true);

    const payload = {
      league_id: league.id,
      season_id: seasonId,
      session_id: sessionId,
      court_number: courtNumber ? Number(courtNumber) : null,
      scheduled_time: scheduledTime ? new Date(scheduledTime).toISOString() : null,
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

    const q = mode === "create"
      ? supabase.from("league_matches" as never).insert(payload as never).select().single()
      : supabase.from("league_matches" as never).update(payload as never).eq("id", initial!.id).select().single();

    const { data, error } = await q;
    if (error || !data) {
      toast.error(error?.message ?? "Save failed");
      setSaving(false);
      return null;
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
    setStatus(saved.status);
    toast.success(saved.status === 'verified' ? 'Result confirmed and added to standings' : mode === 'create' ? 'Match scheduled' : 'Match updated');
    setSaving(false);
    return saved;
  };

  // Primary save: in edit mode we keep the dialog open so the admin can
  // rip through scores fast; in create mode we close as usual.
  const submit = async () => {
    const saved = await doSave();
    if (!saved) return;
    if (mode === "edit" && onSaved) {
      await onSaved(saved);
    } else {
      await onDone();
    }
  };

  const submitAndNext = async () => {
    const saved = await doSave();
    if (!saved) return;
    if (onSaveAndNext) await onSaveAndNext(saved);
  };


  // Player pool = members with a profile we already know about.
  const playerPool = members.map((m) => ({
    id: m.user_id,
    label: matchPlayerLabel(initial, m.user_id, leaguePlayerName(profilesById[m.user_id]), substitutions),
  }));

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
        subtitle={league.league_type === 'ladder' && league.rating_eligible ? 'Confirmed results update standings and PULSE Ratings.' : 'Confirmed results update this season’s standings.'}
        primaryLabel={mode === "create" ? "Save match" : "Save changes"}
        primaryLoading={saving}
        onPrimary={submit}
        secondary={mode === "edit" && onSaveAndNext ? (
          <Button
            type="button"
            variant="outline"
            className="h-12"
            disabled={saving}
            onClick={submitAndNext}
          >
            Save & next <ChevronRight className="w-4 h-4 ml-1" />
          </Button>
        ) : undefined}
      >
        <FormSection label="When & where">
          <FormRow label="Session">
            <Select value={sessionId} onValueChange={setSessionId}>
              <SelectTrigger className={FIELD_H}><SelectValue /></SelectTrigger>
              <SelectContent className="league-menu">
                {sessions.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}{s.scheduled_date ? ` · ${s.scheduled_date}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormRow>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormRow label="Court #">
              <Input type="number" min="1" value={courtNumber}
                onChange={(e) => setCourtNumber(e.target.value)} className={FIELD_H} />
            </FormRow>
            <FormRow label="Scheduled at">
              <Input type="datetime-local" value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)} className={FIELD_H} />
            </FormRow>
          </div>
        </FormSection>

        <FormSection label="Matchup">
          {isTeamMode && (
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
                    <SelectTrigger className="h-9"><SelectValue placeholder="Pick team" /></SelectTrigger>
                    <SelectContent className="league-menu">
                      <SelectItem value="none">Empty</SelectItem>
                      {teams.map((t) => (
                        <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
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
                {side.slots.map((slot, i) => (
                  <Select key={i} value={slot.val} onValueChange={slot.set}>
                    <SelectTrigger className="h-9"><SelectValue placeholder="Add player" /></SelectTrigger>
                    <SelectContent className="league-menu">
                      <SelectItem value="none">Empty</SelectItem>
                      {slot.val !== 'none' && !playerPool.some(p => p.id === slot.val) && <SelectItem value={slot.val}>{nameOf(slot.val)} · assigned to this match</SelectItem>}
                      {playerPool.map((p) => (
                        <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ))}
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {isTeamMode
              ? "Pick the two teams. Player slots are optional and track who actually played."
              : "One player per side for singles, two for doubles. Only active league members appear."}
          </p>


          {/* Broadcast-style scoreboard score entry */}
          <div className="rounded-xl border border-border/60 bg-gradient-to-br from-muted/50 to-muted/10 p-3">
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
              <div className="text-center min-w-0">
                <div className="text-xs font-bold uppercase tracking-wide text-muted-foreground truncate mb-1">
                  {sideAName}
                </div>
                <Input type="number" min="0" inputMode="numeric" value={teamAScore}
                  onChange={(e) => setTeamAScore(e.target.value)} placeholder="—"
                  className="h-14 text-center text-3xl font-black tabular-nums" />
              </div>
              <div className="text-2xl font-black text-muted-foreground pb-4">–</div>
              <div className="text-center min-w-0">
                <div className="text-xs font-bold uppercase tracking-wide text-muted-foreground truncate mb-1">
                  {sideBName}
                </div>
                <Input type="number" min="0" inputMode="numeric" value={teamBScore}
                  onChange={(e) => setTeamBScore(e.target.value)} placeholder="—"
                  className="h-14 text-center text-3xl font-black tabular-nums" />
              </div>
            </div>
            <p className="text-xs text-center text-muted-foreground mt-2">
              Leave both blank until played. Entering both scores on a scheduled match confirms the result as organizer.
              To correct a verified lineup, first save its status as Scheduled, then make corrections and verify again.
            </p>
          </div>
        </FormSection>

        <FormSection label="Status">
          <Select value={status} onValueChange={(v) => setStatus(v as LeagueMatchStatus)}>
            <SelectTrigger className={FIELD_H}><SelectValue /></SelectTrigger>
            <SelectContent className="league-menu">
              <SelectItem value="scheduled">Scheduled</SelectItem>
              <SelectItem value="in_progress">In progress</SelectItem>
              <SelectItem value="score_submitted">Score submitted</SelectItem>
              <SelectItem value="verified">Verified</SelectItem>
              <SelectItem value="disputed">Disputed</SelectItem>
              <SelectItem value="canceled">Canceled</SelectItem>
              {initial?.status === 'forfeit' && <SelectItem value="forfeit">Forfeit</SelectItem>}
            </SelectContent>
          </Select>
        </FormSection>

        {/* Admin escape hatches — kept out of the footer so an accidental
            tap can't nuke a match. */}
        {showAdminActions && initial && (
          <FormSection label="Admin actions">
            <div className="flex items-center gap-2">
              {(initial.status === "disputed" || initial.status === "score_submitted") && (
                <Button
                  type="button" variant="outline" size="sm"
                  onClick={() => setResolveOpen(true)}
                  className="flex-1 h-10 border-destructive/40 text-destructive hover:bg-destructive/5"
                >
                  <Gavel className="w-3.5 h-3.5 mr-1.5" />
                  Resolve dispute
                </Button>
              )}
              {isTeamMode && <Button
                type="button" variant="outline" size="sm"
                onClick={() => setForfeitOpen(true)}
                className="flex-1 h-10 text-muted-foreground hover:text-foreground"
              >
                <Flag className="w-3.5 h-3.5 mr-1.5" />
                Mark forfeit
              </Button>}
            </div>
          </FormSection>
        )}
      </FormShell>

      {mode === "edit" && initial && (
        <>
          <ResolveDisputeDialog
            open={resolveOpen}
            onOpenChange={setResolveOpen}
            match={initial}
            sideAName={sideName(teams.find((team) => team.id === initial.team_a_id)?.name, [nameOf(initial.player_a_id ?? "none"), nameOf(initial.player_b_id ?? "none")], "Side A")}
            sideBName={sideName(teams.find((team) => team.id === initial.team_b_id)?.name, [nameOf(initial.player_c_id ?? "none"), nameOf(initial.player_d_id ?? "none")], "Side B")}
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
  open, onOpenChange, match, sideAName, sideBName, onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  match: LeagueMatch;
  sideAName: string;
  sideBName: string;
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
  const fieldId = useId();

  const submit = async () => {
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
      const { error } = await withAuthDeadline((signal) => supabase.rpc("resolve_league_match_dispute", {
        p_match_id: match.id,
        p_team_a_score: a,
        p_team_b_score: b,
        p_note: note.trim() || null,
      }).abortSignal(signal));
      if (error) throw error;
    } catch (error) {
      setErrorMessage(leagueErrorMessage(error));
      return;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
    toast.success("Dispute resolved — match is now verified");
    await onDone();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!savingRef.current) onOpenChange(next); }}>
      <FormShell
        icon={<Gavel className="w-5 h-5" />}
        tone="amber"
        kicker="Dispute"
        title="Resolve dispute"
        subtitle="Set the official score — this verifies the match."
        primaryLabel="Verify score"
        primaryLoading={saving}
        onPrimary={submit}
        secondary={
          <Button variant="ghost" className="h-12"
            onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
        }
      >
        {match.dispute_reason && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs">
            <div className="font-semibold text-destructive mb-1 inline-flex items-center gap-1">
              <ShieldAlert className="w-3 h-3" /> Player reason
            </div>
            <div className="italic text-destructive/90">
              "{match.dispute_reason}"
            </div>
          </div>
        )}
        <FormSection label="Final score">
          <div className="rounded-xl border border-border/60 bg-gradient-to-br from-muted/50 to-muted/10 p-3">
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
              <div className="text-center min-w-0">
                <Label htmlFor={`${fieldId}-a`} className="mb-1 block text-xs font-semibold leading-snug text-muted-foreground [overflow-wrap:anywhere]">
                  {sideAName}<span className="sr-only"> score</span>
                </Label>
                <Input id={`${fieldId}-a`} type="number" min={0} step={1} inputMode="numeric" value={aScore} disabled={saving}
                  onChange={(e) => { setAScore(e.target.value); setErrorMessage(null); }}
                  className="h-14 text-center text-3xl font-black tabular-nums" />
              </div>
              <div className="text-2xl font-black text-muted-foreground pb-4">–</div>
              <div className="text-center min-w-0">
                <Label htmlFor={`${fieldId}-b`} className="mb-1 block text-xs font-semibold leading-snug text-muted-foreground [overflow-wrap:anywhere]">
                  {sideBName}<span className="sr-only"> score</span>
                </Label>
                <Input id={`${fieldId}-b`} type="number" min={0} step={1} inputMode="numeric" value={bScore} disabled={saving}
                  onChange={(e) => { setBScore(e.target.value); setErrorMessage(null); }}
                  className="h-14 text-center text-3xl font-black tabular-nums" />
              </div>
            </div>
          </div>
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
  const [winnerId, setWinnerId] = useState<string>(match.team_a_id ?? "");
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
    const { error } = await supabase.rpc(
      "forfeit_league_match" as never,
      {
        p_match_id: match.id,
        p_winner_team_id: winnerId,
        p_reason: reason.trim() || null,
      } as never,
    );
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Match recorded as forfeit");
    await onDone();
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="league-menu w-[calc(100%-2rem)] rounded-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-amber-600" />
            Mark match as forfeit
          </AlertDialogTitle>
          <AlertDialogDescription>
            The winning team gets a W in standings. Any submitted scores
            are cleared — the forfeit is the source of truth. This can
            be undone by editing the raw row.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-3 py-2">
          <div className="space-y-1.5">
            <Label className="text-xs">Winning team</Label>
            <Select value={winnerId} onValueChange={setWinnerId}>
              <SelectTrigger><SelectValue placeholder="Pick a team" /></SelectTrigger>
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
            <Textarea rows={2} value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., 'no-show', 'season withdrawal', 'medical'" />
          </div>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={submit} disabled={saving}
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

