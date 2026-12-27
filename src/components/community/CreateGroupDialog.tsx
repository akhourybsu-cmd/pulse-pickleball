import { useViewState } from "@/hooks/useNavigationTrail";
import { useId, useRef, useState } from "react";
import { Building2, Calendar, Lock, QrCode, ShieldCheck, Store, Trophy, Users } from "lucide-react";
import { CreationChoices, CreationDialog, CreationRecap } from "@/components/layout/CreationFlow";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Group } from "@/hooks/useGroups";
import { isVenueCommunitiesEnabled } from "@/lib/venues/featureFlag";

interface CommunityDraft {
  name: string;
  description: string;
  type: Group["type"];
  visibility: Group["visibility"];
  join_method: Group["join_method"];
  city: string;
  state: string;
}

interface CreateGroupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: CommunityDraft) => Promise<Group | null>;
  onCreated?: (group: Group) => void;
  onRequestVenue?: () => void;
}

const INITIAL_DRAFT: CommunityDraft = {
  name: "", description: "", type: "crew", visibility: "private", join_method: "invite_only", city: "", state: "",
};
const TYPES = [
  { value: "crew", label: "Player crew", description: "Friends and regular games", icon: Users },
  { value: "league", label: "League community", description: "A home for your league’s players", icon: Trophy },
  { value: "open_play", label: "Open play", description: "Drop-ins and casual sessions", icon: Calendar },
  { value: "club", label: "Pickleball club", description: "A local club or player network", icon: Building2 },
] as const;
const VENUE_OPTION = {
  value: "venue_official", label: "I’m a venue", description: "Request a facility community", icon: Store,
} as const;
const JOINING = [
  { value: "invite_only", label: "Join with an invite", description: "An invite code, link or QR code lets players in right away.", icon: QrCode },
  { value: "request_to_join", label: "Approve each player", description: "Invited players wait for organizer approval.", icon: ShieldCheck },
] as const;
const STEPS = ["Type", "Details", "Access"];

export function CreateGroupDialog({ open, onOpenChange, onSubmit, onCreated, onRequestVenue }: CreateGroupDialogProps) {
  const types = isVenueCommunitiesEnabled() && onRequestVenue ? [...TYPES, VENUE_OPTION] : TYPES;
  const [step, setStep] = useViewState("create-community:step", 0);
  const [draft, setDraft] = useViewState("create-community:draft", INITIAL_DRAFT);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);
  const fields = useId();
  const validName = !!draft.name.trim();

  const type = types.find(item => item.value === draft.type) ?? TYPES[0];
  const requestVenue = step === 0 && draft.type === "venue_official" && !!onRequestVenue;

  const close = () => {
    if (pending.current) return;
    onOpenChange(false);
    setFailed(false);
  };
  const submit = async () => {
    if (!validName || pending.current || draft.type === "venue_official") return;
    pending.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const result = await onSubmit({
        ...draft, visibility: "private", join_method: draft.join_method === "request_to_join" ? "request_to_join" : "invite_only",
        name: draft.name.trim(), city: draft.city.trim(),
        state: draft.state.trim(), description: draft.description.trim(),
      });
      if (!result) {
        setFailed(true);
        return;
      }
      onOpenChange(false);
      setStep(0);
      setDraft(INITIAL_DRAFT);
      onCreated?.(result);
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
      setLoading(false);
    }
  };
  const advance = () => {
    if (pending.current || (step === 1 && !validName)) return;
    if (requestVenue && onRequestVenue) {
      close();
      setDraft(INITIAL_DRAFT);
      onRequestVenue();
      return;
    }
    if (step === STEPS.length - 1) void submit();
    else setStep(step + 1);
  };

  return (
    <CreationDialog
      open={open}
      onClose={close}
      title="Create a community"
      steps={STEPS}
      step={step}
      onBack={step > 0 ? () => { setFailed(false); setStep(step - 1); } : undefined}
      onContinue={advance}
      primaryLabel={requestVenue ? "Request a venue" : step === 2 ? "Create community" : undefined}
      busyLabel={loading ? "Creating…" : undefined}
      hint={step === 1 && !validName ? "Enter a community name to continue." : undefined}
      error={failed ? "Couldn’t create this community. Your details are still here so you can try again." : undefined}
    >
      {step === 0 && (
        <CreationChoices
          legend="Who are you bringing together?"
          options={types}
          value={draft.type}
          onChange={type => setDraft({ ...draft, type })}
        />
      )}

      {step === 1 && (
        <>
          <CreationRecap icon={type.icon} label="Community type" value={type.label} onEdit={() => setStep(0)} />
          <div className="space-y-1.5">
            <Label htmlFor={`${fields}-name`}>Community name</Label>
            <Input id={`${fields}-name`} placeholder="Friday Night Crew" value={draft.name} maxLength={50} required
              onChange={event => setDraft({ ...draft, name: event.target.value })} />
          </div>
          <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-2.5">
            <div className="space-y-1.5">
              <Label htmlFor={`${fields}-city`}>Town or city</Label>
              <Input id={`${fields}-city`} placeholder="Optional" value={draft.city} maxLength={80}
                onChange={event => setDraft({ ...draft, city: event.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${fields}-state`}>State</Label>
              <Input id={`${fields}-state`} placeholder="Optional" value={draft.state} maxLength={80}
                onChange={event => setDraft({ ...draft, state: event.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${fields}-description`}>Description <span>Optional</span></Label>
            <Textarea id={`${fields}-description`} rows={3} placeholder="What do you play, and who is it for?"
              value={draft.description} maxLength={500}
              onChange={event => setDraft({ ...draft, description: event.target.value })} />
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <CreationRecap icon={type.icon} label={type.label} value={draft.name.trim()} onEdit={() => { setFailed(false); setStep(1); }} />
          <div className="flex gap-2.5 rounded-2xl bg-emerald-600/10 p-3.5 text-sm leading-5">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800 dark:text-emerald-300" aria-hidden />
            <p><strong>Private community.</strong> Only members can see posts and chat. You’ll get an invite to share next.</p>
          </div>
          <CreationChoices
            compact
            legend="How do invited players join?"
            options={JOINING}
            value={draft.join_method}
            onChange={join_method => setDraft({ ...draft, join_method })}
          />
        </>
      )}
    </CreationDialog>
  );
}
