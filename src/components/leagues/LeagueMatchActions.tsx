import { useId, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ActionButton } from "@/components/leagues/ActionButton";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Check, X, Pencil, ShieldAlert, Info, Flag,
} from "lucide-react";
import type { LeagueMatch, LeagueTeam } from "@/lib/leagues/types";
import { haptic } from "@/lib/haptics";
import { parseWholeNumber, validateScorePair } from '@/lib/leagues/operations';
import { leagueErrorMessage } from '@/lib/leagues/data';
import { withAuthDeadline } from '@/lib/authDeadline';

/**
 * Per-match action bar shown to a participant on the player league
 * detail page. Buttons vary by match status:
 *
 *   scheduled / in_progress → "Enter score"
 *   score_submitted (I didn't submit + haven't confirmed) → "Confirm" + "Dispute"
 *   score_submitted (I already confirmed or submitted) → subtle "waiting" note
 *   verified                → "Verified" pill (read-only)
 *   disputed                → "Disputed" pill + admin-resolves note
 *   canceled / forfeit      → nothing rendered
 *
 * `currentUserId` and `isParticipant` come from the parent so the
 * component doesn't need its own auth call.
 */
/**
 * Fire-and-forget nudge so a ladder can move on without the organizer. Safe
 * to call by anyone and idempotent server-side — it only advances a batch
 * that's genuinely complete and tie-free. No-op for non-ladder seasons
 * (ladderSeasonId undefined).
 */
async function nudgeLadderAdvance(ladderSeasonId?: string) {
  if (!ladderSeasonId) return;
  try {
    await supabase.functions.invoke("ladder-advance", {
      body: { season_id: ladderSeasonId },
    });
  } catch { /* best-effort; the organizer view / schedule will catch up */ }
}

export function LeagueMatchActions({
  match, teamsById, currentUserId, isParticipant, onChanged,
  sideALabel, sideBLabel, ladderSeasonId,
}: {
  match: LeagueMatch;
  teamsById: Record<string, LeagueTeam>;
  currentUserId: string;
  isParticipant: boolean;
  onChanged: () => void | Promise<void>;
  /** Individual-league side labels (e.g. ladder pairs). Fall back to team
   *  names when not supplied. */
  sideALabel?: string;
  sideBLabel?: string;
  /** When set, this match belongs to a ladder season; after a score is
   *  submitted/confirmed we nudge auto-advance so play continues without
   *  the organizer. */
  ladderSeasonId?: string;
}) {
  const [scoreOpen, setScoreOpen] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);

  // Read-only bystanders: we don't render actions but we DO render
  // a small verified/disputed pill so the state is visible.
  if (!isParticipant) {
    return <StatusPill match={match} />;
  }

  const iSubmitted = match.score_submitted_by === currentUserId;
  const iConfirmed = match.verified_by?.includes(currentUserId) ?? false;

  if (match.status === "verified") {
    return (
      <div className="text-[11px] font-semibold text-emerald-600 inline-flex items-center gap-1">
        <Check className="w-3.5 h-3.5" />
        Verified
      </div>
    );
  }

  if (match.status === "disputed") {
    return (
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold text-destructive inline-flex items-center gap-1">
          <ShieldAlert className="w-3.5 h-3.5" />
          Disputed — admin will resolve
        </div>
        {match.dispute_reason && (
          <div className="text-[11px] text-muted-foreground pl-4 italic">
            "{match.dispute_reason}"
          </div>
        )}
      </div>
    );
  }

  if (match.status === "canceled") return null;
  if (match.status === "forfeit") {
    const winnerName = match.forfeit_winner_team_id
      ? teamsById[match.forfeit_winner_team_id]?.name ?? null
      : null;
    return (
      <div className="text-[11px] font-semibold text-amber-600 inline-flex items-center gap-1">
        <Flag className="w-3.5 h-3.5" />
        Forfeit{winnerName ? ` — ${winnerName} wins` : ""}
      </div>
    );
  }

  return (
    <div className="play-controls flex items-center gap-2 flex-wrap">
      {match.status === "score_submitted" ? (
        iConfirmed ? (
          <div className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
            <Info className="w-3 h-3" />
            Waiting on another player to confirm
          </div>
        ) : (
          <>
            <ActionButton
              size="sm" className="play-action h-11 rounded-xl text-sm"
              onClickAsync={async () => {
                try {
                  const { error } = await withAuthDeadline((signal) => supabase
                    .rpc("confirm_league_match_score" as never, { p_match_id: match.id, p_team_a_score: match.team_a_score, p_team_b_score: match.team_b_score } as never)
                    .abortSignal(signal));
                  if (error) throw error;
                } catch (error) {
                  toast.error(leagueErrorMessage(error));
                  await onChanged();
                  return false;
                }
                toast.success("Score confirmed");
                haptic("success");
                await nudgeLadderAdvance(ladderSeasonId);
                await onChanged();
              }}
            >
              <Check className="w-3.5 h-3.5 mr-1" />
              Confirm
            </ActionButton>
            <ActionButton
              size="sm" variant="ghost"
              className="h-11 rounded-xl text-xs text-muted-foreground hover:text-destructive"
              onClick={() => setDisputeOpen(true)}
            >
              <X className="w-3.5 h-3.5 mr-1" />
              Dispute
            </ActionButton>
          </>
        )
      ) : null}

      {/* Enter/re-enter score. Always available to participants when
          the match isn't yet verified/canceled/forfeit. */}
      <ActionButton
        size="sm"
        variant={match.status === "score_submitted" ? "ghost" : "default"}
        className={match.status === "score_submitted" ? "h-11 rounded-xl text-xs" : "play-action h-11 rounded-xl text-sm"}
        onClick={() => setScoreOpen(true)}
      >
        <Pencil className="w-3.5 h-3.5 mr-1" />
        {match.status === "score_submitted"
          ? iSubmitted ? "Edit score" : "Fix score"
          : "Enter score"}
      </ActionButton>

      {scoreOpen && <SubmitScoreDialog
        open={scoreOpen}
        onOpenChange={setScoreOpen}
        match={match}
        teamsById={teamsById}
        sideALabel={sideALabel}
        sideBLabel={sideBLabel}
        ladderSeasonId={ladderSeasonId}
        onSubmitted={onChanged}
      />}
      {disputeOpen && <DisputeDialog
        open={disputeOpen}
        onOpenChange={setDisputeOpen}
        matchId={match.id}
        onDisputed={onChanged}
      />}
    </div>
  );
}

/* ---------- inner dialogs ---------- */

function SubmitScoreDialog({
  open, onOpenChange, match, teamsById, sideALabel, sideBLabel, ladderSeasonId, onSubmitted,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  match: LeagueMatch;
  teamsById: Record<string, LeagueTeam>;
  sideALabel?: string;
  sideBLabel?: string;
  ladderSeasonId?: string;
  onSubmitted: () => void | Promise<void>;
}) {
  const [aScore, setAScore] = useState<string>(
    match.team_a_score !== null ? String(match.team_a_score) : "",
  );
  const [bScore, setBScore] = useState<string>(
    match.team_b_score !== null ? String(match.team_b_score) : "",
  );
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const savingRef = useRef(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const fieldId = useId();

  // Prefer explicit individual labels (ladder pairs); fall back to team names.
  const teamAName =
    sideALabel ?? (match.team_a_id && teamsById[match.team_a_id]?.name) ?? "Side A";
  const teamBName =
    sideBLabel ?? (match.team_b_id && teamsById[match.team_b_id]?.name) ?? "Side B";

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
      const { error } = await withAuthDeadline((signal) => supabase
        .rpc("submit_league_match_score", {
          p_match_id: match.id,
          p_team_a_score: a,
          p_team_b_score: b,
        }).abortSignal(signal));
      if (error) throw error;
    } catch (error) {
      setErrorMessage(leagueErrorMessage(error));
      return;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
    toast.success("Score saved — your match status will update now");
    haptic("success");
    onOpenChange(false);
    await nudgeLadderAdvance(ladderSeasonId);
    await onSubmitted();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!savingRef.current) onOpenChange(next); }}>
      <DialogContent
        className="league-menu w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl sm:max-w-md"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          titleRef.current?.focus({ preventScroll: true });
        }}
      >
        <DialogHeader>
          <DialogTitle ref={titleRef} tabIndex={-1} className="focus:outline-none">Enter score</DialogTitle>
          <DialogDescription>Enter both scores as whole numbers.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" noValidate onSubmit={(event) => { event.preventDefault(); void submit(); }}>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-border/70 bg-muted/30 p-2.5 sm:p-3">
              <Label htmlFor={`${fieldId}-a`} className="text-sm font-semibold leading-snug [overflow-wrap:anywhere]">
                {teamAName}<span className="sr-only"> score</span>
              </Label>
              <Input
                id={`${fieldId}-a`}
                type="number" inputMode="numeric" min={0} step={1} disabled={saving}
                value={aScore}
                onChange={(e) => { setAScore(e.target.value); setErrorMessage(null); }}
                className="h-12 rounded-lg border-border/70 bg-card text-center text-xl font-semibold tabular-nums shadow-none"
              />
            </div>
            <div className="flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-border/70 bg-muted/30 p-2.5 sm:p-3">
              <Label htmlFor={`${fieldId}-b`} className="text-sm font-semibold leading-snug [overflow-wrap:anywhere]">
                {teamBName}<span className="sr-only"> score</span>
              </Label>
              <Input
                id={`${fieldId}-b`}
                type="number" inputMode="numeric" min={0} step={1} disabled={saving}
                value={bScore}
                onChange={(e) => { setBScore(e.target.value); setErrorMessage(null); }}
                className="h-12 rounded-lg border-border/70 bg-card text-center text-xl font-semibold tabular-nums shadow-none"
              />
            </div>
          </div>
          {errorMessage && <p role="alert" className="rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-sm">{errorMessage}</p>}
          <DialogFooter>
            <ActionButton type="submit" loading={saving} className="h-11 w-full rounded-xl font-semibold text-[#1b1d21]">
              Save score
            </ActionButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DisputeDialog({
  open, onOpenChange, matchId, onDisputed,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  matchId: string;
  onDisputed: () => void | Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const savingRef = useRef(false);
  const reasonId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);

  const submit = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setErrorMessage(null);
    try {
      const { error } = await withAuthDeadline((signal) => supabase
        .rpc("dispute_league_match", {
          p_match_id: matchId,
          p_reason: reason.trim() || null,
        }).abortSignal(signal));
      if (error) throw error;
    } catch (error) {
      setErrorMessage(leagueErrorMessage(error));
      return;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
    toast.success("Dispute recorded — an admin will review");
    setReason("");
    onOpenChange(false);
    await onDisputed();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!savingRef.current) onOpenChange(next); }}>
      <DialogContent
        className="league-menu w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl sm:max-w-md"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          titleRef.current?.focus({ preventScroll: true });
        }}
      >
        <DialogHeader>
          <DialogTitle ref={titleRef} tabIndex={-1} className="focus:outline-none">Dispute this score</DialogTitle>
          <DialogDescription>Your league organizer will review the result.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor={reasonId} className="text-sm">What's wrong? (optional)</Label>
            <Textarea
              id={reasonId}
              rows={3}
              value={reason}
              disabled={saving}
              onChange={(e) => { setReason(e.target.value); setErrorMessage(null); }}
              placeholder="Example · Side B scored 9 points."
              className="text-base"
            />
          </div>
          {errorMessage && <p role="alert" className="rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-sm">{errorMessage}</p>}
        </div>
        <DialogFooter className="gap-2 sm:gap-2">
          <ActionButton
            variant="ghost" className="h-11 flex-1 rounded-xl"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </ActionButton>
          <ActionButton
            variant="destructive" className="h-11 flex-1 rounded-xl"
            onClick={submit} loading={saving}
          >
            Submit dispute
          </ActionButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Small badge shown to non-participants who happen to see the match
 * on their league page (e.g., a captain viewing all matches). Just a
 * one-word status hint — no actions.
 */
function StatusPill({ match }: { match: LeagueMatch }) {
  if (match.status === "verified") {
    return (
      <div className="text-[11px] font-semibold text-emerald-600 inline-flex items-center gap-1">
        <Check className="w-3.5 h-3.5" />
        Verified
      </div>
    );
  }
  if (match.status === "disputed") {
    return (
      <div className="text-[11px] font-semibold text-destructive inline-flex items-center gap-1">
        <ShieldAlert className="w-3.5 h-3.5" />
        Disputed
      </div>
    );
  }
  return null;
}
