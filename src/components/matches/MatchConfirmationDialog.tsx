import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, MapPin, Trophy } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { confirmMatchScore, type ScoreReview } from "@/lib/confirmMatchScore";
import { formatDateEST } from "@/lib/utils";
import { withAuthDeadline } from "@/lib/authDeadline";

interface ConfirmationProps {
  match: ScoreReview;
  pending: boolean;
  viewerId: string;
  open: boolean;
  onClose: () => void;
  afterClose: () => void;
  onRefresh?: () => void;
  onProblem: () => void;
  problemLabel: string;
}

export function MatchConfirmationDialog({
  match, pending, viewerId, open, onClose, afterClose, onRefresh, onProblem, problemLabel,
}: ConfirmationProps) {
  const client = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const lock = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const mine = match.my_team === 1 ? match.team1_score : match.team2_score;
  const theirs = match.my_team === 1 ? match.team2_score : match.team1_score;
  const teams = [
    { label: "Your team", names: ["You", match.partner_name], score: mine, won: mine > theirs },
    { label: "Opponents", names: [match.opponent1_name, match.opponent2_name], score: theirs, won: theirs > mine },
  ];

  async function confirm() {
    if (!open || lock.current) return;
    lock.current = true;
    setSaving(true);
    setFailed(false);
    try {
      const outcome = await withAuthDeadline(signal => confirmMatchScore(match, viewerId, pending, signal));
      for (const queryKey of [
        ["match-history", viewerId], ["dashboard-recent-results", viewerId],
        ["player-pulse", viewerId], ["player-profile", viewerId],
      ]) void client.invalidateQueries({ queryKey });
      if (!active.current) return;
      if (outcome === "changed") {
        toast.info("This match changed. Check the latest result before confirming.");
      } else {
        toast.success(outcome === "pending" ? "Score confirmed. Waiting for other players." : "Score confirmed");
      }
      onClose();
      onRefresh?.();
    } catch {
      if (active.current) setFailed(true);
    } finally {
      lock.current = false;
      if (active.current) setSaving(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={next => { if (!next && !lock.current) onClose(); }}>
      <AlertDialogContent className="max-w-md gap-3 rounded-3xl p-4 sm:p-5" onCloseAutoFocus={afterClose}>
        <AlertDialogHeader className="min-w-0 space-y-1 text-left">
          <AlertDialogTitle className="font-display text-xl">Confirm this score?</AlertDialogTitle>
          <AlertDialogDescription>
            {formatDateEST(match.match_date, "EEE, MMM d, yyyy")} · {match.is_ranked ? "Ranked" : "Unranked"}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="min-w-0 divide-y divide-white/15 rounded-2xl bg-[var(--pulse-ink)] px-4 text-white">
          {teams.map(team => (
            <div key={team.label} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-white/75">{team.label}</p>
                <p className="mt-1 text-sm font-medium [overflow-wrap:anywhere]">{team.names.filter(Boolean).join(" & ")}</p>
              </div>
              <div className={`flex shrink-0 items-center gap-2 font-display text-4xl font-bold tabular-nums ${team.won ? "text-amber-300" : ""}`}>
                {team.won && <Trophy className="h-4 w-4" aria-label="Winner" />}
                {team.score}
              </div>
            </div>
          ))}
        </div>
        <div className="flex min-w-0 items-start gap-2 text-sm text-muted-foreground">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">{match.court_name}</span>
        </div>
        {failed && <p role="alert" className="text-sm text-destructive">
          We couldn’t verify that your confirmation was saved. Check your connection and try again.
        </p>}
        <AlertDialogFooter className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 sm:space-x-0">
          <AlertDialogCancel disabled={saving} className="mt-0 h-12 rounded-xl">Cancel</AlertDialogCancel>
          <AlertDialogAction className="play-action h-12 gap-1.5 rounded-xl px-2" disabled={saving}
            onClick={event => { event.preventDefault(); void confirm(); }}>
            {saving ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
            {saving ? "Saving…" : failed ? "Try again" : "Confirm score"}
          </AlertDialogAction>
        </AlertDialogFooter>
        <button type="button" className="min-h-11 rounded-xl text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          disabled={saving} onClick={() => { onClose(); onProblem(); }}>
          {problemLabel}
        </button>
      </AlertDialogContent>
    </AlertDialog>
  );
}
