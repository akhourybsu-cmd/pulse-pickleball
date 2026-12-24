import { useState, useEffect, useRef } from "react";
import { getErrorMessage } from "@/lib/getErrorMessage";
import { RoundRobinButton as Button } from "@/components/round-robin/RoundRobinButton";
import {
  Dialog,
  DialogContent,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Edit3, Trash2, Ban, AlertTriangle, ChevronRight, ChevronLeft, ShieldCheck, ClipboardList } from "lucide-react";
import { PremiumDialogHeader } from "./PremiumDialogHeader";
import { MatchTeamLine } from "./MatchTeamLine";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface ScheduleMatch {
  id: string;
  round_no: number;
  court_no: number;
  a1_player_id: string | null;
  a2_player_id: string | null;
  b1_player_id: string | null;
  b2_player_id: string | null;
  a1_guest_id?: string | null;
  a2_guest_id?: string | null;
  b1_guest_id?: string | null;
  b2_guest_id?: string | null;
  is_bye: boolean;
  abandoned?: boolean;
  voided_at?: string | null;
  superseded_by_schedule_id?: string | null;
  team1_score: number | null;
  team2_score: number | null;
  match_id: string | null;
}

interface ScoreManagementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  schedule: ScheduleMatch[];
  isAdmin: boolean;
  currentRound?: number;
  initialRound?: number;
  eventStatus?: "draft" | "live" | "completed" | "voided";
  ratingEligible: boolean;
  getPlayerName: (playerId: string | null) => string;
  onEditScore: (matchId: string, team1Score: number, team2Score: number) => Promise<void>;
  onVoidMatch: (matchId: string) => Promise<void>;
  onDeleteMatch: (matchId: string) => Promise<void>;
}

type ActionMode = 'enter' | 'edit' | 'void' | 'delete' | null;

export function ScoreManagementDialog({
  open,
  onOpenChange,
  schedule,
  currentRound,
  initialRound,
  isAdmin,
  eventStatus = "live",
  getPlayerName,
  onEditScore,
  onVoidMatch,
  onDeleteMatch,
}: ScoreManagementDialogProps) {
  const [mode, setMode] = useState<ActionMode>(null);
  const [selectedRound, setSelectedRound] = useState(initialRound ?? 1);
  const wasOpen = useRef(false);
  const [selectedMatch, setSelectedMatch] = useState<string>("");
  const [team1Score, setTeam1Score] = useState<number | "">("");
  const [team2Score, setTeam2Score] = useState<number | "">("");
  const [loading, setLoading] = useState(false);
  const savingRef = useRef(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const invalidScore = team1Score === "" || team2Score === "" || ![team1Score, team2Score].every(value => Number.isInteger(value) && value >= 0 && value <= 99) || Math.abs(team1Score - team2Score) < 2;
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);

  const availableMatches = schedule.filter(s => !s.abandoned && !s.voided_at && !s.superseded_by_schedule_id &&
    (eventStatus !== "live" || currentRound == null || s.round_no <= currentRound));
  const scoredMatches = availableMatches.filter(s =>
    !s.is_bye && (s.team1_score !== null || s.team2_score !== null)
  );

  const allMatches = eventStatus === "draft" || eventStatus === "voided" ? []
    : availableMatches.filter(s => !s.is_bye && (eventStatus !== "completed" || (s.team1_score !== null && s.team2_score !== null)));

  const roundsWithScores = Array.from(
    new Set(scoredMatches.map(m => m.round_no))
  ).sort((a, b) => a - b);

  const allRounds = Array.from(
    new Set(allMatches.map(m => m.round_no))
  ).sort((a, b) => a - b);

  const showingAllMatches = mode === null || mode === 'enter';
  const selectableRounds = (showingAllMatches ? allRounds : roundsWithScores).join(',');
  useEffect(() => {
    const opening = open && !wasOpen.current;
    wasOpen.current = open;
    if (!open || savingRef.current) return;
    const rounds = selectableRounds.split(',').filter(Boolean).map(Number);
    if (rounds.length && (opening || !rounds.includes(selectedRound))) {
      const preferred = initialRound ?? selectedRound;
      setSelectedRound(rounds.includes(preferred) ? preferred : rounds[0]);
      setSelectedMatch('');
    }
  }, [open, selectableRounds, selectedRound, initialRound]);
  const roundMatches = (showingAllMatches ? allMatches : scoredMatches).filter(m => m.round_no === selectedRound);
  const selectedMatchData = roundMatches.find(m => m.id === selectedMatch);

  const selectedId = selectedMatchData?.id;
  const savedTeam1 = selectedMatchData?.team1_score;
  const savedTeam2 = selectedMatchData?.team2_score;
  useEffect(() => {
    if (selectedId) {
      setTeam1Score(savedTeam1 ?? "");
      setTeam2Score(savedTeam2 ?? "");
    }
  }, [selectedId, savedTeam1, savedTeam2]);

  const handleEditScore = async () => {
    if (!selectedMatchData || team1Score === "" || team2Score === "" || invalidScore || savingRef.current) return;
    setSaveError(null);
    
    savingRef.current = true;
    setLoading(true);
    try {
      await onEditScore(selectedMatch, team1Score, team2Score);
      resetForm();
    } catch (error) {
      setSaveError(`Score was not saved. ${getErrorMessage(error, "Review your entry and try again.")}`);
    } finally {
      savingRef.current = false;
      setLoading(false);
    }
  };

  const handleVoidMatch = async () => {
    if (!selectedMatchData || savingRef.current) return;
    setSaveError(null);
    
    savingRef.current = true;
    setLoading(true);
    try {
      await onVoidMatch(selectedMatch);
      resetForm();
      setConfirmDialogOpen(false);
    } catch (error) {
      setSaveError(getErrorMessage(error, "The correction was not saved. Please retry."));
    } finally {
      savingRef.current = false;
      setLoading(false);
    }
  };

  const handleDeleteMatch = async () => {
    if (!selectedMatchData || savingRef.current) return;
    setSaveError(null);
    
    savingRef.current = true;
    setLoading(true);
    try {
      await onDeleteMatch(selectedMatch);
      resetForm();
      setConfirmDialogOpen(false);
    } catch (error) {
      setSaveError(getErrorMessage(error, "The correction was not saved. Please retry."));
    } finally {
      savingRef.current = false;
      setLoading(false);
    }
  };

  const resetForm = () => {
    setSaveError(null);
    setMode(null);
    setSelectedMatch("");
    setTeam1Score("");
    setTeam2Score("");
  };

  const handleClose = () => {
    if (savingRef.current) return;
    setConfirmDialogOpen(false);
    resetForm();
    onOpenChange(false);
  };

  const hasScoreChanged = selectedMatchData && (
    team1Score !== selectedMatchData.team1_score ||
    team2Score !== selectedMatchData.team2_score
  );

  return (
    <>
      <Dialog open={open} onOpenChange={next => { if (!next) handleClose(); }}>
        <DialogContent className="rr-event-modal max-w-[calc(100vw-24px)] sm:max-w-[760px] max-h-[90dvh] overflow-y-auto">
          <PremiumDialogHeader
            icon={ClipboardList}
            title="Score corrections"
            description="Edit a reported score, void a result, or delete a match record."
          />

          <fieldset disabled={loading} className="space-y-4 py-4">
            {allMatches.length === 0 ? (
              <Alert>
                <AlertTriangle className="w-4 h-4" />
                <AlertDescription>
                  No matches available for score corrections.
                </AlertDescription>
              </Alert>
            ) : (
              <>
                {/* Round Selector */}
                <div className="space-y-2">
                  <Label>Select Round</Label>
                  <Select 
                    value={selectedRound.toString()} 
                    onValueChange={(v) => {
                      setSelectedRound(parseInt(v));
                      resetForm();
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(showingAllMatches ? allRounds : roundsWithScores).map(round => (
                        <SelectItem key={round} value={round.toString()}>
                          Round {round}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {!mode && roundMatches.length > 0 ? (
                  <div className="space-y-4">
                    {/* Action cards — consistent visual language with PlayerManagementDialog. */}
                    <div className="space-y-2">
                      {[
                        {
                          id: 'enter' as const,
                          icon: Edit3,
                          title: 'Enter Scores',
                          description: 'Save results for playable matches in this round',
                          tone: 'default' as const,
                          show: eventStatus === "live",
                        },
                        {
                          id: 'edit' as const,
                          icon: Edit3,
                          title: 'Edit Score',
                          description: 'Update an existing score and recalculate standings',
                          tone: 'default' as const,
                          show: scoredMatches.some(match => match.round_no === selectedRound),
                        },
                        {
                          id: 'void' as const,
                          icon: Ban,
                          title: 'Void Match',
                          description: 'Keep the record but remove from standings and ratings',
                          tone: 'warning' as const,
                          show: scoredMatches.some(match => match.round_no === selectedRound),
                        },
                        {
                          id: 'delete' as const,
                          icon: Trash2,
                          title: 'Delete Match (Admin)',
                          description: 'Permanently remove the match record',
                          tone: 'destructive' as const,
                          show: isAdmin,
                        },
                      ].filter((a) => a.show).map((action) => {
                        const Icon = action.icon;
                        const isDestructive = action.tone === 'destructive';
                        const isWarning = action.tone === 'warning';
                        // Tonal coding: destructive = red border + red tile; warning =
                        // amber tile only (the action is reversible — voided matches
                        // can still be reviewed); default = primary tile.
                        const wrapperTone = isDestructive
                          ? 'border-destructive/25 hover:border-destructive/50 hover:bg-destructive/5'
                          : 'border-border hover:border-primary/40 hover:bg-muted/30';
                        const tileTone = isDestructive
                          ? 'bg-destructive/10 text-destructive'
                          : isWarning
                            ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                            : 'bg-primary/10 text-primary';
                        return (
                          <button
                            key={action.id}
                            type="button"
                            onClick={() => setMode(action.id)}
                            className={`w-full flex items-center gap-3 p-3 rounded-xl border bg-card pulse-press text-left ${wrapperTone}`}
                          >
                            <div className={`h-10 w-10 rounded-lg flex items-center justify-center flex-shrink-0 ${tileTone}`}>
                              <Icon className="h-5 w-5" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className={`font-semibold text-sm ${isDestructive ? 'text-destructive' : ''}`}>{action.title}</div>
                              <div className="text-xs text-muted-foreground mt-0.5">{action.description}</div>
                            </div>
                            <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                          </button>
                        );
                      })}
                    </div>

                    {/* Round preview — match cards with court + score + teams. */}
                    <div className="pt-3 border-t border-border/60">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                        Matches in Round {selectedRound}
                      </p>
                      <div className="space-y-2">
                        {roundMatches.map((match) => {
                          const hasScore = match.team1_score !== null && match.team2_score !== null;
                          const aWon = hasScore && (match.team1_score ?? 0) > (match.team2_score ?? 0);
                          const bWon = hasScore && (match.team2_score ?? 0) > (match.team1_score ?? 0);
                          return (
                            <div key={match.id} className="p-3 rounded-xl bg-muted/40 text-sm space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-mono font-semibold text-muted-foreground">
                                  COURT {match.court_no}
                                </span>
                                {hasScore ? (
                                  <span className="text-base font-bold tabular-nums text-primary">
                                    {match.team1_score}–{match.team2_score}
                                  </span>
                                ) : (
                                  <span className="text-xs text-muted-foreground">No score</span>
                                )}
                              </div>
                              <div className="space-y-1">
                                <MatchTeamLine
                                  label="A"
                                  player1={getPlayerName(match.a1_player_id ?? match.a1_guest_id)}
                                  player2={getPlayerName(match.a2_player_id ?? match.a2_guest_id)}
                                  isWinner={aWon}
                                  isLoser={bWon}
                                />
                                <MatchTeamLine
                                  label="B"
                                  player1={getPlayerName(match.b1_player_id ?? match.b1_guest_id)}
                                  player2={getPlayerName(match.b2_player_id ?? match.b2_guest_id)}
                                  isWinner={bWon}
                                  isLoser={aWon}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : mode === 'enter' ? (
                  <div className="space-y-4">
                    <Alert>
                      <Edit3 className="w-4 h-4" />
                      <AlertDescription>
                        Enter scores for unscored matches or update existing scores. Host-confirmed results update standings, player totals and applicable ratings immediately.
                      </AlertDescription>
                    </Alert>

                    <div className="space-y-2">
                      <Label>Select Match</Label>
                      <Select value={selectedMatch} onValueChange={setSelectedMatch}>
                        <SelectTrigger>
                          <SelectValue placeholder="Choose a match..." />
                        </SelectTrigger>
                        <SelectContent>
                          {roundMatches.map(match => (
                            <SelectItem key={match.id} value={match.id}>
                              Court {match.court_no}: {getPlayerName(match.a1_player_id ?? match.a1_guest_id)} & {getPlayerName(match.a2_player_id ?? match.a2_guest_id)} vs {getPlayerName(match.b1_player_id ?? match.b1_guest_id)} & {getPlayerName(match.b2_player_id ?? match.b2_guest_id)}
                              {match.team1_score !== null && match.team2_score !== null && ` (${match.team1_score}-${match.team2_score})`}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {selectedMatchData && (
                      <>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="rounded-xl border border-border bg-card p-3 space-y-2">
                            <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Team A</Label>
                            <Input
                              type="number"
                              inputMode="numeric"
                              min="0"
                              max="99"
                              aria-label="Team A score"
                              placeholder="—"
                              value={team1Score}
                              onChange={e => setTeam1Score(e.target.value === "" ? "" : Number(e.target.value))}
                              className="h-12 text-2xl text-center font-bold tabular-nums focus-visible:ring-2 focus-visible:ring-primary"
                            />
                            <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                              {getPlayerName(selectedMatchData.a1_player_id ?? selectedMatchData.a1_guest_id)} &amp; {getPlayerName(selectedMatchData.a2_player_id ?? selectedMatchData.a2_guest_id)}
                            </p>
                          </div>
                          <div className="rounded-xl border border-border bg-card p-3 space-y-2">
                            <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Team B</Label>
                            <Input
                              type="number"
                              inputMode="numeric"
                              min="0"
                              max="99"
                              aria-label="Team B score"
                              placeholder="—"
                              value={team2Score}
                              onChange={e => setTeam2Score(e.target.value === "" ? "" : Number(e.target.value))}
                              className="h-12 text-2xl text-center font-bold tabular-nums focus-visible:ring-2 focus-visible:ring-primary"
                            />
                            <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                              {getPlayerName(selectedMatchData.b1_player_id ?? selectedMatchData.b1_guest_id)} &amp; {getPlayerName(selectedMatchData.b2_player_id ?? selectedMatchData.b2_guest_id)}
                            </p>
                          </div>
                        </div>

                        {invalidScore && (
                          <Alert variant="destructive">
                            <AlertTriangle className="w-4 h-4" />
                            <AlertDescription>
                              Use whole-number scores from 0 to 99, with a winning margin of at least 2.
                            </AlertDescription>
                          </Alert>
                        )}

                        {hasScoreChanged && (
                          <Alert>
                            <ShieldCheck className="w-4 h-4" />
                            <AlertDescription>
                              <strong>Host-confirmed result:</strong> Saving updates match history and player totals immediately.
                            </AlertDescription>
                          </Alert>
                        )}
                      </>
                    )}
                  </div>
                ) : mode === 'edit' ? (
                  <div className="space-y-4">
                    <Alert>
                      <Edit3 className="w-4 h-4" />
                      <AlertDescription>
                        Editing a score recalculates standings. Ranked results also update ratings using the rules saved with that match.
                      </AlertDescription>
                    </Alert>

                    <div className="space-y-2">
                      <Label>Select Match</Label>
                      <Select value={selectedMatch} onValueChange={setSelectedMatch}>
                        <SelectTrigger>
                          <SelectValue placeholder="Choose a match..." />
                        </SelectTrigger>
                        <SelectContent>
                          {roundMatches.map(match => (
                            <SelectItem key={match.id} value={match.id}>
                              Court {match.court_no}: {getPlayerName(match.a1_player_id ?? match.a1_guest_id)} & {getPlayerName(match.a2_player_id ?? match.a2_guest_id)} vs {getPlayerName(match.b1_player_id ?? match.b1_guest_id)} & {getPlayerName(match.b2_player_id ?? match.b2_guest_id)} ({match.team1_score}-{match.team2_score})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {selectedMatchData && (
                      <>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="rounded-xl border border-border bg-card p-3 space-y-2">
                            <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Team A</Label>
                            <Input
                              type="number"
                              inputMode="numeric"
                              min="0"
                              max="99"
                              aria-label="Team A score"
                              placeholder="—"
                              value={team1Score}
                              onChange={e => setTeam1Score(e.target.value === "" ? "" : Number(e.target.value))}
                              className="h-12 text-2xl text-center font-bold tabular-nums focus-visible:ring-2 focus-visible:ring-primary"
                            />
                            <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                              {getPlayerName(selectedMatchData.a1_player_id ?? selectedMatchData.a1_guest_id)} &amp; {getPlayerName(selectedMatchData.a2_player_id ?? selectedMatchData.a2_guest_id)}
                            </p>
                          </div>
                          <div className="rounded-xl border border-border bg-card p-3 space-y-2">
                            <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Team B</Label>
                            <Input
                              type="number"
                              inputMode="numeric"
                              min="0"
                              max="99"
                              aria-label="Team B score"
                              placeholder="—"
                              value={team2Score}
                              onChange={e => setTeam2Score(e.target.value === "" ? "" : Number(e.target.value))}
                              className="h-12 text-2xl text-center font-bold tabular-nums focus-visible:ring-2 focus-visible:ring-primary"
                            />
                            <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                              {getPlayerName(selectedMatchData.b1_player_id ?? selectedMatchData.b1_guest_id)} &amp; {getPlayerName(selectedMatchData.b2_player_id ?? selectedMatchData.b2_guest_id)}
                            </p>
                          </div>
                        </div>

                        {invalidScore && (
                          <Alert variant="destructive">
                            <AlertTriangle className="w-4 h-4" />
                            <AlertDescription>
                              Use whole-number scores from 0 to 99, with a winning margin of at least 2.
                            </AlertDescription>
                          </Alert>
                        )}

                        {hasScoreChanged && (
                          <Alert>
                            <ShieldCheck className="w-4 h-4" />
                            <AlertDescription>
                              <strong>Host-confirmed result:</strong> Saving updates match history and player totals immediately.
                            </AlertDescription>
                          </Alert>
                        )}
                      </>
                    )}
                  </div>
                ) : mode === 'void' ? (
                  <div className="space-y-4">
                    <Alert variant="destructive">
                      <Ban className="w-4 h-4" />
                      <AlertDescription>
                        Voiding preserves the result in match history and marks the court resolved. It no longer counts toward standings, player totals or ratings.
                      </AlertDescription>
                    </Alert>

                    <div className="space-y-2">
                      <Label>Select Match to Void</Label>
                      <Select value={selectedMatch} onValueChange={setSelectedMatch}>
                        <SelectTrigger>
                          <SelectValue placeholder="Choose a match..." />
                        </SelectTrigger>
                        <SelectContent>
                          {roundMatches.map(match => (
                            <SelectItem key={match.id} value={match.id}>
                              Court {match.court_no}: {getPlayerName(match.a1_player_id ?? match.a1_guest_id)} & {getPlayerName(match.a2_player_id ?? match.a2_guest_id)} vs {getPlayerName(match.b1_player_id ?? match.b1_guest_id)} & {getPlayerName(match.b2_player_id ?? match.b2_guest_id)} ({match.team1_score}-{match.team2_score})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ) : mode === 'delete' ? (
                  <div className="space-y-4">
                    <Alert variant="destructive">
                      <Trash2 className="w-4 h-4" />
                      <AlertDescription>
                        <strong>Admin Only:</strong> Permanently delete this match record. The court stays resolved in the schedule; its result no longer counts toward totals or ratings. This action cannot be undone.
                      </AlertDescription>
                    </Alert>

                    <div className="space-y-2">
                      <Label>Select Match to Delete</Label>
                      <Select value={selectedMatch} onValueChange={setSelectedMatch}>
                        <SelectTrigger>
                          <SelectValue placeholder="Choose a match..." />
                        </SelectTrigger>
                        <SelectContent>
                          {roundMatches.map(match => (
                            <SelectItem key={match.id} value={match.id}>
                              Court {match.court_no}: {getPlayerName(match.a1_player_id ?? match.a1_guest_id)} & {getPlayerName(match.a2_player_id ?? match.a2_guest_id)} vs {getPlayerName(match.b1_player_id ?? match.b1_guest_id)} & {getPlayerName(match.b2_player_id ?? match.b2_guest_id)} ({match.team1_score}-{match.team2_score})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </fieldset>

          {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
          <DialogFooter className="gap-2 sm:gap-2">
            {mode && (
              <Button
                variant="ghost"
                onClick={resetForm}
                disabled={loading}
                className="mr-auto text-muted-foreground hover:text-foreground"
              >
                <ChevronLeft className="h-4 w-4 mr-1" />
                Back
              </Button>
            )}
            <Button variant="outline" onClick={handleClose} disabled={loading}>
              Cancel
            </Button>
            {mode === 'enter' && (
              <Button
                onClick={handleEditScore}
                busy={loading}
                disabled={!selectedMatch || invalidScore || loading}
                className="gap-1.5"
              >
                <Edit3 className="h-4 w-4" />
                {loading ? "Saving…" : "Save Score"}
              </Button>
            )}
            {mode === 'edit' && (
              <Button
                onClick={handleEditScore}
                busy={loading}
                disabled={!selectedMatch || invalidScore || !hasScoreChanged || loading}
                className="gap-1.5"
              >
                <Edit3 className="h-4 w-4" />
                {loading ? "Saving…" : "Update Score"}
              </Button>
            )}
            {mode === 'void' && (
              <Button
                variant="destructive"
                onClick={() => setConfirmDialogOpen(true)}
                disabled={!selectedMatch || loading}
                className="gap-1.5"
              >
                <Ban className="h-4 w-4" />
                Void Match
              </Button>
            )}
            {mode === 'delete' && (
              <Button
                variant="destructive"
                onClick={() => setConfirmDialogOpen(true)}
                disabled={!selectedMatch || loading}
                className="gap-1.5"
              >
                <Trash2 className="h-4 w-4" />
                Delete Match
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDialogOpen} onOpenChange={next => { if (!savingRef.current) setConfirmDialogOpen(next); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {mode === 'void' ? 'Void Match?' : 'Delete Match?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {mode === 'void' ? (
                <>
                  This will mark the match as voided. The match will remain visible with a "Voided" badge, 
                  but will be excluded from standings and ratings calculations.
                </>
              ) : (
                <>
                  <strong>This action cannot be undone.</strong> The match record will be permanently deleted 
                  from match history. The court stays resolved, and totals and ratings are updated.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loading}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={loading}
              onClick={e => { e.preventDefault(); void (mode === "void" ? handleVoidMatch() : handleDeleteMatch()); }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {loading ? "Processing..." : mode === 'void' ? 'Void Match' : 'Delete Match'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
