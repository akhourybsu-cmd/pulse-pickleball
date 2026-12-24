import { CourtLineup } from "../CourtLineup";
import { useState } from "react";
import { Settings, CalendarDays } from "lucide-react";
import { StepHeader } from "../StepHeader";
import { WizardStepper } from "../WizardStepper";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { PRESSABLE_CARD } from "@/lib/motion";
import { ScheduleImpactPreview } from "@/components/round-robin/ScheduleImpactPreview";
import {
  planCreationSchedulePreview,
  type CreationPreviewParticipant,
} from "@/lib/roundRobin/creationSchedulePreview";
import type { EventFormat } from "@/lib/roundRobin/scheduleCore";
import { EqualGamesSetting } from "../../EqualGamesSetting";

interface ScheduleStepProps {
  playerCount: number;
  courtCount: number;
  onCourtCountChange: (v: number) => void;
  gamesPerPlayer: number;
  equalGames?: boolean;
  onEqualGamesChange?: (value: boolean) => void;
  onGamesPerPlayerChange: (v: number) => void;
  format: EventFormat;
  selectedPlayers: CreationPreviewParticipant[];
  rosterCompositionKnown: boolean;
}

const gamesPresets = [
  { id: 2, label: "Quick" },
  { id: 3, label: "Standard" },
  { id: 4, label: "Extended" },
];

/**
 * Consolidated "Schedule" step — combines the previous Courts and Games
 * screens. Both fields drive schedule generation (capacity + total games),
 * so showing them together gives the organizer a coherent view of "how the
 * play happens" rather than two minimally-different numeric screens.
 */
export function ScheduleStep({
  playerCount,
  courtCount,
  onCourtCountChange,
  gamesPerPlayer,
  equalGames = true,
  onEqualGamesChange,
  onGamesPerPlayerChange,
  format,
  selectedPlayers,
  rosterCompositionKnown,
}: ScheduleStepProps) {
  const [showCustomGames, setShowCustomGames] = useState(
    !gamesPresets.some((p) => p.id === gamesPerPlayer)
  );

  const handleGamesPreset = (n: number) => {
    setShowCustomGames(false);
    onGamesPerPlayerChange(n);
  };

  const handleCustomClick = () => {
    setShowCustomGames(true);
    if (!gamesPerPlayer || gamesPerPlayer < 1) onGamesPerPlayerChange(5);
  };

  const creationPlan = rosterCompositionKnown
    ? planCreationSchedulePreview({
        participants: selectedPlayers,
        numCourts: courtCount,
        gamesPerPlayer,
        equalGames,
        format,
      })
    : null;

  return (
    <div className="flex flex-col h-full">
      <StepHeader
        icon={CalendarDays}
        title="Schedule setup"
        description="Set courts and games, then check the rotation below."
      />

      <div className="rr-schedule-grid flex-1">
        {/* Courts stepper */}
        <div className="rr-count-surface">
          <label className="text-sm font-medium mb-3 block">
            Courts available
          </label>
          <WizardStepper
            value={courtCount}
            onChange={onCourtCountChange}
            min={1}
            max={20}
            size="md"
            decrementLabel="Decrease court count"
            incrementLabel="Increase court count"
          />
          <div className="mt-4 overflow-hidden rounded-xl">
            <CourtLineup courts={courtCount} players={playerCount} matchesPerRound={creationPlan?.capacity.matchesPerRound} />
          </div>
          {equalGames && <p className="mt-2 text-center text-xs text-muted-foreground">Some rounds may use fewer courts to balance games.</p>}
        </div>

        {/* Games per player */}
        <div>
          <label className="text-sm font-medium mb-3 block">
            Games per player
          </label>
          <div className="rr-game-choices" role="group" aria-label="Games per player">
            {gamesPresets.map(preset => (
              <button
                key={preset.id}
                type="button"
                aria-pressed={gamesPerPlayer === preset.id && !showCustomGames}
                className={cn("setup-option", PRESSABLE_CARD)}
                onClick={() => handleGamesPreset(preset.id)}
              >
                <strong className="text-xl tabular-nums">{preset.id}</strong>
                <span>{preset.label}</span>
              </button>
            ))}
            <button
              type="button"
              aria-pressed={showCustomGames}
              className={cn("setup-option", PRESSABLE_CARD)}
              onClick={handleCustomClick}
            >
              <Settings className="h-7 w-5" aria-hidden />
              <span>Custom</span>
            </button>
          </div>

          {showCustomGames && (
            <Select
              value={gamesPerPlayer.toString()}
              onValueChange={(v) => onGamesPerPlayerChange(parseInt(v))}
            >
              <SelectTrigger aria-label="Custom games per player" className="pulse-panel-in h-12 mt-3">
                <SelectValue placeholder="Select games per player" />
              </SelectTrigger>
              <SelectContent>
                {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                  <SelectItem key={num} value={num.toString()}>
                    {num} {num === 1 ? "game" : "games"} per player
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        {onEqualGamesChange && <EqualGamesSetting value={equalGames} onChange={onEqualGamesChange} />}
        <ScheduleImpactPreview
          equalGames={equalGames}
          playerCount={playerCount}
          courtCount={courtCount}
          gamesPerPlayer={gamesPerPlayer}
          title="Live schedule preview"
          compact
          plan={creationPlan}
          mixedRosterEstimate={format === "mixed" && !rosterCompositionKnown}
          showImpactSummary={false}
        />
      </div>
    </div>
  );
}
