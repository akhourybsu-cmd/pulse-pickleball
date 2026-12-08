import { useId, useRef, useState } from "react";
import { Building2, Calendar, Eye, Globe, Lock, Mail, ShieldCheck, Store, Trophy, UserPlus, Users } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import type { Group } from "@/hooks/useGroups";
import { isVenueCommunitiesEnabled } from "@/lib/venues/featureFlag";
import { cn } from "@/lib/utils";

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
  name: "", description: "", type: "crew", visibility: "unlisted", join_method: "open", city: "", state: "",
};
const TYPES = [
  { value: "crew", label: "Player crew", description: "Friends and regular games", icon: Users },
  { value: "league", label: "League community", description: "A home for your league’s players", icon: Trophy },
  { value: "open_play", label: "Open play", description: "Drop-ins and casual sessions", icon: Calendar },
  { value: "club", label: "Pickleball club", description: "A local club or player network", icon: Building2 },
] as const;
const VENUE_OPTION = {
  value: "venue_official", label: "I’m a venue", description: "Request a venue community for your facility", icon: Store,
} as const;
const VISIBILITY = [
  { value: "public", label: "Public", description: "Findable in Discover", icon: Globe },
  { value: "unlisted", label: "Unlisted", description: "People need the link or code", icon: Eye },
  { value: "private", label: "Private", description: "The clubhouse is visible to members", icon: Lock },
] as const;
const JOINING = [
  { value: "open", label: "Join instantly", description: "No approval required", icon: UserPlus },
  { value: "request_to_join", label: "Request approval", description: "An organizer reviews each request", icon: ShieldCheck },
  { value: "invite_only", label: "By invitation", description: "An invite code is required", icon: Mail },
] as const;
const STEPS = ["Community type", "Name and details", "Visibility and joining"];

export function CreateGroupDialog({ open, onOpenChange, onSubmit, onCreated, onRequestVenue }: CreateGroupDialogProps) {
  const types = isVenueCommunitiesEnabled() && onRequestVenue ? [...TYPES, VENUE_OPTION] : TYPES;
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState(INITIAL_DRAFT);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const fields = useId();
  const validName = !!draft.name.trim();

  const close = () => {
    if (pending.current) return;
    onOpenChange(false);
    setStep(0);
    setFailed(false);
  };
  const submit = async () => {
    if (!validName || pending.current || draft.type === "venue_official") return;
    pending.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const result = await onSubmit({ ...draft, name: draft.name.trim() });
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
    if (step === 0 && draft.type === "venue_official" && onRequestVenue) {
      close();
      setDraft(INITIAL_DRAFT);
      onRequestVenue();
      return;
    }
    setStep(step + 1);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) close(); }}>
      <DialogContent
        onOpenAutoFocus={(event) => { event.preventDefault(); title.current?.focus(); }}
        className="flex max-h-[calc(100dvh-1.25rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-[calc(100%-1.25rem)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-xl"
      >
        <DialogHeader className="shrink-0 border-b border-border/60 px-4 py-4 pr-12 text-left sm:px-5">
          <DialogTitle ref={title} tabIndex={-1} className="text-xl focus:outline-none">Create a community</DialogTitle>
          <DialogDescription aria-live="polite">Step {step + 1} of {STEPS.length} · {STEPS[step]}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {step === 0 && (
            <DraftChoices
              id={`${fields}-type`}
              legend="What kind of community are you starting?"
              options={types}
              value={draft.type}
              onChange={(type) => setDraft({ ...draft, type })}
            />
          )}

          {step === 1 && (
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor={`${fields}-name`}>Community name</Label>
                <Input id={`${fields}-name`} placeholder="Friday Night Crew" value={draft.name} maxLength={50} required
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })} className="h-11 text-base" />
              </div>
              <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-2.5">
                <div className="space-y-1.5">
                  <Label htmlFor={`${fields}-city`}>Town or city</Label>
                  <Input id={`${fields}-city`} placeholder="Optional" value={draft.city} maxLength={80}
                    onChange={(event) => setDraft({ ...draft, city: event.target.value })} className="h-11 text-base" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`${fields}-state`}>State</Label>
                  <Input id={`${fields}-state`} placeholder="Optional" value={draft.state} maxLength={80}
                    onChange={(event) => setDraft({ ...draft, state: event.target.value })} className="h-11 text-base" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${fields}-description`}>Description</Label>
                <Textarea id={`${fields}-description`} rows={3} placeholder="What do you play, and who is this community for?"
                  value={draft.description} maxLength={500} onChange={(event) => setDraft({ ...draft, description: event.target.value })} className="text-base" />
              </div>
            </div>
          )}

          {step === 2 && (
            <>
              <DraftChoices
                id={`${fields}-visibility`}
                legend="Who can find it?"
                options={VISIBILITY}
                value={draft.visibility}
                onChange={(visibility) => setDraft({
                  ...draft, visibility,
                  join_method: visibility === "private" && draft.join_method === "open" ? "invite_only" : draft.join_method,
                })}
              />
              <DraftChoices
                id={`${fields}-joining`}
                legend="How do people join?"
                options={draft.visibility === "private" ? JOINING.filter((option) => option.value !== "open") : JOINING}
                value={draft.join_method}
                onChange={(join_method) => setDraft({ ...draft, join_method })}
              />
              {failed && <p role="alert" className="rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-sm">Your draft is still here. Try creating the community again.</p>}
            </>
          )}
        </div>

        <DialogFooter className="shrink-0 flex-row justify-end gap-2 border-t border-border/60 bg-card px-4 py-3 sm:gap-2 sm:px-5">
          {step > 0 && (
            <Button variant="outline" className="min-h-11 rounded-xl" onClick={() => setStep(step - 1)} disabled={loading}>Back</Button>
          )}
          {step < STEPS.length - 1 ? (
            <Button className="min-h-11 flex-1 rounded-xl sm:flex-none" onClick={advance} disabled={step === 1 && !validName}>Continue</Button>
          ) : (
            <Button className="min-h-11 flex-1 rounded-xl sm:flex-none" onClick={() => void submit()} disabled={loading || !validName}>
              {loading ? "Creating…" : "Create community"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type Choice<Value extends string> = {
  value: Value;
  label: string;
  description: string;
  icon: typeof Users;
};

function DraftChoices<Value extends string>({ id, legend, options, value, onChange }: {
  id: string;
  legend: string;
  options: readonly Choice<Value>[];
  value: Value;
  onChange: (value: Value) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <RadioGroup value={value} onValueChange={(next) => onChange(next as Value)} className="gap-2" aria-label={legend}>
        {options.map(({ value: choice, label, description, icon: Icon }) => (
          <Label key={choice} htmlFor={`${id}-${choice}`} className={cn(
            "flex min-h-[3.25rem] cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 leading-snug",
            value === choice ? "border-primary/65 bg-primary/10" : "border-border/70 bg-card hover:bg-muted/50",
          )}>
            <RadioGroupItem value={choice} id={`${id}-${choice}`} className="shrink-0" />
            <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{label}</span>
              <span className="block text-xs font-normal text-muted-foreground">{description}</span>
            </span>
          </Label>
        ))}
      </RadioGroup>
    </fieldset>
  );
}
