import { useState } from "react";
import { ArrowRight, Check, ChevronDown, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import type { League, LeagueSeason } from "@/lib/leagues/types";
import { seasonSetupSteps, type SeasonProgress } from "@/lib/leagues/seasonSetup";
import type { ManageTab } from "./leagueManageTabs";

export function LeagueSetupChecklist({ league, season, progress, onGoToTab }: {
  league: League;
  season: LeagueSeason;
  progress: SeasonProgress;
  onGoToTab: (tab: ManageTab) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const steps = seasonSetupSteps(league, season, progress);
  const next = steps.find(step => !step.done);
  const completed = steps.filter(step => step.done).length;
  const ladder = league.league_type === "ladder";
  const action = next?.tab ?? (!steps.length ? "standings" : ladder ? "ladder" : "matches");
  const label = next?.label ?? (!steps.length ? "View standings" : ladder ? "Manage this week" : "Manage matches");

  return (
    <section className="lg-card overflow-hidden p-4 sm:p-5" aria-label="Season setup">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[color:var(--lg-accent-gold)]">
            <Trophy className="size-4" aria-hidden />
            {next ? `Season setup · ${completed} of ${steps.length}` : steps.length ? "Ready for play" : "Season history"}
          </p>
          <h3 className="text-lg font-semibold [overflow-wrap:anywhere]">{season.name}</h3>
          <p className="text-sm text-muted-foreground">{next?.hint ??
            `${progress.members} players · ${progress.sessions} ${progress.sessions === 1 ? "session" : "sessions"}`}</p>
        </div>
        <button type="button" onClick={() => onGoToTab(action)}
          className="pulse-press inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
          {label}<ArrowRight className="size-4" aria-hidden />
        </button>
      </div>
      {next && <>
        <div className="mt-4 flex gap-1.5" aria-hidden>
          {steps.map(step => <div key={step.label} className={cn("h-1.5 flex-1 rounded-full transition-colors",
            step.done ? "bg-[var(--lg-emerald-bright)]" : step === next ? "bg-primary" : "bg-muted")} />)}
        </div>
        <button type="button" className="flex min-h-11 w-full items-center justify-between text-sm font-semibold"
          aria-expanded={expanded} onClick={() => setExpanded(previous => !previous)}>
          {expanded ? "Hide setup steps" : "All setup steps"}<ChevronDown aria-hidden className={cn("size-4 transition-transform", expanded && "rotate-180")} />
        </button>
        {expanded && <ol className="pulse-panel-in divide-y divide-border">
          {steps.map((step, i) => <li key={step.label}>
            <button type="button" onClick={() => onGoToTab(step.tab)}
              className="pulse-press flex min-h-12 w-full items-center gap-3 py-2.5 text-left">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-sm font-bold">
                {step.done ? <><Check aria-hidden className="size-4 text-[color:var(--lg-emerald-bright)]" /><span className="sr-only">Complete</span></> : i + 1}
              </span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{step.label}</span>
                <span className="block text-xs text-muted-foreground">{step.hint}</span>
              </span>
              <ArrowRight aria-hidden className="size-4 shrink-0" />
            </button>
          </li>)}
        </ol>}
      </>}
    </section>
  );
}
