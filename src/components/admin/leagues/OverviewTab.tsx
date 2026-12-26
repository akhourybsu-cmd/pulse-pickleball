import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { AlertTriangle } from "lucide-react";
import type {
  League, LeagueStatus, LeagueVisibility,
} from "@/lib/leagues/types";
import { logLeagueAction } from "@/lib/leagues/audit";
import { InviteCodeCard } from "./InviteCodeCard";
import { LeagueEligibilitySettings } from "./LeagueEligibilitySettings";
import {
  FormSection, FormRow, FIELD_H, SegmentedControl,
} from "./_shared";
import { cn } from "@/lib/utils";

export function OverviewTab({
  league, onRefresh, onMutated,
}: {
  league: League;
  onRefresh: () => Promise<void> | void;
  onMutated: () => void;
}) {
  const [name, setName] = useState(league.name);
  const [description, setDescription] = useState(league.description ?? "");
  const [location, setLocation] = useState(league.location ?? "");
  const [status, setStatus] = useState<LeagueStatus>(league.status);
  const [visibility, setVisibility] = useState<LeagueVisibility>(league.visibility);
  const [ratingEligible, setRatingEligible] = useState(league.rating_eligible);
  const [guestsAllowed, setGuestsAllowed] = useState(league.guests_allowed);
  const [skillMin, setSkillMin] = useState(
    league.skill_min != null ? String(league.skill_min) : "");
  const [skillMax, setSkillMax] = useState(
    league.skill_max != null ? String(league.skill_max) : "");
  const [saving, setSaving] = useState(false);
  const [confirmStatusArchive, setConfirmStatusArchive] = useState(false);

  const dirty =
    name !== league.name ||
    description !== (league.description ?? "") ||
    location !== (league.location ?? "") ||
    status !== league.status ||
    visibility !== league.visibility ||
    ratingEligible !== league.rating_eligible ||
    guestsAllowed !== league.guests_allowed ||
    skillMin !== (league.skill_min != null ? String(league.skill_min) : "") ||
    skillMax !== (league.skill_max != null ? String(league.skill_max) : "");

  const save = async (opts?: { archiveConfirmed?: boolean }) => {
    if (saving) return;
    if (!name.trim()) {
      toast.error("Name is required");
      return;
    }
    // Archiving via the Status control reaches the same destructive outcome as
    // the dedicated "Archive league" button — route it through the same confirm
    // instead of letting a plain Save slip it through.
    if (status === "archived" && league.status !== "archived" && !opts?.archiveConfirmed) {
      setConfirmStatusArchive(true);
      return;
    }
    const parseSkill = (s: string): number | null => {
      const t = s.trim();
      if (!t) return null;
      const n = Number(t);
      return Number.isFinite(n) ? n : null;
    };
    const sMin = parseSkill(skillMin);
    const sMax = parseSkill(skillMax);
    const inRange = (n: number | null) => n === null || (n >= 2 && n <= 6);
    if (!inRange(sMin) || !inRange(sMax)) {
      toast.error("Skill ratings must be between 2.0 and 6.0");
      return;
    }
    if (sMin !== null && sMax !== null && sMax < sMin) {
      toast.error("Max skill can't be below min skill");
      return;
    }
    setSaving(true);
    const patch = {
      name: name.trim(),
      description: description.trim() || null,
      location: location.trim() || null,
      status,
      visibility,
      rating_eligible: ratingEligible,
      guests_allowed: guestsAllowed,
      skill_min: sMin,
      skill_max: sMax,
    };
    const { data, error } = await supabase
      .from("leagues" as never)
      .update(patch as never)
      .eq("id", league.id).eq("updated_at", league.updated_at).select('id').maybeSingle();
    if (error || !data) {
      toast.error(error?.message ?? "League settings changed. Reload to review the latest settings.", !error
        ? { action: { label: "Reload", onClick: () => void onRefresh() } } : undefined);
      setSaving(false);
      return;
    }
    await logLeagueAction({
      leagueId: league.id,
      action: "league.updated",
      entityType: "league",
      entityId: league.id,
      oldValue: {
        name: league.name, status: league.status, visibility: league.visibility,
        rating_eligible: league.rating_eligible,
      },
      newValue: patch,
    });
    toast.success("League updated");
    setSaving(false);
    await onRefresh();
    onMutated();
  };

  const archive = async () => {
    if (saving) return;
    setSaving(true);
    const { data, error } = await supabase
      .from("leagues" as never)
      .update({ status: "archived" } as never)
      .eq("id", league.id).eq("updated_at", league.updated_at).select('id').maybeSingle();
    if (error || !data) {
      toast.error(error?.message ?? "League was not archived. Reload to review the latest settings.", !error
        ? { action: { label: "Reload", onClick: () => void onRefresh() } } : undefined);
      setSaving(false);
      return;
    }
    await logLeagueAction({
      leagueId: league.id,
      action: "league.archived",
      entityType: "league",
      entityId: league.id,
      oldValue: { status: league.status },
      newValue: { status: "archived" },
    });
    toast.success("League archived");
    setSaving(false);
    await onRefresh();
    onMutated();
  };

  return (
    <div className="space-y-6">
      {league.league_type === "ladder" && ratingEligible && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2">
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>
            Verified games can affect PULSE Ratings. This setting applies to future scores only.
          </span>
        </div>
      )}

      {/* Main card — grouped form with sticky-looking save row */}
      <div className="rounded-xl border border-border/70 bg-card p-5 space-y-5">
        <FormSection label="Identity">
          <div className="grid gap-3 md:grid-cols-2">
            <FormRow label="League name" htmlFor="ov-name" required>
              <Input id="ov-name" maxLength={150} value={name}
                onChange={(e) => setName(e.target.value)}
                className={FIELD_H} />
            </FormRow>
            <FormRow label="Location" htmlFor="ov-location">
              <Input id="ov-location" value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Optional" className={FIELD_H} />
            </FormRow>
          </div>
          <FormRow label="Description" htmlFor="ov-desc">
            <Textarea id="ov-desc" rows={3} value={description}
              onChange={(e) => setDescription(e.target.value)} />
          </FormRow>
        </FormSection>

        <FormSection label="Status & visibility">
          <div className="grid gap-3 md:grid-cols-2">
            <FormRow label="Status">
              <SegmentedControl
                value={status}
                onChange={(v) => setStatus(v as LeagueStatus)}
                options={[
                  { value: "draft",    label: "Draft" },
                  { value: "active",   label: "Active" },
                  { value: "archived", label: "Archived" },
                ]}
              />
            </FormRow>
            <FormRow label="Visibility" hint={visibility === "public_future"
              ? "Eligible players can find an active league in Discover."
              : visibility === "private" ? "Share your invite code directly with players." : "Players can’t join by code or submit scores."}>
              <Select value={visibility} onValueChange={(v) => setVisibility(v as LeagueVisibility)}>
                <SelectTrigger aria-label="Visibility" className={FIELD_H}><SelectValue /></SelectTrigger>
                <SelectContent className="league-menu">
                  <SelectItem value="admin_only">Admin only</SelectItem>
                  <SelectItem value="private">Private</SelectItem>
                  <SelectItem value="public_future">Public</SelectItem>
                </SelectContent>
              </Select>
            </FormRow>
          </div>
        </FormSection>

        <FormSection label="Skill level">
          <p className="text-xs text-muted-foreground -mt-1">
            Set the suggested rating range for this league. Leave both fields blank to welcome all levels.
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            <FormRow label="Min rating" htmlFor="ov-skill-min">
              <Input id="ov-skill-min" type="number" inputMode="decimal"
                min="2" max="6" step="0.1" placeholder="e.g. 3.0"
                value={skillMin} onChange={(e) => setSkillMin(e.target.value)}
                className={FIELD_H} />
            </FormRow>
            <FormRow label="Max rating" htmlFor="ov-skill-max">
              <Input id="ov-skill-max" type="number" inputMode="decimal"
                min="2" max="6" step="0.1" placeholder="e.g. 3.5"
                value={skillMax} onChange={(e) => setSkillMax(e.target.value)}
                className={FIELD_H} />
            </FormRow>
          </div>
          <SkillRangeBar
            min={skillMin.trim() ? Number(skillMin) : null}
            max={skillMax.trim() ? Number(skillMax) : null}
          />
        </FormSection>

        <FormSection label="Participation">
          <div className="grid gap-3 md:grid-cols-2">
            {league.league_type === 'ladder' && <ToggleCard
              label="Rating-eligible"
              desc="Verified ladder games feed PULSE Ratings."
              checked={ratingEligible} onChange={setRatingEligible}
            />}
            <ToggleCard
              label="Guests allowed"
              desc="Advertise that guests are welcome. Players still need a PULSE account to enroll or score."
              checked={guestsAllowed} onChange={setGuestsAllowed}
            />
          </div>
        </FormSection>

        {/* Save row */}
        <div className="flex flex-wrap gap-2 items-center justify-between pt-3 border-t border-border/40">
          <Button
            onClick={() => save()} disabled={!dirty || saving}
            className={cn(
              "h-11 font-bold uppercase tracking-wide px-6",
              dirty && "shadow-[0_2px_8px_-2px_hsl(var(--primary)/0.4)]",
            )}
          >
            {saving ? "Saving…" : dirty ? "Save changes" : "Saved"}
          </Button>
          <AlertDialog open={confirmStatusArchive} onOpenChange={(o) => { if (!o) setConfirmStatusArchive(false); }}>
            <AlertDialogContent className="league-menu w-[calc(100%-2rem)] rounded-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto">
              <AlertDialogHeader>
                <AlertDialogTitle>Archive this league?</AlertDialogTitle>
                <AlertDialogDescription>
                  You set the status to Archived. Archived leagues stay in the database
                  and remain admin-only, but move out of the default list view. You can
                  un-archive from the status dropdown.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={async () => { setConfirmStatusArchive(false); await save({ archiveConfirmed: true }); }}>
                  Archive league
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          {league.status !== "archived" && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" className="text-muted-foreground hover:text-destructive">
                  Archive league
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="league-menu w-[calc(100%-2rem)] rounded-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto">
                <AlertDialogHeader>
                  <AlertDialogTitle>Archive this league?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Archived leagues stay in the database and remain
                    admin-only, but move out of the default list view.
                    You can un-archive from the status dropdown.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={archive}>Archive</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>

      {/* Invite code — separated from the main league form since it has
          its own lifecycle (set / regenerate / clear) and doesn't
          participate in the dirty/save pattern above. */}
      <InviteCodeCard league={league} onMutated={() => { onMutated(); void onRefresh(); }} />

      {/* Optional skill-eligibility config (feature-flagged; renders nothing
          when disabled). Inactive foundation — saved but not enforced yet. */}
      <LeagueEligibilitySettings league={league} />
    </div>
  );
}

/**
 * Small skill-range visualizer spanning the PULSE 2.0–5.5 window. When one
 * endpoint is missing we skip the bar (a half-open range reads oddly).
 */
function SkillRangeBar({ min, max }: { min: number | null; max: number | null }) {
  const bothSet = min !== null && max !== null && Number.isFinite(min) && Number.isFinite(max);
  if (!bothSet) {
    return (
      <div className="text-xs text-muted-foreground mt-1">
        {min == null && max == null
          ? "Open to all skill levels"
          : `Skill ${min != null ? min.toFixed(1) : "—"} – ${max != null ? max.toFixed(1) : "—"}`}
      </div>
    );
  }
  const LO = 2.0, HI = 5.5;
  const pctFrom = Math.max(0, Math.min(1, (min - LO) / (HI - LO))) * 100;
  const pctTo = Math.max(0, Math.min(1, (max - LO) / (HI - LO))) * 100;
  const width = Math.max(4, pctTo - pctFrom);
  return (
    <div className="mt-1.5">
      <div className="relative h-1.5 rounded-full bg-muted overflow-hidden">
        <div className="absolute h-full rounded-full bg-primary/70"
          style={{ left: `${pctFrom}%`, width: `${width}%` }} />
      </div>
      <div className="text-[10px] font-mono text-muted-foreground mt-1 flex justify-between">
        <span className="font-bold text-foreground">{min.toFixed(1)}</span>
        <span className="opacity-70">skill</span>
        <span className="font-bold text-foreground">{max.toFixed(1)}</span>
      </div>
    </div>
  );
}

function ToggleCard({
  label, desc, checked, onChange,
}: {
  label: string;
  desc: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label
      className={cn(
        "flex items-center justify-between gap-3 rounded-lg border p-3 cursor-pointer transition-colors",
        checked
          ? "border-primary/40 bg-primary/5"
          : "border-border/70 bg-card hover:border-border",
      )}
    >
      <div className="min-w-0">
        <div className="text-sm font-semibold">{label}</div>
        <div className="text-xs text-muted-foreground mt-0.5">{desc}</div>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}
