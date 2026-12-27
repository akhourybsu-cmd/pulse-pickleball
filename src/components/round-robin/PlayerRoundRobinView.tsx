import { useViewState } from "@/hooks/useNavigationTrail";
import { useRoundSelection } from "./useRoundSelection";
import { RoundRobinTopBar } from "./RoundRobinTopBar";
import { scheduleMatchLabel } from "@/lib/roundRobin/scheduleDisplay";
import { resolvedMatchLabel } from "@/lib/roundRobin/standings";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { WithdrawRegistration } from "./WithdrawRegistration";
import { RoundRobinButton as Button } from "@/components/round-robin/RoundRobinButton";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Calendar, RefreshCw } from "lucide-react";
import { shareRoundRobin } from "@/lib/roundRobin/sharing";
import { ScheduleRoundCarousel } from "@/components/round-robin/ScheduleRoundCarousel";
import { TeamNamesStack } from "@/components/round-robin/TeamNamesStack";

import { toast } from "sonner";
import { StandaloneNotificationBell } from "@/components/notifications/usePlayerNotificationPanel";
import { motion, MotionConfig } from "framer-motion";
import { EventTabs } from "./EventTabs";
import { RoundRobinHostHero } from "./RoundRobinHostHero";
import { PlayerEventBriefing } from "./PlayerEventBriefing";
import { playerRoundFocus } from "@/lib/roundRobin/playerRoundFocus";
import { buildPlayerEventSnapshot, type HydratedEventPlayer, type HydratedEventMatch } from "@/lib/roundRobin/playerEventSnapshot";
import { EventStandings } from "./EventStandings";
import { EventRoster } from "./EventRoster";
import { RoundScheduleSummary, RestingPlayers } from "./RoundScheduleSummary";

interface PlayerRoundRobinViewProps {
  event: Event;
  roster: HydratedEventPlayer[];
  rows: HydratedEventMatch[];
  userId: string | null;
  backHref?: string;
  loadError?: string | null;
  refreshing: boolean;
  updatedAt: Date | null;
  onRefresh: () => void;
}

interface Event {
  id: string;
  name: string;
  date: string;
  start_time: string | null;
  location: string | null;
  notes: string | null;
  organizer_id: string;
  num_courts: number;
  num_rounds: number;
  current_round: number | null;
  status: "draft" | "live" | "completed" | "voided";
  rating_eligible: boolean;
  rating_type: string;
  format?: string;
  allow_guests?: boolean;
  registration_mode?: string | null;
  registration_deadline?: string | null;
  venue_id?: string | null;
  invite_code?: string | null;
  voided?: boolean;
}

type ScheduleMatch = ReturnType<typeof buildPlayerEventSnapshot>['schedule'][number];

export function PlayerRoundRobinView({ event, roster, rows, userId, backHref, loadError, refreshing, updatedAt, onRefresh }: PlayerRoundRobinViewProps) {
  const navigate = useNavigate();
  const [withdrawing, setWithdrawing] = useState(false);
  const [playerSearch, setPlayerSearch] = useViewState(`round-robin-player-search:${event.id}`, "");
  const [activeView, setActiveView] = useViewState(`round-robin-player-tab:${event.id}`, "court");
  const { players, byId, schedule, standings, groupedSchedule, roundNumbers } = useMemo(
    () => buildPlayerEventSnapshot(roster, rows), [roster, rows],
  );
  const getPlayerName = (playerId: string | null) => {
    if (!playerId) return "Awaiting player";
    // playerId may be either a profile uuid or a guest_player uuid.
    const player = byId.get(playerId);
    if (!player) return "Someone";
    if (player.profiles) {
      return player.profiles.display_name || player.profiles.full_name || "Someone";
    }
    const name = player.guest_display_name || "Guest";
    return player.guest_linked_user_id ? name : `${name} (G)`;
  };

  /** Resolve a seat's name regardless of whether it's a registered player or a guest. */
  const seatName = (match: ScheduleMatch, seat: 'a1' | 'a2' | 'b1' | 'b2') =>
    getPlayerName(match[`${seat}_player_id`] ?? match[`${seat}_guest_id`] ?? null);

  const myIds = new Set(userId ? [userId, ...players.filter(p => p.guest_linked_user_id === userId).map(p => p.player_id)] : []);
  const myRoster = players.filter(player => myIds.has(player.player_id));
  const activePlayer = myRoster.some(player => player.rosterStatus === "active");
  const focus = playerRoundFocus(schedule, myIds, event.current_round || 1);
  // A single-round sub can be on the waiting list for a permanent place.
  // Only an explicit current court overrides their waiting state.
  const playingNow = event.status === "live" && focus.current && !focus.resting && !focus.current.abandoned;
  const waitlisted = !activePlayer && !playingNow && myRoster.some(player => player.rosterStatus === "waitlisted");
  const outOfRotation = !activePlayer && !waitlisted && myRoster.length > 0;
  const { current: myMatch, next: nextMatch, onTeamA, resting } = waitlisted
    ? { current: undefined, next: undefined, onTeamA: false, resting: false } : focus;
  const { viewedRound, viewRound } = useRoundSelection(event.id, event.current_round || 1, roundNumbers);
  const canWithdraw = event.status === "draft" && !event.voided && !event.venue_id && !waitlisted &&
    userId && userId !== event.organizer_id && myRoster.some(player => player.rosterStatus === "active") &&
    (!event.registration_deadline || new Date(event.registration_deadline).getTime() > Date.now());
  const myStats = standings.find(row => myIds.has(row.playerId));

  return (
    <MotionConfig reducedMotion="user">
    <div className="rr-event-page rr-player-page">
      <RoundRobinTopBar
        backHref={backHref}
        onShare={async () => {
          try {
            if (await shareRoundRobin(event.id, event.name, event.registration_mode !== "open_registration" ? event.invite_code : null) === "copied") toast.success("Event link copied");
          } catch { toast.error("Could not share the link. Please try again."); }
        }}
        overflow={userId && !backHref?.startsWith("/player/community/") && <StandaloneNotificationBell userId={userId} />}
      />


      <RoundRobinHostHero
        compact
        className="rr-player-identity"
        name={event.name} date={event.date} startTime={event.start_time} status={event.status}
        voided={event.voided} ratingEligible={event.rating_eligible} allowGuests={event.allow_guests}
        format={event.format} numRounds={event.num_rounds} numCourts={event.num_courts}
        playerCount={players.filter(p => p.rosterStatus === "active").length} hasSchedule={schedule.length > 0}
        eventId={event.id} location={event.location}
      />

      {/* Main Content Area */}
      <main className="rr-event-width rr-event-main rr-player-main" aria-label="Player event view">
        <div className="rr-host-workspace rr-player-workspace pulse-panel-in">
          <Tabs value={activeView} onValueChange={setActiveView} className="detail-panels rr-player-view-tabs">
            <div className="rr-refresh-row flex shrink-0 items-center justify-between gap-3">
              <div className="min-w-0 text-xs text-muted-foreground" role="status">
                {loadError ? "Unable to update" : "Auto-updates on"}
                {updatedAt && <span className="inline-block">&nbsp;· Checked <time className="whitespace-nowrap" dateTime={updatedAt.toISOString()}>{updatedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time></span>}
              </div>
              <Button variant="outline" size="sm" className="min-h-11 shrink-0 gap-2" busy={refreshing} onClick={onRefresh} aria-label="Refresh scores and court assignments">
                <RefreshCw aria-hidden="true" className={`h-4 w-4 ${refreshing ? "animate-spin motion-reduce:animate-none" : ""}`} />
                {refreshing ? "Updating…" : "Refresh"}
              </Button>
            </div>
            {loadError && <div role="alert" className="mb-2 shrink-0 rounded-xl border border-destructive/30 p-3 text-sm">Could not update. Showing the last saved scores and assignments. <button className="min-h-11 px-2 font-semibold underline disabled:opacity-50" disabled={refreshing} onClick={onRefresh}>Retry</button></div>}
            <EventTabs value={activeView} playerHome playerCount={players.filter(p => p.rosterStatus === "active").length} />

            <TabsContent value="court" className="rr-courtside-panel">
              <PlayerEventBriefing waitlisted={waitlisted} outOfRotation={outOfRotation && !nextMatch} status={event.voided ? "voided" : event.status} round={event.current_round || 1} totalRounds={event.num_rounds}
                court={myMatch && !resting ? myMatch.court_no : undefined} resting={resting}
                completedMatch={myMatch?.completed} wins={myStats?.wins} gamesPlayed={myStats?.gamesPlayed}
                resolvedLabel={myMatch ? resolvedMatchLabel(myMatch) : null}
                team={myMatch ? (onTeamA ? [seatName(myMatch, 'a1'), seatName(myMatch, 'a2')] : [seatName(myMatch, 'b1'), seatName(myMatch, 'b2')]) : undefined}
                opponents={myMatch ? (onTeamA ? [seatName(myMatch, 'b1'), seatName(myMatch, 'b2')] : [seatName(myMatch, 'a1'), seatName(myMatch, 'a2')]) : undefined}
                score={myMatch ? (onTeamA ? [myMatch.team_a_score, myMatch.team_b_score] : [myMatch.team_b_score, myMatch.team_a_score]) : undefined}
                next={nextMatch ? { round: nextMatch.round_no, court: nextMatch.court_no } : undefined}
                onExplore={(view, round) => {
                  if (round != null) viewRound(round);
                  setActiveView(view);
                }}
              />
              {canWithdraw && <Button variant="ghost" className="mt-2 self-center text-muted-foreground" disabled={!!loadError}
                onClick={() => setWithdrawing(true)}>Leave event</Button>}
              {canWithdraw && withdrawing && <WithdrawRegistration eventId={event.id} name={event.name}
                onCancel={() => setWithdrawing(false)}
                onLeft={() => { setWithdrawing(false); navigate(backHref || "/player/round-robins", { replace: true }); }} />}
              {event.notes && <details className="rr-host-note"><summary>From your host</summary><p>{event.notes}</p></details>}
            </TabsContent>

            <TabsContent value="schedule" className="space-y-4">
              {Object.keys(groupedSchedule).length === 0 ? (
                <Card className="border-dashed">
                  <CardContent className="p-12 text-center">
                    <div className="p-4 rounded-full bg-muted/50 w-fit mx-auto mb-4">
                      <Calendar className="h-12 w-12 text-muted-foreground/50" />
                    </div>
                    <h3 className="text-lg font-semibold mb-2">Schedule not yet generated</h3>
                    <p className="text-muted-foreground">The organizer will generate the schedule soon.</p>
                  </CardContent>
                </Card>
              ) : (
                <ScheduleRoundCarousel
                  totalRounds={roundNumbers.length}
                  roundNumbers={roundNumbers}
                  currentRound={viewedRound}
                  onViewRound={viewRound}
                  courtsForRound={round => (groupedSchedule[round] ?? []).filter(m => !m.is_bye).map(m => m.court_no)}
                  liveRound={event.status === 'live' && !event.voided ? event.current_round || 1 : undefined}
                >
                  {(roundNo) => {
                    const matches = groupedSchedule[roundNo] || [];
                    const { current: assignment, resting: onBreak } = playerRoundFocus(matches, myIds, roundNo);
                    const myCourt = !onBreak && assignment?.id;
                    const games = matches.filter(match => !match.is_bye);
                    // Lead with this player's assignment, including while previewing a later round.
                    if (myCourt) games.sort((a, b) => Number(b.id === myCourt) - Number(a.id === myCourt));
                    return (
                      <div className="space-y-3">
                          <RoundScheduleSummary matches={matches} round={roundNo} currentRound={event.current_round || 1} status={event.voided ? "voided" : event.status} />
                          <div className="rr-court-grid">
                            {games.map((match, idx) => {
                              const teamAScore = match.abandoned ? null : match.team_a_score ?? match.team1_score ?? null;
                              const teamBScore = match.abandoned ? null : match.team_b_score ?? match.team2_score ?? null;
                              const teamAWon = match.completed && teamAScore !== null && teamBScore !== null && teamAScore > teamBScore;
                              const teamBWon = match.completed && teamAScore !== null && teamBScore !== null && teamBScore > teamAScore;

                              return (
                                <motion.div
                                  key={match.id}
                                  data-court={match.court_no}
                                  tabIndex={-1}
                                  role="group"
                                  aria-label={`Court ${match.court_no}${match.id === myCourt ? ", your match" : ""}`}
                                  initial={{ opacity: 0, y: 10 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  transition={{ delay: Math.min(idx * 0.03, 0.15) }}
                                  className={`rr-court-card p-4 rounded-xl border bg-card ${match.id === myCourt ? "rr-your-match" : ""}`}
                                >
                                    <div className="space-y-2">
                                      <div className="flex items-center justify-between gap-2">
                                        <Badge
                                          variant="outline"
                                          className="justify-center text-sm font-bold"
                                        >
                                          Court {match.court_no}{match.id === myCourt && " · You"}
                                        </Badge>
                                        <span className="text-xs font-semibold text-muted-foreground">
                                            {scheduleMatchLabel(match, roundNo, event.current_round || 1, event.voided ? "voided" : event.status)}
                                        </span>
                                      </div>

                                      <div className={`flex items-center gap-2 rounded-lg px-2.5 py-2 ${teamAWon ? "bg-primary/10 border border-primary/25" : "bg-muted/40"}`}>
                                        <TeamNamesStack
                                          className="flex-1"
                                          isWinner={teamAWon}
                                          player1={seatName(match, 'a1')}
                                          player2={seatName(match, 'a2')}
                                        />
                                        <span className={`text-lg font-mono font-bold tabular-nums flex-shrink-0 ${teamAWon ? "text-primary" : "text-muted-foreground"}`}>
                                          {teamAScore ?? "–"}
                                        </span>
                                      </div>

                                      <div className={`flex items-center gap-2 rounded-lg px-2.5 py-2 ${teamBWon ? "bg-primary/10 border border-primary/25" : "bg-muted/40"}`}>
                                        <TeamNamesStack
                                          className="flex-1"
                                          isWinner={teamBWon}
                                          player1={seatName(match, 'b1')}
                                          player2={seatName(match, 'b2')}
                                        />
                                        <span className={`text-lg font-mono font-bold tabular-nums flex-shrink-0 ${teamBWon ? "text-primary" : "text-muted-foreground"}`}>
                                          {teamBScore ?? "–"}
                                        </span>
                                      </div>
                                    </div>
                                </motion.div>
                              );
                            })}
                          </div>
                          <RestingPlayers matches={matches} seatName={seatName} />
                      </div>
                    );
                  }}
                </ScheduleRoundCarousel>
              )}
            </TabsContent>

            <TabsContent value="players">
              <EventRoster players={players} standings={standings} myIds={myIds} searchTerm={playerSearch} onSearchTermChange={setPlayerSearch} />
            </TabsContent>
            <TabsContent value="standings">
              <EventStandings rows={standings} completed={event.status === 'completed'} voided={event.voided || event.status === 'voided'} myIds={myIds} />
            </TabsContent>
          </Tabs>
        </div>
      </main>
    </div>
    </MotionConfig>
  );
}
