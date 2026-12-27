import React from "react";
import { MemoryRouter } from "react-router-dom";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { clearAccountSession, writeAccountState } from "@/lib/accountSession";
import { localBackAction } from "@/lib/navigation/backActions";
import { MatchWizardContainer } from "@/components/match-wizard/MatchWizardContainer";
import { MatchWizardNavigation } from "@/components/match-wizard/MatchWizardNavigation";
import { getInitialFormData, type MatchFieldUpdater } from "@/components/match-wizard/hooks/useMatchWizardSteps";

const { save } = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("@/components/match-wizard/recordCasualMatch", () => ({ recordCasualMatch: save }));
vi.mock("@/hooks/useNavigationTrail", () => ({ useNavigationTrail: () => ({ accountId: "me" }) }));
vi.mock("@/hooks/useReturnNavigation", () => ({ useReturnNavigation: () => ({ label: "Matches" }) }));
vi.mock("@/hooks/useAuthState", () => ({ useAuthState: () => ({ user: { id: "me" } }) }));
vi.mock("@/hooks/useMatchHistory", () => ({ matchHistoryQueryKey: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({}) }));
vi.mock("@/components/match-wizard/hooks/useMatchTeams", () => ({
  useMatchTeams: () => [[{ name: "You" }], [{ name: "Guest", isGuest: true }]],
}));
vi.mock("@/components/match-wizard/MatchWizardCard", () => ({
  MatchWizardCard: ({ children }: React.PropsWithChildren) => children,
}));
vi.mock("@/components/match-wizard/steps/PlayerSelectionStep", () => ({
  PlayerSelectionStep: ({ updateFormData }: { updateFormData: MatchFieldUpdater }) => (
    <button onClick={() => updateFormData("team1", getInitialFormData("me").team1)}>Remove partner</button>
  ),
}));
vi.mock("@/components/match-wizard/steps/DateLocationStep", () => ({ DateLocationStep: () => null }));

let view: ReactTestRenderer;
function mount() {
  act(() => { view = create(<MemoryRouter><MatchWizardContainer /></MemoryRouter>); });
}
const next = () => view.root.findByType(MatchWizardNavigation).props;
const press = (label: string) => act(() => {
  const button = view.root.findAllByType("button").find(node =>
    node.props["aria-label"] === label || node.children.includes(label));
  expect(button).toBeTruthy();
  button!.props.onClick();
});
beforeEach(() => {
  vi.useFakeTimers();
  save.mockReset();
  const formData = getInitialFormData("me");
  formData.team1[1].playerId = "partner";
  formData.team2[0].playerId = "opponent1";
  formData.team2[1].playerId = "opponent2";
  Object.assign(formData, { winner: 1, scorePreset: 11, winnerScore: 11, loserScore: 9 });
  writeAccountState("me", "setup:v1:match", { draft: { formData, stepIndex: 3, editingReview: false } });
  mount();
});
afterEach(() => {
  act(() => view.unmount());
  clearAccountSession();
  vi.useRealTimers();
});

it("edits the first step from Review and restores the original lineup on cancel after remount", () => {
  press("Edit players");
  expect(next().continueLabel).toBe("Return to review");
  expect(next().isValid).toBe(true);
  press("Remove partner");
  expect(next().isValid).toBe(false);
  act(() => view.unmount());
  mount();
  expect(next().isValid).toBe(false);
  press("Cancel edit");
  expect(next().isLastStep).toBe(true);
  press("Go to Players");
  expect(next().isValid).toBe(true);
});

it("handles Back during an incomplete edit and guards each new visit to Submit", async () => {
  act(() => { vi.advanceTimersByTime(500); });
  expect(next().isValid).toBe(true);
  press("Edit players");
  press("Remove partner");
  act(() => { localBackAction()?.(); });
  expect(next().isLastStep).toBe(true);
  expect(next().isValid).toBe(false);
  await act(async () => { await next().onContinue(); });
  expect(save).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(500); });
  expect(next().isValid).toBe(true);
  press("Previous step");
  await act(async () => { await next().onContinue(); });
  await act(async () => { await next().onContinue(); });
  expect(save).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(500); });
  save.mockReturnValue(new Promise(() => {}));
  act(() => { void next().onContinue(); void next().onContinue(); });
  expect(save).toHaveBeenCalledTimes(1);
});
