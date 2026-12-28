// Browser-only interaction fixture. No authentication or network clients.
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { MemoryRouter } from "react-router-dom";
import "@/index.css";
import { PlayMenu } from "@/components/layout/PlayMenu";
import { HostControlsMenu } from "@/components/round-robin/HostControlsMenu";
import { OrganizerCommandCenter } from "@/components/round-robin/OrganizerCommandCenter";
import { PlayerEventBriefing } from "@/components/round-robin/PlayerEventBriefing";
import { CompletionReviewDialog } from "@/components/round-robin/CompletionReviewDialog";
import { completionReview } from "@/lib/roundRobin/completionReview";
import type { ScoreDraft } from "@/lib/roundRobin/scoreSubmission";

const root = createRoot(document.getElementById("app")!);
const noop = () => {};
const done = async () => {};
const pause = (ms = 120) => new Promise(resolve => setTimeout(resolve, ms));
const name = "Sunday morning mixed doubles · Round Robin championship";
const court = {
  id: "one", round_no: 1, court_no: 1, match_id: null, is_bye: false,
  team1: ["Alexandria Verylongfamilyname", "Luca"], team2: ["Casey", "Kim"],
  team1_score: null, team2_score: null, a1_player_id: "a", a2_player_id: "b", b1_player_id: "c", b2_player_id: "d",
};
let saved = "";
let reviewed = 0;
export function Scorer() {
  const [draft, set] = useState<ScoreDraft>({});
  return <OrganizerCommandCenter name={name} status="live" voided={false} currentRound={1}
    totalRounds={1} canStart matches={[court]} scores={{ one: draft }} savingScore={null}
    busy={false} loadError={null} onRefresh={done} onStart={done} onAdvance={done} onComplete={done}
    onScoreChange={(_, team, value) => set(prev => ({
      ...prev, [team + "_score"]: value === "" ? undefined : Number(value),
    }))}
    onSaveScore={async () => { saved = draft.team1_score + "-" + draft.team2_score; }} />;
}

function get(selector: string) {
  const node = document.querySelector<HTMLElement>(selector);
  if (!node) throw Error("Missing " + selector);
  return node;
}
const layoutErrors: string[] = [];
function bounds(selector: string, checkHeight = false) {
  // Chrome's virtual clock advances timers separately from compositor frames.
  // Measure the settled layout, including sheets translated during their intro.
  for (const animation of document.getAnimations()) {
    if (animation.effect?.getComputedTiming().iterations === 1) animation.finish();
  }
  const node = get(selector);
  const rect = node.getBoundingClientRect();
  const width = document.documentElement.clientWidth;
  if (rect.width < 1 || rect.left < -1 || rect.right > width + 1 ||
      node.scrollWidth > node.clientWidth + 2 ||
      (checkHeight && (rect.top < -1 || rect.bottom > innerHeight + 1))) {
    layoutErrors.push([selector, rect.left, rect.right, width, node.scrollWidth, node.clientWidth, rect.top, rect.bottom].join(" "));
  }
}
async function mount(tree: React.ReactNode) {
  flushSync(() => root.render(tree));
  await pause();
}
async function exercise() {
  await mount(<MemoryRouter initialEntries={["/player/friends?connect=1"]}><PlayMenu /></MemoryRouter>);
  get(".play-menu-trigger").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerType: "mouse" }));
  await pause(350);
  bounds(".play-menu", true);
  get('.play-menu a[aria-current="page"][href="/player/friends?connect=1"]');
  if ([...document.querySelectorAll(".play-menu a")].some(link => link.getBoundingClientRect().height < 43)) throw Error("Tap height");

  await mount(<HostControlsMenu status="live" hasSchedule canDestroy onOpenKiosk={noop} onSettings={noop}
    onActivityLog={noop} onFinishEarly={noop} onCourtsAndGames={noop} onScoreCorrections={noop} onDeleteOrVoid={noop} />);
  const trigger = get(".rr-control-trigger");
  if (innerWidth < 768) trigger.click();
  else trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await pause(650);
  bounds(innerWidth < 768 ? ".rr-host-menu" : ".rr-control-menu", true);

  await mount(<div className="rr-event-page"><PlayerEventBriefing status="live" round={1} totalRounds={8}
    court={1} team={court.team1} opponents={court.team2} next={{ round: 2, court: 18 }} onExplore={noop} /></div>);
  bounds(".rr-player-mission");
  bounds(".rr-match-court");

  let opened = 0;
  await mount(<div className="rr-event-page"><PlayerEventBriefing status="live" round={2} totalRounds={8}
    next={{ round: 4, court: 18 }} onExplore={(_, round) => { opened = round ?? 0; }} /></div>);
  bounds(".rr-player-mission");
  get('[aria-label="View round 4, court 18"]').click();
  if (opened !== 4) throw Error("Late arrival opened the wrong round");

  await mount(<div className="rr-event-page"><PlayerEventBriefing status="live" round={4} totalRounds={8} court={18}
    outOfRotation team={court.team1} opponents={court.team2} onExplore={noop} /></div>);
  bounds(".rr-match-court");
  if (!get(".rr-mission-heading").textContent?.includes("Finish this game")) throw Error("Lost the last assignment");

  await mount(<div className="rr-event-page"><PlayerEventBriefing status="live" round={2} totalRounds={8}
    court={18} completedMatch score={[0, 11]} team={court.team1} opponents={court.team2} onExplore={noop} /></div>);
  bounds(".rr-assignment-line");
  bounds(".rr-court-result");
  if (get(".rr-court-result").textContent !== "0–11") throw Error("Lost the player’s score");

  let finalView = "";
  await mount(<div className="rr-event-page"><PlayerEventBriefing status="completed" round={3} totalRounds={3}
    wins={2} gamesPlayed={3} pointsFor={30} pointsAgainst={23} onExplore={view => { finalView = view; }} /></div>);
  bounds(".rr-mission-record");
  get(".rr-mission-footer button").click();
  if (finalView !== "standings") throw Error("Missing final standings");

  await mount(<Scorer />);
  get(".rr-command-launch").click();
  await pause(350);
  bounds(".rr-command", true);
  get(".rr-command-court-action button[aria-expanded]").click();
  await pause();
  get('[aria-label="Team 2 wins with 21"]').click();
  await pause();
  bounds(".rr-quick-score");
  bounds(".rr-command-court");
  get('[aria-label="Team 1 scored 0"]').click();
  await pause();
  if (saved) throw Error("Saved without confirmation");
  get(".rr-command-court-action button:not([aria-expanded])").click();
  await pause();
  if (saved !== "0-21") throw Error("Wrong draft " + saved);

  const review = completionReview({ id: "event", status: "live", voided: false, num_rounds: 30,
    current_round: 1, schedule_version: 1 }, Array.from({ length: 30 }, (_, i) => ({
      ...court, round_no: i + 1, id: String(i),
    })));
  await mount(<CompletionReviewDialog name={name} review={review} busy={false} loadError={null} stale={false}
    onCancel={noop} onConfirm={noop} onRefresh={noop} onReview={noop} onRound={round => { reviewed = round; }} />);
  await pause(350);
  bounds('[role="alertdialog"]', true);
  const last = get('[aria-label="Review rounds"] button:last-child');
  last.scrollIntoView({ block: "nearest" });
  last.click();
  if (reviewed !== 30) throw Error("Could not reach round 30");
  if (layoutErrors.length) throw Error(layoutErrors.join(", "));
}

const report = (result: string) => parent.postMessage({ test: window.name, result }, "*");
exercise().then(() => report("ok"), error => report(String(error)));
