import { useViewState } from "@/hooks/useNavigationTrail";
import { useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Lock, Trophy } from "lucide-react";
import { toast } from "sonner";
import { CreationChoices, CreationDialog, CreationRecap } from "@/components/layout/CreationFlow";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLeagueCreationCapacity } from "@/hooks/useLeagueCreationCapacity";
import { supabase } from "@/integrations/supabase/client";
import { LEAGUE_TYPE_META } from "@/lib/leagues/typeMeta";
import { returnContextState } from "@/lib/navigation/returnContext";

const STEPS = ["Format", "League details"];
const FORMATS = [
  {
    value: "ladder",
    label: "Individual doubles ladder",
    tagline: "Automatic court movement",
    description: "Rotate partners over three games. Results decide each player’s court next week.",
    icon: LEAGUE_TYPE_META.ladder.icon,
  },
  {
    value: "doubles",
    label: "Basic league",
    tagline: "Organizer sets the schedule",
    description: "Choose your own matchups for social games, round robins or weekly play.",
    icon: LEAGUE_TYPE_META.doubles.icon,
  },
] as const;

export function CreateLeagueDialog({ open, onOpenChange }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const source = useLocation();
  const client = useQueryClient();
  const { capacity, refetch } = useLeagueCreationCapacity();
  const [step, setStep] = useViewState("create-league:step", 0);
  const [format, setFormat] = useViewState<typeof FORMATS[number]["value"]>("create-league:format", "ladder");
  const selected = FORMATS.find(option => option.value === format)!;
  const [name, setName] = useViewState("create-league:name", "");
  const [description, setDescription] = useViewState("create-league:description", "");
  const [location, setLocation] = useViewState("create-league:location", "");
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);

  const changeStep = (next: number) => {
    setError("");
    setStep(next);
  };

  const create = async () => {
    const { data: id, error } = await supabase.rpc("create_league", {
      p_name: name.trim(),
      p_description: description.trim() || null,
      p_location: location.trim() || null,
      p_league_type: format,
    });
    if (error?.hint === "league_quota_exceeded" || error?.code === "53300") {
      setQuotaExceeded(true);
      void refetch();
      return;
    }
    if (error || !id) {
      setError(error?.message || "Couldn’t confirm the new league. Check My leagues before trying again.");
      return;
    }

    toast.success("League created. Set up your first season.");
    void client.invalidateQueries({ queryKey: ["my-leagues"] });
    void client.invalidateQueries({ queryKey: ["browseable-leagues"] });
    onOpenChange(false);
    setFormat("ladder");
    setName("");
    setDescription("");
    setLocation("");
    changeStep(0);
    const returnLabel = new URLSearchParams(source.search).get("view") === "discover" ? "Discover" : "My leagues";
    navigate(`/player/leagues/${id}/manage`, { state: returnContextState(source, returnLabel) });
  };

  const advance = async () => {
    if (pending.current) return;
    if (step === 0) return changeStep(1);
    if (!name.trim()) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (quotaExceeded) {
        const { data, error } = await supabase.functions.invoke("create-league-checkout", { body: {} });
        if (error || !data?.url) throw new Error("Checkout unavailable");
        window.location.href = data.url;
      } else {
        await create();
      }
    } catch {
      setError(quotaExceeded
        ? "Couldn’t open checkout. Try again or return to league details."
        : "Couldn’t confirm the new league. Check My leagues before trying again.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  return (
    <CreationDialog
      open={open}
      onClose={() => {
        if (pending.current) return;
        onOpenChange(false);
        setQuotaExceeded(false);
        setError("");
      }}
      title={quotaExceeded ? "Add another league" : "Create a league"}
      steps={quotaExceeded ? ["League limit"] : STEPS}
      step={quotaExceeded ? 0 : step}
      onBack={step === 1 ? () => {
        setQuotaExceeded(false);
        changeStep(quotaExceeded ? 1 : 0);
      } : undefined}
      onContinue={advance}
      primaryLabel={quotaExceeded ? "Buy another slot" : step === 1 ? "Create league" : undefined}
      busyLabel={busy ? (quotaExceeded ? "Opening…" : "Creating…") : undefined}
      hint={step === 1 && !name.trim() ? "Enter a league name to create your draft." : undefined}
      error={error}
    >
      {quotaExceeded ? (
        <>
          <div className="rounded-2xl border bg-card p-4">
            <Trophy className="mb-3 h-7 w-7 text-primary" aria-hidden />
            <h3 className="setup-question">You’ve used your league slots</h3>
            <p className="text-sm text-muted-foreground">
              Your first league is free. Each additional slot lets you run one more league for a one-time payment.
            </p>
            {capacity && (
              <p className="mt-4 border-t pt-3 text-sm font-semibold tabular-nums">
                {capacity.owned} of {capacity.maxLeagues} slots in use
              </p>
            )}
          </div>
          <p className="text-sm text-muted-foreground">Go back to edit your details, or continue to checkout to see the price.</p>
        </>
      ) : step === 0 ? (
        <>
          <CreationChoices legend="How will your league run?" options={FORMATS} value={format} onChange={next => setFormat(next)} />
          <p className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
            <Lock className="mt-1 h-4 w-4 shrink-0" aria-hidden />
            Your league starts as a private draft. Add a season and invite players when you’re ready.
          </p>
        </>
      ) : (
        <>
          <CreationRecap icon={selected.icon} label="Format" value={selected.label} onEdit={() => changeStep(0)} />
          <div className="space-y-1.5">
            <Label htmlFor="new-league-name">League name</Label>
            <Input id="new-league-name" required value={name} onChange={e => setName(e.target.value)}
              placeholder={format === "ladder" ? "Tuesday Night Ladder" : "Fall Doubles League"} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-league-location">Location <span>Optional</span></Label>
            <Input id="new-league-location" value={location} onChange={e => setLocation(e.target.value)}
              placeholder="Venue or city" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-league-desc">Description <span>Optional</span></Label>
            <Textarea id="new-league-desc" rows={3} value={description} onChange={e => setDescription(e.target.value)}
              placeholder="What should players know about your league?" />
          </div>
        </>
      )}
    </CreationDialog>
  );
}
