import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Palette, ImagePlus, Check, ArrowUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LeagueScope } from "@/components/leagues/_leagueScope";
import { LeagueDetailBanner } from "@/components/leagues/LeagueIdentity";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { VenueImagePositionEditor } from "@/components/venue/VenueImagePositionEditor";
import { useImageUpload } from "@/hooks/useImageUpload";
import { supabase } from "@/integrations/supabase/client";
import { getErrorMessage } from "@/lib/getErrorMessage";
import { normalizeHex } from "@/lib/venues/branding";
import { leagueIdentity, LEAGUE_PALETTES, type LeagueBrand } from "@/lib/leagues/branding";
import type { League } from "@/lib/leagues/types";

const colorFields = [
  ["primary_color", "Primary color", "Buttons and tabs"],
  ["secondary_color", "Header color", "Court background"],
  ["accent_color", "Accent color", "Header details"],
] as const;

export function BrandingTab({
  league,
  onRefresh,
}: {
  league: League;
  onRefresh: () => void | Promise<void>;
}) {
  const client = useQueryClient();
  const [saved, setSaved] = useState<LeagueBrand>(league.branding ?? {});
  const [draft, setDraft] = useState<LeagueBrand>(league.branding ?? {});
  const [saving, setSaving] = useState(false);
  const { uploadImage, uploading } = useImageUpload({
    bucket: "league-branding",
    folder: league.id,
    maxSizeMB: 8,
    maxDimension: 1920,
  });
  const preview = useRef<HTMLElement>(null);
  const [panel, setPanel] = useState("colors");
  const auto = leagueIdentity({ id: league.id });
  const automatic = colorFields.every(([key]) => draft[key] === undefined);
  const invalidField = colorFields.find(([key]) => draft[key] !== undefined && !normalizeHex(draft[key]));
  const identity = leagueIdentity({ id: league.id, branding: draft });
  const busy = saving || uploading;
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const patch = (value: Partial<LeagueBrand>) =>
    setDraft((previous) => ({ ...previous, ...value }));

  function changeColor(key: typeof colorFields[number][0], value: string) {
    // Keep the other generated colors on the first manual edit.
    patch({ ...(automatic ? auto : {}), [key]: value });
  }

  function resetColors() {
    const next = { ...draft };
    for (const [key] of colorFields) delete next[key];
    setDraft(next);
  }

  async function upload(file: File, kind: "logo" | "cover") {
    const result = await uploadImage(file);
    if (result)
      patch({
        [`${kind}_url`]: result.url,
        [`${kind}_crop`]: { x: 50, y: 50, zoom: 1 },
      });
  }
  async function save() {
    if (busy) return;
    const branding = { ...draft };
    for (const [key] of colorFields) {
      if (branding[key] === undefined) continue;
      const color = normalizeHex(branding[key]);
      if (!color) {
        setPanel("colors");
        requestAnimationFrame(() => document.getElementById("league-" + key)?.focus());
        return;
      }
      branding[key] = color;
    }
    setSaving(true);
    try {
      const { error } = await supabase.rpc(
        "set_league_branding" as never,
        { p_league_id: league.id, p_branding: branding } as never
      );
      if (error) throw error;
      setSaved(branding);
      setDraft(branding);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["my-leagues"] }),
        client.invalidateQueries({ queryKey: ["player-league-detail"] }),
        client.invalidateQueries({ queryKey: ["browseable-leagues"] }),
        client.invalidateQueries({ queryKey: ["my-upcoming-league-matches"] }),
        client.invalidateQueries({ queryKey: ["league-invitation"] }),
        client.invalidateQueries({ queryKey: ["venue-occasions"] }),
        client.invalidateQueries({ queryKey: ["venue-competitions"] }),
      ]);
      await onRefresh();
      toast.success("League branding saved");
    } catch (error) {
      toast.error(
        getErrorMessage(
          error,
          "Could not save league branding. Please try again."
        )
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,.85fr)] xl:gap-6">
      <aside
        ref={preview}
        tabIndex={-1}
        aria-label="Branding preview"
        className="min-w-0 scroll-mt-[calc(var(--player-shell-header-height,65px)+5rem)] space-y-2 outline-none xl:sticky xl:top-24 xl:col-start-2 xl:row-start-1"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Live preview</h3>
          <span className="text-xs text-muted-foreground" role="status">
            {uploading ? "Uploading image…" : dirty ? "Unsaved changes" : "Current branding"}
          </span>
        </div>
        <LeagueScope brand={identity} className="!min-h-0 overflow-hidden rounded-2xl">
          <LeagueDetailBanner league={{ ...league, branding: draft }} variant="preview" />
        </LeagueScope>
      </aside>
      <fieldset disabled={busy} className="min-w-0 space-y-4 disabled:opacity-70">
        <Tabs value={panel} onValueChange={setPanel} className="min-w-0">
          <TabsList aria-label="Edit league branding" className="grid h-auto grid-cols-2">
            <TabsTrigger value="colors" className="min-h-11 gap-2 px-1">
              <Palette size={16} aria-hidden /> Colors
            </TabsTrigger>
            <TabsTrigger value="images" className="min-h-11 gap-2 px-1">
              <ImagePlus size={16} aria-hidden /> Images
            </TabsTrigger>
          </TabsList>
          <TabsContent value="colors" className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-2 min-[375px]:grid-cols-3">
              {[{ name: "Auto", ...auto }, ...LEAGUE_PALETTES].map(({ name, ...colors }) => {
                const selected = name === "Auto" ? automatic :
                  !automatic && colorFields.every(([key]) => normalizeHex(draft[key]) === colors[key]);
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => name === "Auto" ? resetColors() : patch(colors)}
                    aria-pressed={selected}
                    className="relative min-h-16 rounded-xl border border-border bg-card px-2.5 py-2 text-left transition-colors hover:bg-muted focus-visible:outline-primary aria-pressed:border-primary aria-pressed:bg-primary/5"
                  >
                    <span className="mb-1.5 flex -space-x-1" aria-hidden>
                      {colorFields.map(([key]) => (
                        <span key={key} className="h-5 w-5 rounded-full border border-card" style={{ backgroundColor: colors[key] }} />
                      ))}
                    </span>
                    {selected && <Check className="absolute right-2 top-2.5 h-4 w-4 text-primary" aria-hidden />}
                    <span className="block text-xs font-semibold">{name}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Auto picks a palette for this league. Changing colors keeps your images in place.
            </p>
            <div className="divide-y divide-border border-y">
              {colorFields.map(([key, label, hint]) => (
                <div key={key} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <label htmlFor={"league-" + key} className="text-sm font-semibold">
                    {label}
                    <span className="block text-xs font-normal text-muted-foreground">{hint}</span>
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="color"
                      aria-label={`Choose ${label.toLowerCase()}`}
                      value={identity[key]}
                      onChange={(e) => changeColor(key, e.target.value)}
                      className="h-11 w-11 cursor-pointer rounded-lg border bg-card p-1"
                    />
                    <Input
                      id={"league-" + key}
                      value={draft[key] ?? identity[key]}
                      onChange={(e) => changeColor(key, e.target.value)}
                      maxLength={7}
                      spellCheck={false}
                      aria-invalid={draft[key] !== undefined && !normalizeHex(draft[key])}
                      aria-describedby={invalidField?.[0] === key ? "league-color-error" : undefined}
                      className="h-11 w-[5.75rem] scroll-mt-40 px-2 font-mono text-base aria-[invalid=true]:border-destructive"
                    />
                  </div>
                </div>
              ))}
            </div>
            {invalidField && (
              <p id="league-color-error" role="alert" className="text-sm font-medium text-destructive">
                Enter a hex code like #2563eb for {invalidField[1].toLowerCase()}.
              </p>
            )}
            <p className="text-xs leading-relaxed text-muted-foreground">
              PULSE adjusts button and text contrast for light and dark mode.
            </p>
          </TabsContent>
          <TabsContent value="images" className="mt-4 min-w-0 space-y-4">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Choose a public logo or court photo for invitations and league pages. JPG, PNG, WebP or GIF up to 8 MB.
            </p>
            {(["logo", "cover"] as const).map((kind) => {
              const url = draft[`${kind}_url`];
              const label = kind === "logo" ? "Profile image" : "Cover image";
              return (
                <div key={kind} className="space-y-3 border-t pt-4">
                  <label
                    className="block text-sm font-medium"
                    htmlFor={`league-${kind}-upload`}
                  >
                    {label}
                  </label>
                  <Input
                    id={`league-${kind}-upload`}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="h-auto min-h-11 w-full min-w-0 max-w-full cursor-pointer overflow-hidden text-xs file:mr-3 file:rounded-md file:bg-muted file:px-3 file:py-1"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void upload(file, kind);
                    }}
                  />
                  {url ? (
                    <>
                      {kind === "logo" && (
                        <div className="grid gap-3 min-[400px]:grid-cols-2">
                          <label className="text-xs font-medium">
                            Image shape
                            <select
                              aria-label="Profile image shape"
                              className="mt-1 h-11 w-full rounded-lg border bg-card px-2 text-sm"
                              value={draft.logo_shape ?? "square"}
                              onChange={(e) =>
                                patch({
                                  logo_shape: e.target
                                    .value as LeagueBrand["logo_shape"],
                                })
                              }
                            >
                              <option value="square">Rounded square</option>
                              <option value="circle">Circle</option>
                            </select>
                          </label>
                          <label className="text-xs font-medium">
                            Image fit
                            <select
                              aria-label="Profile image fit"
                              className="mt-1 h-11 w-full rounded-lg border bg-card px-2 text-sm"
                              value={draft.logo_fit ?? "cover"}
                              onChange={(e) =>
                                patch({
                                  logo_fit: e.target
                                    .value as LeagueBrand["logo_fit"],
                                })
                              }
                            >
                              <option value="cover">Fill frame</option>
                              <option value="contain">Show full image</option>
                            </select>
                          </label>
                        </div>
                      )}
                      <VenueImagePositionEditor
                        src={url}
                        label={label}
                        kind={kind}
                        fit={
                          kind === "cover"
                            ? "cover"
                            : (draft.logo_fit ?? "cover")
                        }
                        shape={draft.logo_shape ?? "square"}
                        backgroundColor={identity.primary_color}
                        value={draft[`${kind}_crop`]}
                        onChange={(crop) => patch({ [`${kind}_crop`]: crop })}
                        disabled={busy}
                        saveHint="Save branding to apply."
                      />
                      <Button
                        variant="ghost"
                        className="min-h-11"
                        onClick={() =>
                          setDraft((previous) => {
                            const next = { ...previous };
                            delete next[`${kind}_url`];
                            delete next[`${kind}_crop`];
                            return next;
                          })
                        }
                      >
                        Remove {label.toLowerCase()}
                      </Button>
                    </>
                  ) : (
                    <div className="flex items-center gap-2 rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
                      <ImagePlus className="h-4 w-4 shrink-0" />
                      {kind === "logo"
                        ? "Your league initials appear until you add an image."
                        : "Your color palette and court artwork appear here."}
                    </div>
                  )}
                </div>
              );
            })}
          </TabsContent>
        </Tabs>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" className="h-11 w-11 shrink-0 p-0 xl:hidden"
            aria-label="Back to preview" onClick={() => {
              preview.current?.focus({ preventScroll: true });
              preview.current?.scrollIntoView({ block: "start" });
            }}>
            <ArrowUp size={16} aria-hidden />
          </Button>
          {dirty && (
            <Button variant="ghost" className="h-11 px-2" onClick={() => setDraft(saved)}>
              Discard
            </Button>
          )}
          <Button disabled={busy || !dirty} className="h-11 flex-1 px-3" onClick={() => void save()}>
            {saving ? "Saving…" : dirty ? "Save branding" : "Branding saved"}
          </Button>
        </div>
      </fieldset>
    </div>
  );
}
