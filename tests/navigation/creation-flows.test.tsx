import { renderToStaticMarkup } from "react-dom/server";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Globe, Lock } from "lucide-react";
import { CreationChoices, CreationDialog, CreationHeader } from "@/components/layout/CreationFlow";
import { CreateGroupDialog } from "@/components/community/CreateGroupDialog";
import { CreateLeagueDialog } from "@/components/leagues/CreateLeagueDialog";
import { WizardNavigation } from "@/components/round-robin/wizard/WizardNavigation";

const { rpc, navigate, refetch, checkout } = vi.hoisted(() => ({
  rpc: vi.fn(), navigate: vi.fn(), refetch: vi.fn(), checkout: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc, functions: { invoke: checkout } } }));
vi.mock("react-router-dom", () => ({
  useNavigate: () => navigate,
  useLocation: () => ({ pathname: "/player/leagues", search: "?view=discover" }),
}));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock("@/hooks/useLeagueCreationCapacity", () => ({ useLeagueCreationCapacity: () => ({ refetch }) }));
vi.mock("@/lib/venues/featureFlag", () => ({ isVenueCommunitiesEnabled: () => true }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

// Render the actual controls for markup checks. Bypass portals and browser
// focus management when exercising the parent components' draft transitions.
vi.mock("@/components/layout/CreationFlow", async importOriginal => {
  const actual = await importOriginal<typeof import("@/components/layout/CreationFlow")>();
  return {
    ...actual,
    CreationDialog: ({ children }: React.PropsWithChildren) => <section>{children}</section>,
    CreationChoices: () => null,
  };
});

describe("creation controls", () => {
  it("announces the current step with a matching progress segment for every stage", () => {
    const html = renderToStaticMarkup(<CreationHeader title="Create" step={1} steps={["Type", "Details", "Access"]} />);
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("Step 2 of 3");
    expect(html).toContain("Details");
    expect(html.match(/data-filled="true"/g)).toHaveLength(2);
    expect(html.match(/data-filled="false"/g)).toHaveLength(1);
  });

  it("gives each visibility choice a label, description and a single checked state", async () => {
    const { CreationChoices: Choices } = await vi.importActual<typeof import("@/components/layout/CreationFlow")>("@/components/layout/CreationFlow");
    const html = renderToStaticMarkup(
      <Choices compact legend="Visibility" value="private" onChange={vi.fn()} options={[
        { value: "private", icon: Lock, label: "Private", description: "Members only" },
        { value: "public", icon: Globe, label: "Public", description: "Listed in Discover" },
      ]} />,
    );
    expect(html.match(/role="radio"/g)).toHaveLength(2);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(html.match(/aria-describedby=/g)).toHaveLength(2);
    expect(html).toContain('aria-label="Private"');
    expect(html).toContain("Members only");
  });

  it("routes incomplete round robin reviews to the required step before offering creation", () => {
    const html = renderToStaticMarkup(
      <WizardNavigation canGoBack isValid isOptional={false} isLastStep incompleteLabel="Date & Time"
        onContinue={vi.fn()} onBack={vi.fn()} />,
    );
    expect(html).toContain("Complete ");
    expect(html).toContain("Date &amp; Time");
    expect(html).not.toContain("Create Round Robin");
  });

  it("makes review edits a single return action and keeps invalid edits on the current step", () => {
    const html = renderToStaticMarkup(
      <WizardNavigation canGoBack={false} isValid={false} isOptional={false} isLastStep={false}
        onContinue={vi.fn()} onReturnToReview={vi.fn()} onBack={vi.fn()} hint="Name required" />,
    );
    expect(html).toContain("Return to review");
    expect(html).toContain('aria-describedby="rr-step-hint"');
    expect(html).toContain("Name required");
    expect(html).toContain("disabled");
    expect(html.match(/<button/g)).toHaveLength(1);
  });
});

describe("organizer drafts", () => {
  let view: ReactTestRenderer;
  const dialog = () => view.root.findByType(CreationDialog).props;
  const choices = (index = 0) => view.root.findAllByType(CreationChoices)[index].props;
  const advance = async () => act(async () => { await dialog().onContinue(); });
  const name = () => view.root.findAllByType("input")[0].props;
  const enterName = (value: string) => act(() => name().onChange({ target: { value } }));

  beforeEach(() => { vi.clearAllMocks(); });

  it("requires a name, prevents instant joining for private communities and retains a failed draft", async () => {
    const save = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "club" });
    const created = vi.fn();
    act(() => { view = create(<CreateGroupDialog open onOpenChange={vi.fn()} onSubmit={save} onCreated={created} />); });
    await advance();
    enterName("   ");
    await advance();
    expect(dialog().step).toBe(1);
    expect(dialog().hint).toBeTruthy();
    enterName("  Friday crew  ");
    await advance();
    act(() => choices().onChange("private"));
    expect(choices(1).value).toBe("invite_only");
    expect(choices(1).options).not.toContainEqual(expect.objectContaining({ value: "open" }));
    act(() => choices(1).onChange("request_to_join"));
    await advance();
    expect(dialog().error).toBeTruthy();
    expect(created).not.toHaveBeenCalled();
    act(() => dialog().onBack());
    expect(name().value).toBe("  Friday crew  ");
    await advance();
    await advance();
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({
      name: "Friday crew", visibility: "private", join_method: "request_to_join",
    }));
    expect(created).toHaveBeenCalledOnce();
  });

  it("keeps venue requests separate from player communities", async () => {
    const venue = vi.fn();
    const save = vi.fn();
    act(() => { view = create(<CreateGroupDialog open onOpenChange={vi.fn()} onSubmit={save} onRequestVenue={venue} />); });
    act(() => choices().onChange("venue_official"));
    await advance();
    expect(venue).toHaveBeenCalledOnce();
    expect(save).not.toHaveBeenCalled();
  });

  it.each(["ladder", "doubles", "singles", "team", "flex"])("creates the selected %s format", async format => {
    rpc.mockResolvedValueOnce({ data: "new-league" });
    act(() => { view = create(<CreateLeagueDialog open onOpenChange={vi.fn()} />); });
    expect(choices().options.map((option: { value: string }) => option.value)).toContain(format);
    act(() => choices().onChange(format));
    await advance();
    enterName("My league");
    await advance();
    expect(rpc).toHaveBeenCalledWith("create_league", expect.objectContaining({ p_league_type: format }));
    expect(navigate).toHaveBeenCalledWith("/player/leagues/new-league/manage", expect.anything());
  });

  it("blocks duplicate creates, keeps the chosen format through quota recovery and opens league management", async () => {
    rpc.mockResolvedValueOnce({ error: { code: "53300" } }).mockResolvedValueOnce({ data: "saved" });
    checkout.mockRejectedValueOnce(new Error("offline"));
    act(() => { view = create(<CreateLeagueDialog open onOpenChange={vi.fn()} />); });
    act(() => choices().onChange("doubles"));
    await advance();
    enterName(" Evening games ");
    const submit = dialog().onContinue;
    await act(async () => { await Promise.all([submit(), submit()]); });
    expect(rpc).toHaveBeenCalledOnce();
    expect(refetch).toHaveBeenCalledOnce();
    expect(checkout).not.toHaveBeenCalled();
    await advance();
    expect(dialog().error).toBeTruthy();
    act(() => dialog().onBack());
    expect(name().value).toBe(" Evening games ");
    await advance();
    expect(rpc).toHaveBeenLastCalledWith("create_league", {
      p_name: "Evening games", p_location: null, p_description: null, p_league_type: "doubles",
    });
    expect(navigate).toHaveBeenCalledWith("/player/leagues/saved/manage", expect.anything());
  });
});
