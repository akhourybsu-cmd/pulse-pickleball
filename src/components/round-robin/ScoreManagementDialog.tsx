import { useState, useEffect, useRef } from "react";
import { courtReviewKey, scoreValidation } from "@/lib/roundRobin/scoreSubmission";
import { hasAssignedPlayers } from "@/lib/roundRobin/scheduleDisplay";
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
import { Edit3, Trash2, Ban, AlertTriangle, ChevronRight, ChevronLeft, ClipboardList } from "lucide-react";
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
  scheduleVersion?: number;
  loadError?: string | null;
  onRefresh?: () => void;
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
  scheduleVersion = 0,
  loadError,
  onRefresh,
  currentRound,
  initialRound,
  isAdmin,
  eventStatus = "live",
  ratingEligible,
  getPlayerName,
  onEditScore,
  onVoidMatch,
  onDeleteMatch,
}: ScoreManagementDialogProps) {
  const [mode, setMode] = useState<ActionMode>(null);
  const [selectedRound, setSelectedRound] = useState(initialRound ?? 1);
  const wasOpen = useRef(false);
  const [selection, setSelection] = useState<{ id: string; key: string } | null>(null);
  const selectedMatch = selection?.id ?? "";
  const [team1Score, setTeam1Score] = useState<number | "">("");
  const [team2Score, setTeam2Score] = useState<number | "">("");
  const [loading, setLoading] = useState(false);
  const savingRef = useRef(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const validation = scoreValidation(team1Score, team2Score);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);

  const allMatches = eventStatus === "draft" || eventStatus === "voided" ? [] : schedule.filter(s =>
    !s.is_bye && !s.abandoned && !s.voided_at && !s.superseded_by_schedule_id &&
    (eventStatus !== "live" || currentRound == null || s.round_no <= currentRound) &&
    (eventStatus !== "completed" || (s.team1_score !== null && s.team2_score !== null)));
  const scoredMatches = allMatches.filter(s => s.team1_score !== null || s.team2_score !== null);
  const unscoredMatches = allMatches.filter(s => !s.match_id && s.team1_score === null && s.team2_score === null && hasAssignedPlayers(s));
  const options = !mode ? allMatches : mode === "enter" ? unscoredMatches : scoredMatches;
  const selectableRounds = Array.from(new Set(options.map(m => m.round_no))).sort((a, b) => a - b);
  const fallbackRound = selectableRounds.includes(initialRound ?? selectedRound) ? (initialRound ?? selectedRound) : selectableRounds[0];
  const roundAvailable = selectableRounds.includes(selectedRound);
  const roundMatches = options.filter(m => m.round_no === selectedRound);
  const selectedMatchData = roundMatches.find(m => m.id === selectedMatch);
  const changed = !!selection && (!selectedMatchData || selection.key !== courtReviewKey(selectedMatchData, scheduleVersion));
  const blocked = changed || !!loadError;
  const hasSavedScore = scoredMatches.some(m => m.round_no === selectedRound);
  const hasScoreChanged = selectedMatchData && (
    team1Score !== selectedMatchData.team1_score || team2Score !== selectedMatchData.team2_score
  );

  useEffect(() => {
    if (blocked) setConfirmDialogOpen(false);
    const opening = open && !wasOpen.current;
    wasOpen.current = open;
    if (!open || savingRef.current || selection) return;
    if (fallbackRound == null) {
      if (mode) setMode(null);
    } else if (opening || !roundAvailable) {
      setSelectedRound(fallbackRound);
    }
  }, [open, fallbackRound, roundAvailable, selection, mode, blocked]);

  // Realtime updates must never silently change what the host is confirming.
  const chooseMatch = (id: string) => {
    const match = roundMatches.find(m => m.id === id);
    if (!match) return;
    setSelection({ id, key: courtReviewKey(match, scheduleVersion) });
    setTeam1Score(match.team1_score ?? "");
    setTeam2Score(match.team2_score ?? "");
    setSaveError(null);
  };

  const handleEditScore = async () => {
    if (blocked || !hasScoreChanged || team1Score === "" || team2Score === "" || !validation.valid || savingRef.current) return;
    setSaveError(null);
    
    savingRef.current = true;
    setLoading(true);
    try {
      await onEditScore(selectedMatch, team1Score, team2Score);
      resetForm();
    } catch (error) {
      setSaveError(`Couldn’t confirm the save. ${getErrorMessage(error, "Review your entry and try again.")}`);
    } finally {
      savingRef.current = false;
      setLoading(false);
    }
  };

  const handleVoidMatch = async () => {
    if (blocked || !selectedMatchData || savingRef.current) return;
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
    if (blocked || !selectedMatchData || savingRef.current) return;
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
    setSelection(null);
    setConfirmDialogOpen(false);
    setTeam1Score("");
    setTeam2Score("");
  };

  const handleClose = () => {
    if (savingRef.current) return;
    setConfirmDialogOpen(false);
    resetForm();
    onOpenChange(false);
  };

  const matchPicker = (
    <div className="space-y-2">
      <Label htmlFor="rr-score-court">Select match</Label>
      <Select value={selectedMatch} onValueChange={chooseMatch}>
        <SelectTrigger id="rr-score-court" className="text-left">
          <SelectValue placeholder="Choose a court" />
        </SelectTrigger>
        <SelectContent className="w-[var(--radix-select-trigger-width)]">
          {roundMatches.map(match => (
            <SelectItem key={match.id} value={match.id} className="py-2 [overflow-wrap:anywhere]">
              <span className="font-semibold">
                Court {match.court_no}
                {mode !== "enter" && ` · ${match.team1_score ?? "–"}–${match.team2_score ?? "–"}`}
              </span>
              {" · "}{getPlayerName(match.a1_player_id ?? match.a1_guest_id)} &amp; {getPlayerName(match.a2_player_id ?? match.a2_guest_id)}
              {" vs "}{getPlayerName(match.b1_player_id ?? match.b1_guest_id)} &amp; {getPlayerName(match.b2_player_id ?? match.b2_guest_id)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <>
      <Dialog open={open} onOpenChange={next => { if (!next) handleClose(); }}>
        <DialogContent className="rr-event-modal max-w-[calc(100vw-24px)] sm:max-w-[760px] max-h-[90dvh] overflow-y-auto">
          <PremiumDialogHeader
            icon={ClipboardList}
            title="Score corrections"
            description={mode === "enter" ? "Check both teams before saving."
              : mode === "edit" ? (ratingEligible ? "Changes update standings, history and eligible ratings." : "Changes update standings and match history.")
              : "Enter a missing score or review a saved result."}
          />

          {loadError && (
            <div role="alert" className="space-y-2">
              <p className="text-sm text-destructive">{loadError}</p>
              {onRefresh && <Button variant="outline" onClick={onRefresh} disabled={loading}>Retry</Button>}
            </div>
          )}
          <fieldset disabled={loading || !!loadError} className="min-w-0 space-y-4">
            {changed && !loading ? (
              <div role="alert" className="space-y-3">
                <p className="text-sm">This court or round changed. Review the latest players and score before continuing.</p>
                <Button onClick={resetForm}>Review latest</Button>
              </div>
            ) : allMatches.length === 0 ? (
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
                  <Label htmlFor="rr-score-round">Select round</Label>
                  <Select 
                    value={selectedRound.toString()} 
                    onValueChange={(v) => {
                      setSelectedRound(parseInt(v));
                      resetForm();
                    }}
                  >
                    <SelectTrigger id="rr-score-round">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {selectableRounds.map(round => (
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
                          description: 'Save a result for a court still awaiting a score',
                          tone: 'default' as const,
                          show: eventStatus === "live" && unscoredMatches.some(m => m.round_no === selectedRound),
                        },
                        {
                          id: 'edit' as const,
                          icon: Edit3,
                          title: 'Edit Score',
                          description: 'Update an existing score and recalculate standings',
                          tone: 'default' as const,
                          show: hasSavedScore,
                        },
                        {
                          id: 'void' as const,
                          icon: Ban,
                          title: 'Void Match',
                          description: 'Keep the record but remove from standings and ratings',
                          tone: 'warning' as const,
                          show: hasSavedScore,
                        },
                        {
                          id: 'delete' as const,
                          icon: Trash2,
                          title: 'Delete Match (Admin)',
                          description: 'Permanently remove the match record',
                          tone: 'destructive' as const,
                          show: isAdmin && hasSavedScore,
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
                ) : mode === 'edit' || mode === 'enter' ? (
                  <div className="space-y-4">
                    {matchPicker}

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
                              onChange={e => { setSaveError(null); setTeam1Score(e.target.value === "" ? "" : Number(e.target.value)); }}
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
                              onChange={e => { setSaveError(null); setTeam2Score(e.target.value === "" ? "" : Number(e.target.value)); }}
                              className="h-12 text-2xl text-center font-bold tabular-nums focus-visible:ring-2 focus-visible:ring-primary"
                            />
                            <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                              {getPlayerName(selectedMatchData.b1_player_id ?? selectedMatchData.b1_guest_id)} &amp; {getPlayerName(selectedMatchData.b2_player_id ?? selectedMatchData.b2_guest_id)}
                            </p>
                          </div>
                        </div>

                        {validation.message && <p role="status" className="rr-score-feedback">{validation.message}</p>}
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

                    {matchPicker}
                  </div>
                ) : mode === 'delete' ? (
                  <div className="space-y-4">
                    <Alert variant="destructive">
                      <Trash2 className="w-4 h-4" />
                      <AlertDescription>
                        <strong>Admin Only:</strong> Permanently delete this match record. The court stays resolved in the schedule; its result no longer counts toward totals or ratings. This action cannot be undone.
                      </AlertDescription>
                    </Alert>

                    {matchPicker}
                  </div>
                ) : null}
              </>
            )}
          </fieldset>

          {saveError && !changed && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
          <DialogFooter className={mode ? "grid grid-cols-2 gap-2 sm:flex" : "gap-2"}>
            {mode && (
              <Button
                variant="ghost"
                onClick={resetForm}
                disabled={loading}
                className="sm:mr-auto text-muted-foreground hover:text-foreground"
              >
                <ChevronLeft className="h-4 w-4 mr-1" />
                Back
              </Button>
            )}
            <Button variant="outline" onClick={handleClose} disabled={loading}>
              Cancel
            </Button>
            {(mode === 'enter' || mode === 'edit') && (
              <Button
                onClick={handleEditScore}
                busy={loading}
                disabled={blocked || !validation.valid || !hasScoreChanged || loading}
                className="col-span-2 row-start-1 gap-1.5"
              >
                <Edit3 className="h-4 w-4" />
                {loading ? "Saving…" : mode === "enter" ? "Save score" : "Update score"}
              </Button>
            )}
            {mode === 'void' && (
              <Button
                variant="destructive"
                onClick={() => setConfirmDialogOpen(true)}
                disabled={blocked || !selectedMatch || loading}
                className="col-span-2 row-start-1 gap-1.5"
              >
                <Ban className="h-4 w-4" />
                Void Match
              </Button>
            )}
            {mode === 'delete' && (
              <Button
                variant="destructive"
                onClick={() => setConfirmDialogOpen(true)}
                disabled={blocked || !selectedMatch || loading}
                className="col-span-2 row-start-1 gap-1.5"
              >
                <Trash2 className="h-4 w-4" />
                Delete Match
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDialogOpen && !blocked} onOpenChange={next => { if (!savingRef.current) setConfirmDialogOpen(next); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {mode === 'void' ? 'Void Match?' : 'Delete Match?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {selectedMatchData && <strong className="block mb-2">Round {selectedRound} · Court {selectedMatchData.court_no} · {selectedMatchData.team1_score}–{selectedMatchData.team2_score}</strong>}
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
              disabled={loading || blocked}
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
