import { ArrowRight, Users, Sparkles, Play, ClipboardCheck, Flag, CheckCircle2 } from "lucide-react";
import { RoundRobinButton as Button } from "@/components/round-robin/RoundRobinButton";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";


interface WhatsNextBannerProps {
  /** Event state — drives which prompt is shown. */
  status: "draft" | "live" | "completed" | "voided";
  /** Whether the event was voided (drives the voided-state copy). */
  voided?: boolean;
  /** True when the host has not yet added any players. */
  hasPlayers: boolean;
  /** True when the schedule has been generated. */
  hasSchedule: boolean;
  /** Number of confirmed players in the roster (used for status language). */
  playerCount?: number;
  /** Number of courts allocated to the event (used for status language). */
  courtCount?: number;
  /** Number of scored matches in the current round (for live-state coaching). */
  currentRoundScoredCount: number;
  /** Total matches in the current round (excluding byes). */
  currentRoundTotalCount: number;
  /** 1-indexed current round number, if any. */
  currentRound: number | null;
  /** Total rounds in the event. */
  totalRounds: number;
  roundAction?: "advance" | "complete" | null;
  /** Whether the viewer is the host/organizer. Players see no banner. */
  isOrganizer: boolean;
  busy?: boolean;
  readyToStart?: boolean;
  previewing?: boolean;

  /** Host-action callbacks the banner invokes when its primary CTA fires. */
  onAddPlayers?: () => void;
  onGenerateSchedule?: () => void;
  onStartEvent?: () => void;
  onCloseRound?: () => void;
  onCompleteEvent?: () => void;
  /** Opens score management for the active round. */
}

type Prompt = {
  icon: LucideIcon;
  /** Single-word tracker (e.g. "NEXT", "READY", "ACTION"). */
  pill: string;
  /** Main headline — past-the-fold-test readable in one glance. */
  title: string;
  /** Optional one-line helper. */
  hint?: string;
  /** Button label for the primary action. */
  cta: string;
  /** Click handler — wired from props. */
  onClick?: () => void;
  /** When true the banner is informational only (no button shown). */
  informational?: boolean;
};

/**
 * "What's next" — a state-aware banner that tells the host exactly which
 * single action they should take to move the event forward. Sits above
 * the existing lifecycle stepper and tab strip, replacing the "huh, what
 * am I supposed to do" moment with a clear primary CTA.
 *
 * The audit's #1 friction point on the host UI was that round
 * advancement was hidden in the carousel; players had to discover
 * "Close Round" to advance. This banner brings that prompt to the
 * top of the screen during live play.
 */
export function WhatsNextBanner({
  status,
  voided = false,
  hasPlayers,
  hasSchedule,
  playerCount = 0,
  courtCount = 0,
  currentRoundScoredCount,
  currentRoundTotalCount,
  currentRound,
  totalRounds,
  roundAction,
  isOrganizer,
  busy = false,
  readyToStart = true,
  previewing = false,
  onAddPlayers,
  onGenerateSchedule,
  onStartEvent,
  onCloseRound,
  onCompleteEvent,
}: WhatsNextBannerProps) {
  // Players don't see a host-coaching banner.
  if (!isOrganizer) return null;

  const prompt = pickPrompt();
  if (!prompt) return null;

  const Icon = prompt.icon;

  return (
    <div className="rr-host-mission overflow-hidden" data-actionable={!prompt.informational}>
      <div className="rr-host-mission-inner py-4 sm:py-5 flex items-start gap-4">
        {/* Icon tile */}
        <div
          className={cn(
            "h-11 w-11 rounded-full flex items-center justify-center flex-shrink-0",
            "bg-primary/15 text-primary",
          )}
        >
          <Icon className="h-5 w-5" strokeWidth={2.2} />
        </div>

        {/* Text + action */}
        <div className="rr-host-mission-content flex-1 min-w-0" key={`${prompt.pill}-${currentRound}`}>
          <div className="rr-host-mission-label flex items-center gap-2 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
              {prompt.pill}
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-semibold leading-tight">
            {prompt.title}
          </h3>
          {prompt.hint && (
            <p className="text-xs sm:text-sm text-muted-foreground mt-1 leading-snug">
              {prompt.hint}
            </p>
          )}

          {!prompt.informational && prompt.onClick && (
            <div className="rr-host-mission-action mt-3">
              <Button
                onClick={prompt.onClick}
                disabled={busy}
                aria-busy={busy}
                className="gap-1.5 min-h-11 shadow-[0_2px_8px_-2px_hsl(var(--primary)/0.4)]"
                size="sm"
              >
                {prompt.cta}
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>
      </div>
      {status === "live" && !voided && currentRoundTotalCount > 0 && (
        <div className="rr-host-round-progress" role="progressbar" aria-label="Current round results recorded" aria-valuemin={0} aria-valuemax={currentRoundTotalCount} aria-valuenow={Math.min(currentRoundScoredCount, currentRoundTotalCount)}>
          <span style={{ transform: `scaleX(${Math.min(1, currentRoundScoredCount / currentRoundTotalCount)})` }} />
        </div>
      )}
    </div>
  );

  /**
   * The state machine for "what should the host do right now". Order of
   * checks matters — earliest match wins.
   */
  function pickPrompt(): Prompt | null {
    // Voided wins over the regular status branches — the host can void
    // a draft or live event, and the banner should reflect that even
    // before the row's status flips.
    if (voided || status === "voided") {
      return {
        icon: Flag,
        pill: "VOIDED",
        title: "Event voided",
        hint: "This event no longer counts toward player ratings. The schedule and standings remain visible as a record.",
        cta: "",
        informational: true,
      };
    }

    if (status === "completed") {
      return {
        icon: CheckCircle2,
        pill: "DONE",
        title: "Event complete",
        hint: "All scored matches are recorded in the players' history.",
        cta: "",
        informational: true,
      };
    }

    if (status === "draft") {
      if (!hasPlayers) {
        return {
          icon: Users,
          pill: "SETUP",
          title: "Add at least 4 players to get started",
          hint:
            playerCount > 0
              ? `${playerCount} of 4 minimum confirmed. Open registration is also available in Settings.`
              : "Round Robins need 4 players minimum. You can also enable open registration in Settings.",
          cta: "Add players",
          onClick: onAddPlayers,
        };
      }
      if (!hasSchedule) {
        return {
          icon: Sparkles,
          pill: "READY TO GENERATE",
          title: "Generate the schedule",
          hint:
            playerCount && courtCount
              ? `${playerCount} confirmed players · ${courtCount} ${courtCount === 1 ? "court" : "courts"} available`
              : "Locks in rounds and matchups so you can start play.",
          cta: "Generate schedule",
          onClick: onGenerateSchedule,
        };
      }
      if (!readyToStart) {
        return {
          icon: ClipboardCheck, pill: "CHECK ROSTER",
          title: "Refresh the matchups before play",
          hint: "The current roster and the saved courts no longer match. Repair the schedule above before starting.",
          cta: "", informational: true,
        };
      }
      return {
        icon: Play,
        pill: "READY TO START",
        title: "Start the event",
        hint: `${playerCount} confirmed players · ${totalRounds} ${totalRounds === 1 ? "round" : "rounds"} planned.`,
        cta: "Start event",
        onClick: onStartEvent,
      };
    }

    // status === "live"
    if (previewing && currentRoundTotalCount > 0) {
      return {
        icon: ClipboardCheck,
        pill: "LIVE",
        title: `Live round ${currentRound}`,
        hint: `${currentRoundScoredCount} of ${currentRoundTotalCount} courts resolved`,
        cta: "",
        informational: true,
      };
    }
    if (currentRoundTotalCount > 0 && currentRoundScoredCount >= currentRoundTotalCount) {
      if (roundAction === null) {
        return {
          icon: ClipboardCheck, pill: "CHECK SCHEDULE",
          title: "Check the saved rounds",
          hint: "The schedule and event settings disagree. Check the courts and rounds before advancing.",
          cta: "", informational: true,
        };
      }
      if (currentRound != null && currentRound >= totalRounds) {
        // Last round complete — invite to submit.
        return {
          icon: Flag,
          pill: "FINAL",
          title: "Final round resolved",
          hint: "Submit to lock in standings. Scored matches are already in players' history.",
          cta: "Review results",
          onClick: onCompleteEvent,
        };
      }
      // Mid-event — advance to the next round.
      return {
        icon: ArrowRight,
        pill: "ACTION",
        title: `Round ${currentRound} complete`,
        hint: "Start the next round when everyone is ready.",
        cta: `Start round ${(currentRound ?? 1) + 1}`,
        onClick: onCloseRound,
      };
    }

    if (currentRoundTotalCount > 0) {
      // Mid-round, some scores pending.
      const left = currentRoundTotalCount - currentRoundScoredCount;
      return {
        icon: ClipboardCheck,
        pill: "SCORING",
        title:
          left === currentRoundTotalCount
            ? `Score Round ${currentRound}`
            : `${left} ${left === 1 ? "match" : "matches"} left in Round ${currentRound}`,
        hint: `${currentRoundScoredCount} of ${currentRoundTotalCount} courts resolved`,
        cta: "",
        informational: true,
      };
    }

    return null;
  }
}
