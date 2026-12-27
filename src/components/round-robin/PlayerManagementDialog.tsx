import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { RoundRobinButton as Button } from "@/components/round-robin/RoundRobinButton";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { PlayerPickerSheet, type PickerPlayer } from "./PlayerPickerSheet";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
  Pencil,
  RefreshCw,
  Route,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { resolveRRParticipant, rrParticipantInitials } from "@/lib/roundRobin/resolveParticipant";
import { startPulseActivity } from "@/components/ui/pulse-activity";
import { ModalActions, ResponsiveSettingsModal } from "./ResponsiveSettingsModal";
import type { EventFormat } from "@/lib/roundRobin/scheduleCore";
import { normalizeBinaryGender } from "@/lib/roundRobin/participantGender";
import { roundRobinEditError, substitutionIssue } from "@/lib/roundRobin/editGuidance";
import { useRoundRobinEditReview } from "@/hooks/useRoundRobinEditReview";


interface Player {
  id: string;
  player_id: string | null;
  guest_player_id?: string | null;
  guest_name?: string | null;
  active: boolean;
  registration_status?: string | null;
  joined_at?: string;
  profiles: {
    id: string;
    full_name: string;
    display_name: string | null;
    avatar_url?: string | null;
    gender?: string | null;
  } | null;
  guest_players?: {
    id: string;
    display_name: string | null;
    linked_user_id: string | null;
    gender?: string | null;
    effective_gender?: string | null;
  } | null;
}

interface PlayerManagementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  players: Player[];
  eventStatus: "draft" | "live" | "completed" | "voided";
  currentRound: number | null;
  totalRounds: number;
  hasSchedule: boolean;
  schedule: Parameters<typeof substitutionIssue>[0]["schedule"];
  scheduleVersion: number;
  onRefresh?: () => Promise<number>;
  /** First round the schedule planner can safely rebuild after protected play. */
  firstAdjustableRound: number;
  /** Group this event is linked to (if any) — surfaces the Group tab in the picker. */
  groupId?: string | null;
  /** Restrict picker results when the event has a gender format. */
  genderFilter?: "male" | "female";
  /** Full format controls guest gender requirements, including mixed play. */
  eventFormat: EventFormat;
  /** When true, the event currently counts toward PULSE Ratings — used to warn
   *  the host that adding a guest substitute will drop that eligibility. */
  ratingEligible?: boolean;
  equalGames?: boolean;
  previewAdditions?: (picks: PickerPlayer[], allowBalanced: boolean) => {
    rounds: number;
    games: number;
    equalGames: boolean;
    firstRound?: number;
    note?: string;
  } | null;
  onAddPlayers: (inputs: Array<{
    playerId: string | null;
    guestPlayerId?: string | null;
    guestName?: string;
  }>, allowBalanced?: boolean, expectedVersion?: number) => Promise<number>;
  onMarkInactive: (playerEventId: string, allowBalanced?: boolean, expectedVersion?: number) => Promise<boolean>;
  /**
   * Substitute one roster member for another. The original is identified by
   * its round_robin_players row id (so guests work — they have no player_id),
   * and the replacement can be a registered player OR a guest.
   */
  onSubstitute: (
    originalRosterId: string,
    replacement: { playerId: string | null; guestPlayerId: string | null; guestName?: string },
    scope: 'global' | 'current_future' | number,
    allowBalanced?: boolean,
    expectedVersion?: number,
  ) => Promise<void>;
}

type ActionMode = 'add' | 'remove' | 'substitute' | null;

export function PlayerManagementDialog({
  open,
  onOpenChange,
  players,
  eventStatus,
  currentRound,
  totalRounds,
  hasSchedule,
  schedule,
  scheduleVersion,
  onRefresh,
  firstAdjustableRound,
  groupId,
  genderFilter,
  eventFormat,
  ratingEligible = false,
  equalGames = false,
  onAddPlayers,
  previewAdditions,
  onMarkInactive,
  onSubstitute,
}: PlayerManagementDialogProps) {
  const [mode, setMode] = useState<ActionMode>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<string>("");
  const [addPicks, setAddPicks] = useState<PickerPlayer[]>([]);
  const [substituteOriginal, setSubstituteOriginal] = useState<string>("");
  const [substituteNewPick, setSubstituteNewPick] = useState<PickerPlayer | null>(null);
  const [substituteScope, setSubstituteScope] = useState<'global' | 'current_future' | number>('global');
  const [allowBalanced, setAllowBalanced] = useState(false);
  const [loading, setLoading] = useState(false);
  const savingRef = useRef(false);
  const [confirmingRemoveId, setConfirmingRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const preview = useMemo(() => open && mode === "add" && hasSchedule && addPicks.length
    ? previewAdditions?.(addPicks, allowBalanced) : null,
    [open, mode, hasSchedule, addPicks, allowBalanced, previewAdditions]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const review = useRoundRobinEditReview(open, mode !== null, scheduleVersion, onRefresh);
  const actionBlocked = loading || review.reviewing || review.needsReview || !!saveError;

  const activePlayers = players.filter(p => p.active);
  const inactivePlayers = players.filter(p => !p.active && p.registration_status !== "waitlisted");
  const waitlistedPlayers = players.filter(p => p.registration_status === "waitlisted")
    .sort((a,b) => (a.joined_at ?? "").localeCompare(b.joined_at ?? "") || a.id.localeCompare(b.id));
  const eventLocked = eventStatus === "completed" || eventStatus === "voided";
  const draftOnly = eventStatus === "draft" && !hasSchedule;
  const minimumPlayers = draftOnly ? 0 : 4;
  const adjustmentStart = Math.max(1, Math.floor(firstAdjustableRound));
  const protectedRoundCount = Math.min(totalRounds, Math.max(0, adjustmentStart - 1));
  const adjustableRoundCount = Math.max(0, totalRounds - adjustmentStart + 1);
  const liveCurrentRound = eventStatus === "live" && currentRound != null &&
    currentRound >= 1 && currentRound <= totalRounds
    ? currentRound
    : null;
  const originalSubstitutePlayer = activePlayers.find(
    (player) => player.id === substituteOriginal,
  );
  const substituteGenderFilter = eventFormat === "mixed"
    ? normalizeBinaryGender(
        originalSubstitutePlayer?.profiles?.gender ??
          originalSubstitutePlayer?.guest_players?.effective_gender ??
          originalSubstitutePlayer?.guest_players?.gender,
      ) ?? undefined
    : genderFilter;

  // Keep the chosen scope visible when a round advances. Never silently turn
  // a one-round replacement into a permanent future-roster change.
  const substituteProblem = substitutionIssue({
    schedule, status: eventStatus, currentRound: liveCurrentRound, scope: substituteScope,
    original: originalSubstitutePlayer ? { playerId: originalSubstitutePlayer.player_id, guestPlayerId: originalSubstitutePlayer.guest_player_id } : null,
    replacement: substituteNewPick ? { playerId: substituteNewPick.isGuest ? null : substituteNewPick.id, guestPlayerId: substituteNewPick.isGuest ? substituteNewPick.id : null } : null,
  });
  useEffect(() => {
    if (!open) setSaveError(null);
    if (!open || !mode) setAllowBalanced(false);
  }, [open, mode]);

  const reviewLatest = async () => {
    if (await review.reviewLatest()) {
      setSaveError(null);
      setSubstituteOriginal("");
      setSubstituteNewPick(null);
      setSelectedPlayer("");
      setConfirmingRemoveId(null);
    }
  };

  const handleAddPlayers = async () => {
    if (addPicks.length === 0 || savingRef.current || actionBlocked || eventLocked) return;
    savingRef.current = true;
    setLoading(true);
    const label = addPicks.length === 1
      ? `Adding ${addPicks[0].display_name || addPicks[0].full_name}…`
      : `Adding ${addPicks.length} players…`;
    const pulse = startPulseActivity(label);
    try {
      const addedCount = await onAddPlayers(
        addPicks.map((pick) => ({
          playerId: pick.isGuest ? null : pick.id,
          guestPlayerId: pick.isGuest ? pick.id : null,
          guestName: pick.isGuest ? pick.display_name || pick.full_name : undefined,
        })),
        allowBalanced,
        review.reviewedVersion,
      );
      pulse.done(
        addedCount === 0
          ? "Already on the active roster"
          : addedCount === 1 && addPicks.length === 1
          ? `${addPicks[0].display_name || addPicks[0].full_name} is on the roster`
          : `${addedCount} ${addedCount === 1 ? "player" : "players"} added`,
      );
      setAddPicks([]);
      setMode(null);
    } catch (error) {
      setSaveError(roundRobinEditError(error));
      pulse.fail();
    } finally {
      savingRef.current = false;
      setLoading(false);
    }
  };

  const handleMarkInactive = async () => {
    const targetId = confirmingRemoveId || selectedPlayer;
    if (!targetId || savingRef.current || actionBlocked || eventLocked) return;
    savingRef.current = true;
    setLoading(true);
    setRemovingId(targetId);
    const pulse = startPulseActivity(draftOnly ? "Updating roster…" : "Removing player & rebuilding rounds…");
    try {
      const removed = await onMarkInactive(targetId, allowBalanced, review.reviewedVersion);
      if (!removed) { pulse.done("Removal cancelled"); return; }
      pulse.done("Roster updated");
      setSelectedPlayer("");
      setConfirmingRemoveId(null);
      setMode(null);
    } catch (error) {
      setSaveError(roundRobinEditError(error));
      pulse.fail();
    } finally {
      savingRef.current = false;
      setLoading(false);
      setRemovingId(null);
    }
  };

  const handleSubstitute = async () => {
    if (!originalSubstitutePlayer || !substituteNewPick || savingRef.current || actionBlocked || substituteProblem) return;
    savingRef.current = true;
    setLoading(true);
    const pulse = startPulseActivity("Substituting player…");
    try {
      const replacement = {
        playerId: substituteNewPick.isGuest ? null : substituteNewPick.id,
        guestPlayerId: substituteNewPick.isGuest ? substituteNewPick.id : null,
        guestName: substituteNewPick.isGuest
          ? (substituteNewPick.display_name || substituteNewPick.full_name)
          : undefined,
      };
      await onSubstitute(substituteOriginal, replacement, substituteScope, allowBalanced, review.reviewedVersion);
      pulse.done(
        `${substituteNewPick.display_name || substituteNewPick.full_name} is in`,
      );
      setSubstituteOriginal("");
      setSubstituteNewPick(null);
      setSubstituteScope('global');
      setMode(null);
    } catch (error) {
      setSaveError(roundRobinEditError(error));
      pulse.fail();
    } finally {
      savingRef.current = false;
      setLoading(false);
    }
  };


  const handleClose = () => {
    if (savingRef.current || review.reviewing) return;
    setMode(null);
    setSelectedPlayer("");
    setAddPicks([]);
    setSubstituteOriginal("");
    setSubstituteNewPick(null);
    setSubstituteScope('global');
    setAllowBalanced(false);
    setConfirmingRemoveId(null);
    setSaveError(null);
    onOpenChange(false);
  };

  return (
    <ResponsiveSettingsModal
      open={open}
      busy={loading || review.reviewing}
      busyLabel={review.reviewing ? "Loading latest event…" : mode === 'add' ? "Adding players & updating rounds…" : mode === 'substitute' ? "Substituting player…" : "Updating roster…"}
      onOpenChange={(next) => { if (!next) handleClose(); }}
      title="Manage players"
      description="Handle arrivals, dropouts, and substitutes without losing completed play."
      className="sm:max-w-[680px]"
      footer={
        <ModalActions>
          {mode && (
            <Button
              variant="ghost"
              disabled={loading || review.reviewing}
              onClick={() => {
                if (savingRef.current || review.reviewing) return;
                setMode(null);
                setSelectedPlayer("");
                setAddPicks([]);
                setSubstituteOriginal("");
                setSubstituteNewPick(null);
                setSubstituteScope('global');
              }}
              className="text-muted-foreground hover:text-foreground sm:mr-auto"
            >
              <ChevronLeft className="h-4 w-4 mr-1" />
              Back
            </Button>
          )}
          <Button variant="outline" disabled={loading || review.reviewing} onClick={handleClose}>
            {mode ? "Cancel" : "Close"}
          </Button>
          {mode === 'add' && (
            <Button onClick={handleAddPlayers} disabled={addPicks.length === 0 || actionBlocked || eventLocked} busy={loading} className="gap-1.5">
              <UserPlus className="h-4 w-4" />
              {loading
                ? "Adding…"
                : addPicks.length > 1
                  ? `Add ${addPicks.length} Players`
                  : "Add Player"}
            </Button>
          )}
          {mode === 'remove' && (
            <Button
              variant="outline"
              onClick={() => {
                setConfirmingRemoveId(null);
                setSelectedPlayer("");
              }}
              disabled={!confirmingRemoveId || loading}
              className="gap-1.5"
            >
              Clear selection
            </Button>
          )}
          {mode === 'substitute' && (
            <Button
              onClick={handleSubstitute}
              busy={loading}
              disabled={!originalSubstitutePlayer || !substituteNewPick || actionBlocked || !!substituteProblem}
              className="gap-1.5"
            >
              <Users className="h-4 w-4" />
              {loading ? "Substituting…" : "Substitute Player"}
            </Button>
          )}
        </ModalActions>
      }
    >
        {(saveError || review.needsReview || review.reviewError) && <Alert className="mb-3 border-amber-500/40" role="alert">
          <AlertDescription className="space-y-2 text-sm">
            <p>{review.reviewError || saveError || "The event changed while you were editing. Review the latest roster and select the players again. Your replacement scope stays as chosen."}</p>
            <Button size="sm" variant="outline" busy={review.reviewing} disabled={loading} onClick={reviewLatest}>Review latest</Button>
          </AlertDescription>
        </Alert>}

        {hasSchedule && equalGames && (mode === 'add' || mode === 'remove' || (mode === 'substitute' && typeof substituteScope !== 'number')) && (
          <label className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3 text-sm">
            <input type="checkbox" className="mt-1" checked={allowBalanced} onChange={e => setAllowBalanced(e.target.checked)} disabled={loading} />
            <span><strong>Allow balanced games if equal totals become impossible</strong>
              <span className="mt-1 block text-xs text-muted-foreground">Try equal games first. If the new roster makes that impossible, switch this event to balanced games. Saved scores stay the same.</span>
            </span>
          </label>
        )}
        {!mode ? (
          <div className="relative space-y-4 py-2">
            <div className="grid grid-cols-3 gap-2" aria-label="Roster change safeguards">
              <div className="min-w-0 rounded-xl border border-border/70 bg-card px-2.5 py-3 text-center">
                <Users className="mx-auto h-4 w-4 text-primary" />
                <div className="mt-1.5 text-xl font-bold leading-none tabular-nums">{activePlayers.length}</div>
                <div className="mt-1 text-[10px] font-medium text-muted-foreground">Active players</div>
              </div>
              <div className="min-w-0 rounded-xl border border-border/70 bg-card px-2.5 py-3 text-center">
                <LockKeyhole className="mx-auto h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <div className="mt-1.5 text-xl font-bold leading-none tabular-nums">{protectedRoundCount}</div>
                <div className="mt-1 text-[10px] font-medium text-muted-foreground">Rounds protected</div>
              </div>
              <div className="min-w-0 rounded-xl border border-border/70 bg-card px-2.5 py-3 text-center">
                <Route className="mx-auto h-4 w-4 text-primary" />
                <div className="mt-1.5 text-xl font-bold leading-none tabular-nums">{adjustableRoundCount}</div>
                <div className="mt-1 text-[10px] font-medium text-muted-foreground">Rounds adjustable</div>
              </div>
            </div>

            {/* Action rows — one grouped glass card, accent icon tiles, hints.
                Matches the premium host-controls sheet language. */}
            <div className="rounded-2xl border border-border/70 bg-card/80 backdrop-blur-sm overflow-hidden divide-y divide-border/60 shadow-[0_8px_30px_-16px_hsl(var(--foreground)/0.25)]">
              {[
                {
                  id: 'add' as const,
                  icon: UserPlus,
                  title: 'Add player',
                  description: hasSchedule
                    ? 'Late join — regenerates remaining rounds'
                    : 'Build the roster before generating matchups',
                  disabled: eventLocked,
                  tone: 'neutral' as const,
                },
                {
                  id: 'substitute' as const,
                  icon: Users,
                  title: 'Substitute player',
                  description: draftOnly ? 'Replace someone before scheduling courts' : liveCurrentRound == null
                    ? 'Swap one player for all future rounds'
                    : `Swap globally or for the current live round (${liveCurrentRound})`,
                  disabled: eventLocked || activePlayers.length === 0,
                  tone: 'neutral' as const,
                },
                {
                  id: 'remove' as const,
                  icon: UserMinus,
                  title: 'Remove from roster',
                  description: draftOnly ? 'Edit your lineup before scheduling courts' : activePlayers.length <= 4
                    ? `Minimum 4 active players required (you have ${activePlayers.length})`
                    : 'Excludes player from future rounds; past scores preserved',
                  disabled: eventLocked || activePlayers.length <= minimumPlayers,
                  tone: 'destructive' as const,
                },
              ].map((action) => {
                const Icon = action.icon;
                const isDestructive = action.tone === 'destructive';
                return (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => !action.disabled && setMode(action.id)}
                    disabled={action.disabled}
                    className={cn(
                      "rr-pressable group w-full min-h-[72px] flex items-center gap-3 px-3.5 py-3 text-left active:bg-muted/60 disabled:opacity-45 disabled:cursor-not-allowed",
                      isDestructive ? "bg-destructive/[0.04] hover:bg-destructive/[0.08]" : "hover:bg-muted/40",
                    )}
                  >
                    <div className={cn(
                      "h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0 border",
                      isDestructive
                        ? "bg-destructive/10 text-destructive border-destructive/25"
                        : "bg-primary/10 text-primary border-primary/20",
                    )}>
                      <Icon className="h-[18px] w-[18px]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className={cn(
                        "text-[15px] font-semibold leading-tight tracking-[-0.01em]",
                        isDestructive && "text-destructive",
                      )}>
                        {action.title}
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-muted-foreground leading-snug">
                        {action.description}
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground/60 flex-shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </button>
                );
              })}
            </div>


            {/* Roster — avatar + name rows grouped by active/inactive. */}
            <div className="pt-3 border-t border-border/60">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-semibold">Active roster</span>
                <Badge variant="secondary" className="font-medium">{activePlayers.length}</Badge>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {activePlayers.map((p) => {
                  const resolved = resolveRRParticipant(p);
                  const name = resolved.name;
                  const initials = rrParticipantInitials(resolved);
                  return (
                    <div
                      key={p.id}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-muted/40"
                    >
                      <Avatar className="h-6 w-6">
                        <AvatarImage src={resolved.avatarUrl || undefined} alt="" />
                        <AvatarFallback className="text-[10px] font-semibold bg-primary/15 text-primary">
                          {initials}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm text-foreground truncate">{name}{resolved.isGuest && !resolved.isLinkedGuest ? ' (G)' : ''}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {waitlistedPlayers.length > 0 && <div className="space-y-2 border-t pt-4">
              <div className="flex items-center justify-between"><span className="text-sm font-semibold">Waitlist</span><Badge variant="outline">{waitlistedPlayers.length}</Badge></div>
              <p className="text-xs text-muted-foreground">Waiting players are not included in the playing schedule. Add a player when a place is available.</p>
              {waitlistedPlayers.map((p, index) => <div key={p.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/30 p-3">
                <span className="min-w-0 truncate text-sm">{index+1}. {resolveRRParticipant(p).name}</span>
                <Button size="sm" variant="outline" disabled={actionBlocked || eventLocked || !p.player_id} onClick={() => {
                  if (!p.player_id || savingRef.current || actionBlocked || eventLocked) return;
                  setAddPicks([{ id: p.player_id, full_name: resolveRRParticipant(p).name,
                    display_name: p.profiles?.display_name ?? null, avatar_url: p.profiles?.avatar_url,
                    gender: p.profiles?.gender }]);
                  setMode("add");
                }}>Add to roster</Button>
              </div>)}
            </div>}

            {inactivePlayers.length > 0 && (
              <div className="pt-1">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-muted-foreground">Inactive</span>
                  <Badge variant="outline" className="font-medium">{inactivePlayers.length}</Badge>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {inactivePlayers.map((p) => {
                    const resolved = resolveRRParticipant(p);
                    const name = resolved.name;
                    const initials = rrParticipantInitials(resolved);
                    return (
                      <div
                        key={p.id}
                        className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-muted/20 opacity-60"
                      >
                        <Avatar className="h-6 w-6">
                          <AvatarImage src={resolved.avatarUrl || undefined} alt="" />
                          <AvatarFallback className="text-[10px] font-semibold bg-muted text-muted-foreground">
                            {initials}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-sm text-muted-foreground truncate">{name}{resolved.isGuest && !resolved.isLinkedGuest ? ' (G)' : ''}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : mode === 'add' ? (
          <div className="space-y-4 py-4">
            <Alert>
              <UserPlus className="w-4 h-4" />
              <AlertDescription>
                {hasSchedule
                  ? <>Completed, scored, and live play stays protected. The automatic schedule rebuild begins with Round {adjustmentStart}.</>
                  : <>Add everyone to the roster first. No matchups are created until you choose Generate Schedule.</>}
              </AlertDescription>
            </Alert>

            {hasSchedule && adjustmentStart > 1 && (
              <div className="flex items-start gap-2.5 rounded-xl border border-sky-500/25 bg-sky-500/[0.07] px-3 py-2.5">
                <Route className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  <strong className="font-semibold text-foreground">Late-join fairness is automatic.</strong>{" "}
                  {equalGames ? "Equal games count actual appearances. If that’s impossible, you can allow balanced games above." : "Missed rounds count toward rotation fairness only. Standings use games played."}
                </p>
              </div>
            )}

            <div className="space-y-2">
              <Label>Choose your additions</Label>
              <PlayerPickerSheet
                contentClassName="rr-event-picker"
                mode="multi"
                allowGuest
                selectedPlayers={addPicks}
                onPlayersChange={setAddPicks}
                genderFilter={genderFilter}
                eventFormat={eventFormat}
                groupId={groupId}
                excludePlayerIds={[
                  // Active members only — an inactive row means they dropped
                  // out (removed/substituted) and re-adding them REACTIVATES
                  // that row, so they must stay pickable here.
                  ...players.filter(p => p.active).map(p => p.player_id).filter(Boolean) as string[],
                  ...players.filter(p => p.active).map(p => p.guest_player_id).filter(Boolean) as string[],
                  ...players.map(p => p.guest_players?.linked_user_id).filter(Boolean) as string[],
                ]}
                trigger={
                  <button
                    type="button"
                    className="rr-roster-trigger rr-pressable flex w-full items-center justify-between gap-3 p-4 text-left"
                  >
                    {addPicks.length === 1 ? (
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar className="h-7 w-7">
                          <AvatarImage src={addPicks[0].avatar_url || undefined} alt="" />
                          <AvatarFallback className="text-[10px] bg-primary/15 text-primary">
                            {(addPicks[0].display_name || addPicks[0].full_name)
                              .split(" ").map(s => s[0]).filter(Boolean).slice(0,2).join("").toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-sm font-medium truncate">
                          {addPicks[0].display_name || addPicks[0].full_name}
                        </span>
                        {addPicks[0].isGuest && (
                          <Badge variant="outline" className="text-[10px] uppercase">guest</Badge>
                        )}
                      </div>
                    ) : addPicks.length > 1 ? (
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex -space-x-2">
                          {addPicks.slice(0, 3).map((p) => (
                            <Avatar key={p.id} className="h-7 w-7 border-2 border-background">
                              <AvatarImage src={p.avatar_url || undefined} alt="" />
                              <AvatarFallback className="text-[10px] bg-primary/15 text-primary">
                                {(p.display_name || p.full_name)
                                  .split(" ").map(s => s[0]).filter(Boolean).slice(0,2).join("").toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                          ))}
                        </div>
                        <span className="text-sm font-medium">
                          {addPicks.length} players selected
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <UserPlus className="h-4 w-4" />
                        <span><strong className="block text-sm text-foreground">Select players & guests</strong><span className="mt-1 block text-xs">Friends, your groups, recent players, or someone new</span></span>
                      </div>
                    )}
                    <Pencil className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                  </button>
                }
              />
            </div>

            {ratingEligible && addPicks.some(p => p.isGuest) && (
              <p role="status" className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-sm">
                Adding a guest will turn off PULSE Ratings for this event. Saved games stay in player history.
              </p>
            )}
            {addPicks.length > 0 && (
              <div className="rounded-xl border border-primary/20 bg-primary/[0.055] px-3.5 py-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <span className="tabular-nums">{activePlayers.length}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-primary tabular-nums">{activePlayers.length + addPicks.length} players</span>
                </div>
                <div aria-live="polite" className="mt-2 text-sm">
                  {preview ? <>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 font-medium tabular-nums">
                      <span>{preview.rounds} rounds</span>
                      <span>{preview.games} {preview.equalGames ? "games each" : "game target"}</span>
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      {preview.firstRound
                        ? <>First game in Round {preview.firstRound}. </>
                        : <>Rotation starts in Round {adjustmentStart}. </>}
                      {preview.note ?? (preview.rounds !== totalRounds
                        ? `The event changes from ${totalRounds} to ${preview.rounds} rounds.`
                        : "The total number of rounds stays the same.")}
                    </p>
                  </> : hasSchedule
                    ? <>The host schedule will be checked before saving. Protected courts stay in place.</>
                    : <>Review the courts and game counts when you generate the first schedule.</>}
                </div>
              </div>
            )}
          </div>
        ) : mode === 'remove' ? (
          <div className="space-y-4 py-4">
            <Alert variant="destructive" className="border-destructive/30 bg-destructive/5">
              <UserMinus className="w-4 h-4" />
              <AlertDescription className="font-medium">
                {draftOnly ? "Remove someone from your lineup. You can add them back before generating courts."
                  : <>Saved scores stay in place. Future rounds rebalance from Round {adjustmentStart}. If they’re playing now, you’ll review that court next.</>}
              </AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Label className="text-sm font-semibold">Tap a player to remove</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <AnimatePresence mode="popLayout">
                  {activePlayers.map((p) => {
                    const resolved = resolveRRParticipant(p);
                    const name = resolved.name;
                    const initials = rrParticipantInitials(resolved);
                    const isConfirming = confirmingRemoveId === p.id;
                    const isRemoving = removingId === p.id;

                    return (
                      <motion.div
                        key={p.id}
                        layout
                        initial={{ opacity: 1, scale: 1 }}
                        animate={{
                          backgroundColor: isConfirming
                              ? 'hsl(var(--destructive) / 0.06)'
                              : 'hsl(var(--muted) / 0.4)',
                        }}
                        exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.18 } }}
                        transition={{ duration: 0.18 }}
                        className={cn(
                          "relative flex flex-col gap-2 rounded-xl border p-3",
                          isConfirming
                            ? "border-destructive/40 shadow-sm"
                            : "border-transparent"
                        )}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={resolved.avatarUrl || undefined} alt="" />
                            <AvatarFallback className="text-[11px] font-semibold bg-primary/15 text-primary">
                              {initials}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium truncate">{name}</div>
                            {resolved.isGuest && !resolved.isLinkedGuest && (
                              <Badge variant="outline" className="text-[10px] uppercase w-fit">guest</Badge>
                            )}
                          </div>
                        </div>

                        {isConfirming ? (
                          <div className="flex flex-col gap-2">
                            <p className="text-xs text-destructive font-medium">
                              Remove {name} from {draftOnly ? "the draft roster" : "future rounds"}?
                            </p>
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="min-h-11 flex-1"
                                onClick={() => setConfirmingRemoveId(null)}
                                disabled={isRemoving || review.reviewing}
                              >
                                Cancel
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                className="min-h-11 flex-1 gap-1.5"
                                onClick={handleMarkInactive}
                                busy={isRemoving}
                                disabled={isRemoving || actionBlocked}
                              >
                                {isRemoving ? (
                                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <UserMinus className="h-3.5 w-3.5" />
                                )}
                                {isRemoving ? "Removing…" : "Remove"}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="min-h-11 w-full gap-1.5 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => {
                              setConfirmingRemoveId(p.id);
                              setSelectedPlayer(p.id);
                            }}
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                            Remove from roster
                          </Button>
                        )}
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4 py-4">
            <Alert>
              <Users className="w-4 h-4" />
              <AlertDescription>
                {draftOnly ? "Choose a new player for this spot. Generate your courts when the lineup is ready."
                  : liveCurrentRound == null
                  ? "Swap a player before play starts. One-round substitutions are available during live play."
                  : `Choose a resting player or new arrival. One-round substitutions apply to Round ${liveCurrentRound} only.`}
              </AlertDescription>
            </Alert>

            {adjustmentStart > 1 && (
              <div className="flex items-start gap-2.5 rounded-xl border border-sky-500/25 bg-sky-500/[0.07] px-3 py-2.5">
                <Route className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  <strong className="font-semibold text-foreground">Saved results stay with the original player.</strong>{" "}
                  A new arrival takes over the remaining game allocation. Choosing someone already on the roster rebalances the smaller group.
                </p>
              </div>
            )}

            <div className="space-y-2">
              <Label>Original Player (to replace)</Label>
              {/* Keyed by round_robin_players.id (not player_id) so guests —
                  which have no player_id — are selectable here too. */}
              <Select value={substituteOriginal} onValueChange={(value) => { setSubstituteOriginal(value); setSubstituteNewPick(null); }}>
                <SelectTrigger className="h-11">
                  <SelectValue placeholder="Choose player to replace..." />
                </SelectTrigger>
                <SelectContent>
                  {activePlayers.map(p => {
                    const resolved = resolveRRParticipant(p);
                    return (
                      <SelectItem key={p.id} value={p.id}>
                        {resolved.name}{resolved.isGuest && !resolved.isLinkedGuest ? ' (G)' : ''}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              {substituteOriginal && (
                <div className="text-sm text-muted-foreground mt-1">
                  Selected: <strong>{resolveRRParticipant(activePlayers.find(p => p.id === substituteOriginal) ?? {}).name}</strong>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label>New Player (substitute)</Label>
              <PlayerPickerSheet
                contentClassName="rr-event-picker"
                mode="single"
                allowGuest
                selectedPlayers={substituteNewPick ? [substituteNewPick] : []}
                onPlayersChange={(arr) => {
                  const p = arr[0] ?? null;
                  setSubstituteNewPick(p);
                }}
                genderFilter={substituteGenderFilter}
                eventFormat={eventFormat}
                groupId={groupId}
                excludePlayerIds={players.filter(p => draftOnly ? p.active : p.id === substituteOriginal).flatMap(p =>
                  [p.player_id, p.guest_player_id, p.guest_players?.linked_user_id].filter((id): id is string => Boolean(id)))}
                trigger={
                  <button
                    type="button"
                    className="rr-roster-trigger rr-pressable flex w-full items-center justify-between gap-3 p-4 text-left"
                  >
                    {substituteNewPick ? (
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar className="h-7 w-7">
                          <AvatarImage src={substituteNewPick.avatar_url || undefined} alt="" />
                          <AvatarFallback className="text-[10px] bg-primary/15 text-primary">
                            {(substituteNewPick.display_name || substituteNewPick.full_name)
                              .split(" ").map(s => s[0]).filter(Boolean).slice(0,2).join("").toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-sm font-medium truncate">
                          {substituteNewPick.display_name || substituteNewPick.full_name}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Users className="h-4 w-4" />
                        <span className="text-sm">Choose replacement</span>
                      </div>
                    )}
                    <Pencil className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                  </button>
                }
              />
            </div>


            {substituteNewPick?.isGuest && ratingEligible && (
              <Alert variant="destructive" className="border-amber-500/40 text-amber-900 dark:text-amber-200 [&>svg]:text-amber-600">
                <Users className="w-4 h-4" />
                <AlertDescription>
                  Subbing in a guest will make this event no longer count toward PULSE Ratings.
                  Past results stay in players' history.
                </AlertDescription>
              </Alert>
            )}

            {!draftOnly && <div className="space-y-2">
              <Label>When should the replacement play?</Label>
              <Select 
                value={String(substituteScope)}
                onValueChange={(value) => setSubstituteScope(value === 'global' || value === 'current_future' ? value : parseInt(value))}
              >
                <SelectTrigger className="h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="global">{eventStatus === "draft" ? "All unplayed rounds" : "Future rounds only"}</SelectItem>
                  {typeof substituteScope === "number" && substituteScope !== liveCurrentRound && <SelectItem value={String(substituteScope)} disabled>Round {substituteScope} — no longer live</SelectItem>}
                  {liveCurrentRound != null && <SelectItem value="current_future">Current round {liveCurrentRound} + future rounds</SelectItem>}
                  {liveCurrentRound != null && (
                    <SelectItem value={liveCurrentRound.toString()}>
                      Current Round {liveCurrentRound} Only
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {liveCurrentRound == null
                  ? "Replace the player in the unplayed schedule. Completed results stay with the original player."
                  : "Current-round changes require an unscored, unlocked match and a replacement who is not already on court. Saved results stay protected."}
              </p>
            </div>}

            {substituteProblem && <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm">{substituteProblem}</p>}

            {substituteOriginal && substituteNewPick && (
              <div className="rounded-xl border border-primary/20 bg-primary/[0.055] px-3.5 py-3">
                <div className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                  <span className="truncate">
                    {resolveRRParticipant(activePlayers.find(p => p.id === substituteOriginal) ?? {}).name}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate text-primary">
                    {substituteNewPick.display_name || substituteNewPick.full_name}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {draftOnly ? "Only your draft roster changes." : substituteScope === "global"
                    ? `Completed, scored, and live play stays untouched. The automatic rebalance begins with Round ${adjustmentStart}.`
                    : substituteScope === "current_future"
                    ? `Replace them in Round ${liveCurrentRound} and rebalance future rounds in one update. Saved results cannot be changed here.`
                    : `Only Round ${substituteScope} changes. Future roster and matches stay the same.`}
                </p>
              </div>
            )}
          </div>
        )}

    </ResponsiveSettingsModal>
  );
}
