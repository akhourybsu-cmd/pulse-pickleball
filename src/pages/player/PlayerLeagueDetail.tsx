import { useNavigate, useParams, useLocation } from "react-router-dom";

import { ActionButton } from "@/components/leagues/ActionButton";
import {
  ArrowLeft,
  Trophy,
  CalendarDays,
  Users,
  CalendarClock,
  Swords,
  Settings,
  Gauge,
  ChevronDown,
  ChevronRight,
  ListChecks,
  Info,
  MapPin,
  Activity,
  Megaphone,
} from "lucide-react";
import { useMemo, useEffect, useState } from "react";
import { isSkillAssessmentEnabled } from "@/lib/skill/featureFlag";
import { supabase } from "@/integrations/supabase/client";
import type { LeagueMatch, LeagueMatchStatus, LeagueMatchSubstitution, LeagueSession } from "@/lib/leagues/types";
import { useLeagueDetailForPlayer } from "@/hooks/useLeagueDetailForPlayer";
import { useIsMobile } from "@/hooks/use-mobile";
import { sideName } from "@/lib/leagues/matchSides";
import { LeagueProgress, LeagueSessionPicker } from "@/components/leagues/LeagueSessionPicker";
import { useLeagueSessionFilter } from "@/hooks/useLeagueSessionFilter";
import { scoringOpensAt, sessionProgress } from "@/lib/leagues/weeklyPlay";
import { useLeagueStandings } from "@/hooks/useLeagueStandings";
import { StandingsSwitcher } from "@/components/leagues/StandingsSwitcher";
import { LeaguePlayerName } from "@/components/leagues/LeaguePlayerName";
import { leagueIdentity } from "@/lib/leagues/branding";
import { LeagueDetailBanner } from "@/components/leagues/LeagueIdentity";
import { LeagueScorecard } from "@/components/leagues/LeagueScorecard";
import {
  leaguePlayerName,
  substitutePlayerIds,
  matchPlayerLabel,
} from "@/lib/leagues/playerIdentity";
import { supportsTeams } from "@/lib/leagues/standings";
import { StandingsTable } from "@/components/leagues/StandingsTable";
import { LadderSubRequestCard } from "@/components/leagues/LadderSubRequestCard";
import { LadderMyWeekCard } from "@/components/leagues/LadderMyWeekCard";
import { LadderHowItWorks } from "@/components/leagues/LadderHowItWorks";
import { LeagueMatchActions } from "@/components/leagues/LeagueMatchActions";
import { LadderTiebreakPrompt } from "@/components/leagues/LadderTiebreakPrompt";
import {
  LeagueScope,
  LgSectionHeader,
  LeaguePageSkeleton,
} from "@/components/leagues/_leagueScope";
import { cn } from "@/lib/utils";
import { SeasonSelect } from "@/components/admin/leagues/_shared";
import { leagueErrorMessage } from "@/lib/leagues/data";
import { LeagueDateTile } from "@/components/leagues/PlayerLeagueStage";
import { leagueSessionTime } from "@/lib/leagues/sessionTime";
import { PlayerTabList } from "@/components/layout/PlayerSegmentedControl";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { playerLeagueTabFromHash, visiblePlayerLeagueTabs } from "@/lib/leagues/playerNavigation";
import { LeagueHostLink } from '@/components/leagues/LeagueHostLink';
import { useReturnNavigation } from '@/hooks/useReturnNavigation';
import { LeagueFeed } from "@/components/leagues/LeagueFeed";
import { matchTiming, playerAgenda } from "@/lib/leagues/playerAgenda";
import { selectLeagueSeason } from "@/lib/leagues/operations";
import { upcomingLeagueWhen } from "@/lib/leagues/upcoming";
import { readReturnContext, returnContextState } from "@/lib/navigation/returnContext";
import "./PlayerLeagueDetail.css";

const MATCH_STATUS_TONE: Record<LeagueMatchStatus, string> = {
  scheduled: "bg-[color:var(--lg-surface-2)] text-[color:var(--lg-text-dim)]",
  in_progress:
    "bg-[color:var(--lg-emerald)]/25 text-[color:var(--lg-emerald-bright)]",
  score_submitted:
    "bg-[color:var(--lg-gold)]/15 text-[color:var(--lg-accent-gold)]",
  verified:
    "bg-[color:var(--lg-emerald)]/25 text-[color:var(--lg-emerald-bright)]",
  disputed: "bg-destructive/20 text-destructive",
  canceled: "bg-muted text-muted-foreground",
  forfeit: "bg-muted text-muted-foreground",
};

// Plain-language labels so players don't see raw enum strings like
// "score_submitted". The badge tone above already colors the state.
const MATCH_STATUS_LABEL: Record<LeagueMatchStatus, string> = {
  scheduled: "Scheduled",
  in_progress: "In progress",
  score_submitted: "Awaiting confirmation",
  verified: "Final",
  disputed: "Disputed",
  canceled: "Canceled",
  forfeit: "Forfeit",
};

export default function PlayerLeagueDetail() {
  const { leagueId } = useParams<{ leagueId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const leagueReturn = useReturnNavigation('/player/leagues', 'My leagues');
  const requestedTab = playerLeagueTabFromHash(location.hash);
  const detail = useLeagueDetailForPlayer(leagueId);
  const {
    league,
    membership,
    season,
    matches,
    allMatches,
    allTeams,
    teamsById,
    playersById,
    teammates,
    matchSubs,
    myTeams,
    loading,
    currentUserId,
    refresh,
    error,
    canManage,
    seasons,
    setSeasonId,
    sessions,
    isActiveParticipant,
  } = detail;

  const isTeamMode = supportsTeams(league?.league_type) && (league?.league_type === "team" || allTeams.length > 0);
  const [expandedSession, setExpandedSession] = useState<string | null>(null);
  const [focusSession, setFocusSession] = useState<string | null>(null);
  useEffect(() => {
    if (requestedTab !== "schedule" || !focusSession) return;
    const card = document.getElementById(`session-${focusSession}`);
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "start" });
    setFocusSession(null);
  }, [requestedTab, focusSession]);

  const isMobileLayout = useIsMobile(1024);

  // Resolve the organizer's display name for League info.
  const [managerName, setManagerName] = useState<string | null>(null);
  useEffect(() => {
    let canceled = false;
    setManagerName(null);
    if (!league?.created_by) return;
    (async () => {
      const { data } = await supabase
        .from("profiles_public" as never)
        .select("display_name, full_name, first_name, last_name")
        .eq("id", league.created_by)
        .maybeSingle();
      if (data && !canceled) {
        const p = data as {
          display_name?: string | null;
          full_name?: string | null;
          first_name?: string | null;
          last_name?: string | null;
        };
        setManagerName(
          p.display_name ||
            p.full_name ||
            [p.first_name, p.last_name].filter(Boolean).join(" ") ||
            null
        );
      }
    })();
    return () => {
      canceled = true;
    };
  }, [league?.created_by]);

  const { selected, select } = useLeagueSessionFilter(sessions.filter(s => s.status !== "draft"));
  const standingsSession = requestedTab === "standings" ? selected : undefined;
  const standingsMatches = useMemo(() => standingsSession
    ? allMatches.filter(m => m.session_id === standingsSession.id) : allMatches, [allMatches, standingsSession]);
  const board = useLeagueStandings(league?.league_type, season?.id ?? "", standingsMatches, allTeams, playersById, !myTeams.length);
  const teamStandings = board.mode === "teams";
  const standings = board.rows;
  const myTeamIdSet = useMemo(
    () => new Set(myTeams.map((t) => t.id)),
    [myTeams]
  );
  const myRow = teamStandings
    ? standings.find((r) => myTeamIdSet.has(r.teamId))
    : standings.find((r) => r.teamId === currentUserId);

  if (loading) {
    return <LeaguePageSkeleton />;
  }

  if (error && !league) {
    return (
      <LeagueScope>
        <div
          className="mx-auto max-w-md p-6 text-center space-y-3"
          role="alert"
        >
          <h1 className="font-semibold">Couldn't load this league</h1>
          <p className="text-sm text-muted-foreground">
            {leagueErrorMessage(error)}
          </p>
          <ActionButton onClick={refresh}>Try again</ActionButton>
        </div>
      </LeagueScope>
    );
  }

  if (!league) {
    return (
      <LeagueScope>
        <div className="container mx-auto px-4 py-10 text-center max-w-md">
          <p className="text-sm font-medium text-[color:var(--lg-text)]">
            League not available
          </p>
          <p className="text-xs text-[color:var(--lg-text-dim)] mt-1">
            This league might have ended or your membership isn't active.
          </p>
          <ActionButton
            size="sm"
            variant="outline"
            className="group mt-4 border-[color:var(--lg-gold)]/50 text-[color:var(--lg-accent-gold)]"
            onClick={leagueReturn.goBack}
          >
            <ArrowLeft className="w-4 h-4 mr-1.5 motion-safe:transition-transform motion-safe:group-hover:-translate-x-0.5" />{" "}
            Back to {leagueReturn.label}
          </ActionButton>
        </div>
      </LeagueScope>
    );
  }

  const seasonRecord = [
    { label: standingsSession ? "Session record" : board.mixed ? (teamStandings ? "Team record" : "Player record") : "Your record", value: myRow ? `${myRow.wins}–${myRow.losses}` : "0–0" },
    { label: "Games", value: myRow?.gamesPlayed ?? 0 },
    {
      label: "Win rate",
      value: myRow?.gamesPlayed ? `${Math.round((myRow.wins / myRow.gamesPlayed) * 100)}%` : "—",
    },
  ];

  const leaguePathId = encodeURIComponent(league.id);
  const returnContext = readReturnContext(location.state);
  const returnUrl = returnContext && new URL(returnContext.to, window.location.origin);
  const returnPath = returnUrl?.pathname.replace(/\/$/, "");
  const venueManagePath = league.community_id &&
    `/player/community/group/${encodeURIComponent(league.community_id)}/competitions/leagues/${leaguePathId}/manage`;
  const managePath = venueManagePath && returnPath === venueManagePath
    ? venueManagePath
    : `/player/leagues/${leaguePathId}/manage`;
  const returningToManager = returnUrl && returnPath === managePath &&
    selectLeagueSeason(seasons, returnUrl.searchParams.get("season"))?.id === season?.id;

  const activeTab =
    requestedTab === "team" && !isTeamMode ? "info" : requestedTab;
  const seasonFinished = league.status === "archived" || season?.status === "completed" || season?.status === "archived";
  const canSubmit = isActiveParticipant && league.visibility !== "admin_only" && league.status === "active" && season?.status === "active";
  const { upcoming, confirmations, past, sessionsById, visibleSessions, assignments, nextSession } =
    playerAgenda(matches, sessions, currentUserId, canSubmit, seasonFinished);
  const waiting = upcoming.filter(m => m.status === "score_submitted" || m.status === "disputed");
  const ready = upcoming.filter(m => m.status === "scheduled" || m.status === "in_progress");
  const confirmedSessions = new Set(allMatches.filter(m => m.status === "verified" || m.status === "forfeit").map(m => m.session_id));
  const latestResult = past.find(m => m.status === "verified" || m.status === "forfeit");
  const tabLabels = {
    gameday: { label: "Game day", icon: Activity }, standings: { label: "Standings", icon: Trophy },
    schedule: { label: "Schedule", icon: CalendarDays }, results: { label: "Results", icon: Swords },
    team: { label: "My team", icon: Users }, info: { label: "League info", icon: Info },
    feed: { label: "Feed", icon: Megaphone },
  };
  const tabs = visiblePlayerLeagueTabs(isTeamMode).map(id => ({ value: id, ...tabLabels[id] }));
  const changeTab = (tab: string, sessionId?: string) => {
    if (tab === activeTab) return;
    const params = new URLSearchParams(location.search);
    if (sessionId) params.set("session", sessionId);
    else params.delete("session");
    navigate(
      { pathname: location.pathname, search: params.toString(), hash: `#${tab}` },
      { replace: true, state: { ...location.state, preserveScroll: true } }
    );
    window.scrollTo(0, 0);
  };
  const openManagement = () => {
    const sourceParams = new URLSearchParams(location.search);
    if (season) sourceParams.set("season", season.id);
    const source = { ...location, search: sourceParams.size ? `?${sourceParams}` : "" };
    navigate(`${managePath}${season ? `?season=${encodeURIComponent(season.id)}` : ""}`, {
      state: returnContextState(source, "League"),
    });
  };
  const renderMatches = (rows: typeof matches, allowPlay: boolean) => (
    <ul className="league-player-match-grid grid gap-3">
      {rows.map((m) => (
        <MatchRow
          key={`${m.id}:${m.updated_at}`}
          match={m}
          session={sessionsById.get(m.session_id ?? "")}
          substitutions={matchSubs}
          teamsById={teamsById}
          playersById={playersById}
          currentUserId={currentUserId}
          canPlay={
            allowPlay &&
            canSubmit &&
            (!m.session_id || sessionsById.get(m.session_id)?.status === "published")
          }
          isLadder={league.league_type === "ladder"}
          canManage={canManage}
          onChanged={refresh}
        />
      ))}
    </ul>
  );

  const matchSchedule = nextSession && (
    <button
      type="button"
      className="league-player-next-session pulse-press flex w-full items-center gap-3 px-3 py-2.5 text-left sm:px-4"
      onClick={() => {
        setExpandedSession(assignments.has(nextSession.id) ? nextSession.id : null);
        setFocusSession(nextSession.id);
        changeTab("schedule");
      }}
    >
      <CalendarClock className="h-5 w-5 shrink-0 text-[color:var(--lg-accent-gold)]" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-[color:var(--lg-text-dim)]">{assignments.has(nextSession.id) ? "Your next session" : "Next on the calendar"}</span>
        <span className="mt-0.5 block text-sm font-bold [overflow-wrap:anywhere]">{nextSession.name}</span>
        <span className="block text-xs leading-relaxed text-[color:var(--lg-text-dim)]">
          {new Date(`${nextSession.scheduled_date}T12:00:00`).toLocaleDateString(undefined, {
            weekday: "short", month: "short", day: "numeric",
          })} · {leagueSessionTime(nextSession.start_time)}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-[color:var(--lg-accent-gold)]" aria-hidden />
    </button>
  );

  return (
    <LeagueScope brand={leagueIdentity(league)} className="league-player league-player-detail">
      <div className="mx-auto max-w-[1400px] px-4 pb-6 sm:px-6 sm:pb-9 lg:px-8">
        <LeagueDetailBanner
          league={league}
          status={league.status !== "active" || !season ? league.status : undefined}
          toolbar={
            <div className="detail-toolbar flex items-center justify-between gap-2">
              <ActionButton
                variant="ghost"
                size="sm"
                onClick={leagueReturn.goBack}
                className="-ml-2 h-11 min-w-0 rounded-xl text-muted-foreground [&>span:first-child]:min-w-0"
              >
                <ArrowLeft className="mr-1.5 h-4 w-4 shrink-0" />
                <span className="truncate">{leagueReturn.label}</span>
              </ActionButton>
              {canManage && !returningToManager && (
                <ActionButton
                  size="sm"
                  variant="outline"
                  onClick={openManagement}
                  className="h-11 shrink-0 rounded-xl"
                >
                  <Settings className="mr-1.5 h-4 w-4" />
                  Manage league
                </ActionButton>
              )}
            </div>
          }
        />

        {error && (
          <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/25 bg-destructive/5 px-3 py-2 text-sm">
            <p>Couldn't refresh the latest league data.</p>
            <ActionButton variant="outline" className="h-11 rounded-xl" onClick={refresh}>Try again</ActionButton>
          </div>
        )}

        <Tabs
          value={activeTab}
          onValueChange={changeTab}
          activationMode="manual"
          orientation={isMobileLayout ? "horizontal" : "vertical"}
          className="league-player-workspace detail-panels"
        >
          <div className="league-player-section-rail">
            {seasons.length > 0 && (
              <div className="league-player-season">
                <SeasonSelect
                  seasons={seasons}
                  value={season?.id ?? ""}
                  onChange={setSeasonId}
                  className="league-player-season-trigger pulse-press"
                />
                {season && <span className="league-player-season-state">{season.status}<span className="max-sm:sr-only"> season</span></span>}
              </div>
            )}
            <PlayerTabList
              value={activeTab}
              options={tabs}
              ariaLabel="League sections"
              className="detail-tabs league-player-section-tabs"
              twoRowsOnMobile
            />
            <dl className="league-player-rail-stats" aria-label={standingsSession ? "Your session record" : "Your season record"}>
              {seasonRecord.map(({ label, value }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <TabsContent
            value="gameday"
            className="league-player-panel league-player-gameday"
          >
            {matchSchedule}
            {league.league_type === "ladder" && leagueId && season?.status === "active" && currentUserId && (
              <LadderTiebreakPrompt
                leagueId={leagueId}
                seasonId={season.id}
                currentUserId={currentUserId}
                playersById={playersById}
                onResolved={refresh}
              />
            )}
            {!!confirmations.length && (
              <section aria-label="Scores to confirm" className="space-y-3">
                <LgSectionHeader icon={ListChecks} action={<span className="league-player-match-count">{confirmations.length}</span>}>
                  Scores to confirm
                </LgSectionHeader>
                {renderMatches(confirmations, true)}
              </section>
            )}
            {((!confirmations.length && !waiting.length) || ready.length > 0) && <section id="upcoming" className="space-y-3">
              <LgSectionHeader
                icon={Swords}
                action={
                  ready.length > 0 && <span className="league-player-match-count">
                    {ready.length} open
                  </span>
                }
              >
                Your matchups
              </LgSectionHeader>
              {ready.length ? (
                renderMatches(ready, true)
              ) : (
                <LeaguePlayerEmpty
                  icon={CalendarClock}
                  title={
                    seasonFinished
                      ? "This season is complete"
                      : past.length
                        ? "You’re all caught up"
                        : "The first serve is coming"
                  }
                  description={
                    seasonFinished
                      ? "Revisit the season’s results and standings using the tabs above."
                      : season
                        ? "Your next matchups will appear here when your organizer publishes the draw."
                        : "Your organizer will open the season and schedule play here."
                  }
                />
              )}
            </section>}
            {!!waiting.length && (
              <section aria-label="Waiting for review" className="space-y-3">
                <LgSectionHeader icon={CalendarClock} action={<span className="league-player-match-count">{waiting.length}</span>}>
                  Waiting for review
                </LgSectionHeader>
                {renderMatches(waiting, true)}
              </section>
            )}
            {latestResult && (
              <button type="button" onClick={() => changeTab("results")}
                className="league-player-next-session pulse-press flex min-h-12 w-full items-center gap-3 px-3 py-2.5 text-left sm:px-4">
                <Trophy className="size-5 shrink-0 text-[color:var(--lg-accent-gold)]" aria-hidden />
                <span className="min-w-0 flex-1 text-sm font-semibold [overflow-wrap:anywhere]">
                  View results
                  <span className="block text-xs font-normal text-[color:var(--lg-text-dim)]">
                    {sessionsById.get(latestResult.session_id ?? "")?.name || "Latest result"} · {MATCH_STATUS_LABEL[latestResult.status]}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0" aria-hidden />
              </button>
            )}
            {league.league_type === "ladder" && (
              <LadderMyWeekCard
                dataVersion={detail.dataVersion}
                seasonId={season?.id ?? null}
                currentUserId={currentUserId}
              />
            )}
            {league.league_type === "ladder" && (
              <LadderSubRequestCard
                leagueId={league.id}
                seasonId={season?.id ?? null}
                currentUserId={currentUserId}
                canRequest={
                  membership?.status === "active" &&
                  membership?.season_id === season?.id &&
                  league.status === "active" &&
                  season?.status === "active"
                }
              />
            )}
          </TabsContent>

          <TabsContent value="standings" className="league-player-panel">
            <section id="standings" className="lg-card space-y-4 p-4 sm:p-6">
              <LgSectionHeader icon={Trophy}>{standingsSession ? "Session standings" : "Season standings"}</LgSectionHeader>
              <LeagueSessionPicker sessions={visibleSessions} selected={standingsSession} onChange={select} allLabel="Entire season" />
              <LeagueProgress progress={sessionProgress(standingsMatches)} />
              <StandingsSwitcher {...board} />
              <p className="text-sm text-muted-foreground">
                {league.league_type === "ladder"
                  ? "Your current ladder position is on Game day."
                  : null}{" "}
                Confirmed results only.
              </p>
              <dl className="league-player-mobile-stats" aria-label={standingsSession ? "Your session record" : "Your season record"}>
                {seasonRecord.map(({ label, value }) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <StandingsTable
                substituteIds={
                  teamStandings
                    ? undefined
                    : substitutePlayerIds(
                        board.matches.filter((m) => m.status === "verified"),
                        matchSubs
                      )
                }
                rows={standings}
                nameHeader={teamStandings ? "Team" : "Player"}
                highlightTeamIds={
                  teamStandings
                    ? myTeamIdSet
                    : currentUserId
                      ? new Set([currentUserId])
                      : undefined
                }
                emptyMessage={
                  standingsSession ? "No confirmed results for this session yet." : seasonFinished
                    ? "No confirmed results were recorded for this season."
                    : "The standings start with the first confirmed result. Your season is just getting started."
                }
              />
            </section>
          </TabsContent>

          <TabsContent
            value="schedule"
            className="league-player-panel space-y-5"
          >
            <section
              aria-label="Season schedule"
              className="lg-card p-4 sm:p-6"
            >
              <LgSectionHeader icon={CalendarDays}>Season schedule</LgSectionHeader>
              {visibleSessions.length ? (
                <ol className="league-player-match-grid mt-4 grid gap-3">
                  {visibleSessions.map((s) => {
                    const games = assignments.get(s.id) ?? [];
                    const open = expandedSession === s.id && games.length > 0;
                    return (
                      <li key={s.id} id={`session-${s.id}`} tabIndex={-1}
                        className={cn("league-player-session min-w-0 scroll-mt-28 rounded-2xl border border-[color:var(--lg-border)] p-3 sm:p-4",
                          open && "col-span-full")}>
                        <div className="flex items-start gap-3">
                          <LeagueDateTile date={s.scheduled_date} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="text-sm font-semibold [overflow-wrap:anywhere]">{s.name}</h3>
                              {s.status !== "published" && (
                                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                                  {s.status === "completed" ? "Completed" : "Canceled"}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-sm">
                              {s.scheduled_date
                                ? new Date(
                                    `${s.scheduled_date}T12:00:00`
                                  ).toLocaleDateString(undefined, {
                                    weekday: "short",
                                    month: "short",
                                    day: "numeric",
                                    year: "numeric",
                                  })
                                : "Date to be announced"}
                            </p>
                            <p className="text-sm font-semibold text-[color:var(--lg-accent-gold)]">
                              {leagueSessionTime(s.start_time)}{s.start_time && s.end_time && ` – ${leagueSessionTime(s.end_time)}`}
                            </p>
                            {s.location && (
                              <p className="mt-2 flex items-start gap-1 text-xs text-muted-foreground">
                                <MapPin className="h-3.5 w-3.5 shrink-0" />
                                <span className="break-words">{s.location}</span>
                              </p>
                            )}
                          </div>
                        </div>
                        {games.length > 0 && <div className="mt-3"><LeagueProgress progress={sessionProgress(games)} /></div>}
                        {games.length > 0 && (
                          <button type="button" aria-expanded={open}
                            className="pulse-press mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-muted/60 px-3 text-left text-sm font-semibold"
                            onClick={() => setExpandedSession(open ? null : s.id)}>
                            {open ? "Hide" : "Show"} my {games.length} {games.length === 1 ? "match" : "matches"}
                            <ChevronDown aria-hidden className={cn("size-4 shrink-0 transition-transform motion-reduce:transition-none", open && "rotate-180")} />
                          </button>
                        )}
                        {confirmedSessions.has(s.id) && (
                          <button type="button" className="pulse-press flex min-h-11 w-full items-center gap-2 px-2 text-left text-sm font-semibold text-[color:var(--lg-accent-gold)]"
                            onClick={() => changeTab("standings", s.id)}>
                            <Trophy className="size-4 shrink-0" aria-hidden />Session standings
                          </button>
                        )}
                        {open && <div className="pulse-panel-in mt-3">{renderMatches(games, true)}</div>}
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <LeaguePlayerEmpty
                  icon={CalendarClock}
                  title="No sessions on the schedule"
                  description={
                    seasonFinished
                      ? "No published sessions are recorded for this season."
                      : "Published sessions will appear here once your organizer schedules them."
                  }
                />
              )}
            </section>
          </TabsContent>

          <TabsContent
            value="results"
            className="league-player-panel space-y-4"
          >
            <section id="past" className="space-y-4">
              <LgSectionHeader icon={Swords}>Your results</LgSectionHeader>
              <p className="text-sm text-muted-foreground">
                Your match history, with the players and scores recorded for
                each game.
              </p>
              {past.length ? (
                renderMatches(past, false)
              ) : (
                <LeaguePlayerEmpty
                  icon={Trophy}
                  title={
                    seasonFinished
                      ? "No results for this season"
                      : "A season of results ahead"
                  }
                  description={
                    seasonFinished
                      ? "No finished matches are recorded for you in this season."
                      : "Your finished matches will be collected here."
                  }
                />
              )}
            </section>
          </TabsContent>

          {isTeamMode && (
            <TabsContent value="team" className="league-player-panel">
              {teammates.length > 0 && (
                <div id="team" className="lg-card p-5 sm:p-6">
                  <LgSectionHeader icon={Users}>
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      Your team{myTeams.length === 1 ? "" : "s"}
                      {myTeams.length === 1 && (
                        <span className="ml-1 text-[color:var(--lg-text-dim)] font-medium tracking-normal">
                          · {myTeams[0].name}
                        </span>
                      )}
                    </span>
                  </LgSectionHeader>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {teammates.map((tm) => (
                      <li
                        key={tm.team_member_id}
                        className={cn(
                          "flex items-center gap-2 rounded-lg border border-[color:var(--lg-border)] bg-[color:var(--lg-surface-2)] px-3 py-2",
                          tm.is_me && "ring-1 ring-[color:var(--lg-gold)]/40"
                        )}
                      >
                        <div className="h-8 w-8 rounded-full bg-[color:var(--lg-emerald)]/25 text-[color:var(--lg-emerald-bright)] flex items-center justify-center text-xs font-bold shrink-0">
                          {tm.display_name.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold break-words text-[color:var(--lg-text)]">
                            <LeaguePlayerName
                              name={tm.display_name}
                              isSub={tm.role === "substitute"}
                            />
                            {tm.is_me && (
                              <span className="text-[color:var(--lg-text-dim)] font-normal">
                                {" "}
                                · you
                              </span>
                            )}
                          </div>
                          <div className="text-xs capitalize text-[color:var(--lg-text-dim)]">
                            {tm.is_captain ? "Captain" : tm.role}
                            {myTeams.length > 1 && ` · ${tm.team_name}`}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {!teammates.length && (
                <LeaguePlayerEmpty
                  icon={Users}
                  title={
                    seasonFinished
                      ? "No team roster recorded"
                      : "Your team is coming together"
                  }
                  description={
                    seasonFinished
                      ? "There is no team assignment for you in this season."
                      : "Your organizer will add your roster here."
                  }
                />
              )}
            </TabsContent>
          )}

          <TabsContent value="feed" forceMount className="league-player-panel data-[state=inactive]:hidden">
            <LeagueFeed key={`${league.id}:${currentUserId}`} leagueId={league.id} currentUserId={currentUserId} canManage={canManage} active={activeTab === "feed"} />
          </TabsContent>

          <TabsContent value="info" className="league-player-panel space-y-5">
            <section className="lg-card space-y-4 p-5 sm:p-6">
              <LgSectionHeader icon={Info}>Inside your league</LgSectionHeader>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">
                {league.description ||
                  "Your schedule, matchups, and season progress are all together here. Your organizer handles the format and weekly arrangements."}
              </p>
              <dl className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Organizer</dt>
                  <dd className="mt-1 break-words text-sm font-semibold">
                    {managerName ?? "Name unavailable"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Your role</dt>
                  <dd className="mt-1 text-sm font-semibold capitalize">
                    {canManage
                      ? "Organizer"
                      : (membership?.role ?? "Guest / substitute")}
                  </dd>
                </div>
                {league.community_id && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Venue or community</dt>
                    <dd className="mt-1 text-sm font-semibold">
                      <LeagueHostLink communityId={league.community_id} userId={currentUserId} />
                    </dd>
                  </div>
                )}
                {league.location && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Location</dt>
                    <dd className="mt-1 break-words text-sm font-semibold">
                      {league.location}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-muted-foreground">
                    PULSE ratings
                  </dt>
                  <dd className="mt-1 text-sm font-semibold">
                    {league.league_type === "ladder" && league.rating_eligible
                      ? "Eligible confirmed matches count toward ratings"
                      : "League results only"}
                  </dd>
                </div>
              </dl>
            </section>
            {league.league_type === "ladder" && (
              <LadderHowItWorks defaultOpen />
            )}
            {isSkillAssessmentEnabled() && (
              <button
                type="button"
                onClick={() => navigate("/player/self-assessment")}
                className="lg-card flex w-full items-center gap-3 p-4 text-left"
              >
                <Gauge className="h-5 w-5 text-[color:var(--lg-accent-gold)]" />
                <span className="flex-1 text-sm font-semibold">
                  Rate your game with the PULSE Skill Assessment
                </span>
                <ChevronRight className="h-4 w-4 shrink-0" />
              </button>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </LeagueScope>
  );
}

function LeaguePlayerEmpty({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Trophy;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[color:var(--lg-border)] bg-[color:var(--lg-surface)] px-4 py-6 text-center sm:px-6 sm:py-8">
      <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-[color:var(--lg-accent-gold)]">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {description}
      </p>
    </div>
  );
}

function MatchRow({
  match,
  session,
  teamsById,
  playersById,
  currentUserId,
  isLadder,
  canManage,
  canPlay,
  onChanged,
  substitutions,
}: {
  match: LeagueMatch;
  session?: LeagueSession;
  substitutions: LeagueMatchSubstitution[];
  teamsById: Record<string, import("@/lib/leagues/types").LeagueTeam>;
  playersById: Record<
    string,
    {
      display_name: string | null;
      full_name: string | null;
      first_name: string | null;
      last_name: string | null;
    }
  >;
  currentUserId: string | null;
  isLadder?: boolean;
  canManage: boolean;
  canPlay: boolean;
  onChanged: () => void;
}) {
  const opens = canPlay && !canManage ? scoringOpensAt(match, session) : null;
  const [, updateClock] = useState(0);
  const waitingToStart = opens !== null && opens > Date.now();
  useEffect(() => {
    if (!waitingToStart || opens === null) return;
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      const remaining = opens - Date.now();
      if (remaining > 0) timer = setTimeout(check, Math.min(remaining, 86_400_000));
      else updateClock(value => value + 1);
    };
    check();
    return () => clearTimeout(timer);
  }, [opens, waitingToStart]);

  const teamA = match.team_a_id ? teamsById[match.team_a_id] : null;
  const teamB = match.team_b_id ? teamsById[match.team_b_id] : null;
  const nameOf = (id: string | null): string | null =>
    id
      ? matchPlayerLabel(
          match,
          id,
          leaguePlayerName(playersById[id]),
          substitutions
        )
      : null;
  const aName = sideName(teamA?.name ?? null, [
    nameOf(match.player_a_id),
    nameOf(match.player_b_id),
  ]);
  const bName = sideName(teamB?.name ?? null, [
    nameOf(match.player_c_id),
    nameOf(match.player_d_id),
  ]);

  return (
    <li className="league-match-card rounded-2xl border border-border/55 bg-[color:var(--lg-surface)] overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2.5 bg-muted/30 border-b border-[color:var(--lg-border)]">
        <div className="flex min-w-0 items-center gap-x-3 gap-y-2 flex-wrap text-xs text-[color:var(--lg-text-dim)]">
          {session && <span className="basis-full font-semibold text-foreground [overflow-wrap:anywhere]">{session.name}</span>}
          <span
            className={cn(
              "font-semibold px-2 py-1 rounded-md",
              MATCH_STATUS_TONE[match.status]
            )}
          >
            {MATCH_STATUS_LABEL[match.status] ?? match.status.replace("_", " ")}
          </span>
          {(match.scheduled_time || session?.scheduled_date) && (
            <span className="inline-flex items-center gap-1">
              <CalendarClock className="h-3 w-3 shrink-0" aria-hidden />
              {upcomingLeagueWhen(matchTiming(match, session))}
            </span>
          )}
          {match.court_number && <span className="font-semibold">Court {match.court_number}</span>}
        </div>
      </div>

      <LeagueScorecard
        match={match}
        nameOf={(id) => leaguePlayerName(playersById[id])}
        substitutions={substitutions}
        teamAName={teamA?.name}
        teamBName={teamB?.name}
      />

      {currentUserId && (
        <div className="px-3 pb-3 pt-2.5 border-t border-[color:var(--lg-border)] bg-[color:var(--lg-surface)]/60">
          {waitingToStart && opens !== null ? (
            <p className="flex min-h-11 items-center gap-2 text-sm text-[color:var(--lg-text-dim)]">
              <CalendarClock className="size-4 shrink-0" aria-hidden />
              Scoring opens {upcomingLeagueWhen({ scheduled_time: new Date(opens).toISOString() })}
            </p>
          ) : <LeagueMatchActions
            match={match}
            teamsById={teamsById}
            currentUserId={currentUserId}
            isParticipant={canPlay}
            sideALabel={aName}
            sideBLabel={bName}
            ladderSeasonId={isLadder ? match.season_id : undefined}
            onChanged={onChanged}
          />}
        </div>
      )}
    </li>
  );
}
