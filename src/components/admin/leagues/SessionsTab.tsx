import { useLeagueWorkspace } from '@/hooks/useLeagueWorkspace';
import { useLeagueSeasons } from '@/hooks/useLeagueSeasons';
import { validateSessionInputs } from '@/lib/leagues/operations';
import { leagueErrorMessage } from '@/lib/leagues/data';
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Plus, Calendar as CalendarIcon, ChevronRight, CalendarClock, Clock,
} from "lucide-react";
import type {
  League, LeagueSeason, LeagueSession, SessionStatus,
} from "@/lib/leagues/types";
import { logLeagueAction } from "@/lib/leagues/audit";
import { cn } from "@/lib/utils";
import {
  EmptyState, TabSkeleton, LeagueTabProps,
  FormShell, FormSection, FormRow, FIELD_H, ChoiceGrid, SeasonSelect,
} from "./_shared";

/** "YYYY-MM-DD" → { month:"Jul", day:"19" } for the gameday date tile. */
function fmtDateTile(dateStr: string | null): { month: string; day: string } | null {
  if (!dateStr) return null;
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return {
    month: d.toLocaleDateString(undefined, { month: "short" }),
    day: String(d.getDate()),
  };
}
/** "18:00:00" → "18:00". */
function fmtTime(t: string | null): string {
  return t ? t.slice(0, 5) : "";
}

export function SessionsTab({ league, dataVersion, onMutated }: LeagueTabProps) {
  const { seasons, seasonId, setSeasonId, loading: seasonsLoading, error: seasonsError, retry } = useLeagueSeasons(league.id, dataVersion);
  const { sessions, loading: rowsLoading, error: rowsError, reload } = useLeagueWorkspace(league.id, seasonId, dataVersion, ['sessions']);
  const loading = seasonsLoading || rowsLoading;
  const error = seasonsError ?? rowsError;

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<LeagueSession | null>(null);



  if (error) return <EmptyState title="Couldn't load this season" desc={leagueErrorMessage(error)} action={{ label: 'Try again', onClick: () => { void retry(); void reload(); } }} />;
  if (loading) return <TabSkeleton lines={3} />;
  if (seasons.length === 0) {
    return (
      <EmptyState
        icon={<CalendarClock className="w-5 h-5" />}
        title="Create a season first"
        desc="Sessions live inside a season."
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <SeasonSelect seasons={seasons} value={seasonId} onChange={setSeasonId} className="flex-1" />
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="h-11 px-4 shrink-0 font-bold"><Plus className="w-4 h-4 mr-1.5" />New session</Button>
          </DialogTrigger>
          {createOpen && seasonId && (
            <SessionEditor
              mode="create"
              league={league} seasonId={seasonId} initial={null}
              onDone={async () => { setCreateOpen(false); await reload(); onMutated(); }}
            />
          )}
        </Dialog>
      </div>

      {sessions.length === 0 ? (
        <EmptyState
          icon={<CalendarIcon className="w-5 h-5" />}
          title="No sessions scheduled"
          desc="Add the first session to lay out your league calendar."
        />
      ) : (
        <ul className="space-y-2">
          {sessions.map((s) => {
            const tile = fmtDateTile(s.scheduled_date);
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setEditing(s)}
                  className="group w-full text-left rounded-xl border border-border/70 bg-card hover:border-primary/40 hover:shadow-md transition-all overflow-hidden"
                >
                  <div className="flex items-stretch">
                    {/* Gameday date tile */}
                    <div className="flex flex-col items-center justify-center w-16 shrink-0 border-r border-border/50 bg-gradient-to-br from-violet-500/10 to-transparent py-2">
                      {tile ? (
                        <>
                          <span className="text-[10px] font-black uppercase tracking-wider text-violet-500">
                            {tile.month}
                          </span>
                          <span className="text-2xl font-black tabular-nums leading-none">
                            {tile.day}
                          </span>
                        </>
                      ) : (
                        <CalendarIcon className="w-5 h-5 text-muted-foreground" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 p-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold truncate">{s.name}</span>
                        <SessionStatusBadge status={s.status} />
                      </div>
                      <div className="text-xs text-muted-foreground mt-1 flex items-center gap-x-2 gap-y-0.5 flex-wrap">
                        {s.start_time && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {fmtTime(s.start_time)}{s.end_time ? `–${fmtTime(s.end_time)}` : ""}
                          </span>
                        )}
                        {s.court_count && <span>{s.court_count} court{s.court_count === 1 ? "" : "s"}</span>}
                        {s.location && <span className="truncate">{s.location}</span>}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-center mr-3 group-hover:translate-x-0.5 group-hover:text-primary transition-all" />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
          <SessionEditor
            mode="edit"
            league={league} seasonId={seasonId as string}
            initial={editing}
            onDone={async () => { setEditing(null); await reload(); onMutated(); }}
          />
        </Dialog>
      )}
    </div>
  );
}

function SessionStatusBadge({ status }: { status: SessionStatus }) {
  const tone =
    status === "published" ? "bg-primary/15 text-primary" :
    status === "completed" ? "bg-emerald-500/15 text-emerald-500" :
    status === "canceled" ? "bg-destructive/15 text-destructive" :
    "bg-muted text-muted-foreground";
  return (
    <span className={cn(
      "text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded",
      tone,
    )}>{status}</span>
  );
}

function SessionEditor({
  mode, league, seasonId, initial, onDone,
}: {
  mode: "create" | "edit";
  league: League;
  seasonId: string;
  initial: LeagueSession | null;
  onDone: () => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [scheduledDate, setScheduledDate] = useState(initial?.scheduled_date ?? "");
  const [startTime, setStartTime] = useState(initial?.start_time ?? "");
  const [endTime, setEndTime] = useState(initial?.end_time ?? "");
  const [courtCount, setCourtCount] = useState(initial?.court_count?.toString() ?? "");
  const [location, setLocation] = useState(initial?.location ?? league.location ?? "");
  const [status, setStatus] = useState<SessionStatus>(initial?.status ?? "draft");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (saving) return;
    if (!name.trim()) { toast.error("Name is required"); return; }
    const inputError = validateSessionInputs(startTime, endTime, courtCount);
    if (inputError) { toast.error(inputError); return; }
    setSaving(true);
    const payload = {
      league_id: league.id,
      season_id: seasonId,
      name: name.trim(),
      scheduled_date: scheduledDate || null,
      start_time: startTime || null,
      end_time: endTime || null,
      court_count: courtCount ? Number(courtCount) : null,
      location: location.trim() || null,
      status,
    };
    const q = mode === "create"
      ? supabase.from("league_sessions" as never).insert(payload as never).select().single()
      : supabase.from("league_sessions" as never).update(payload as never).eq("id", initial!.id).select().single();
    const { data, error } = await q;
    if (error || !data) { toast.error(error?.message ?? "Save failed"); setSaving(false); return; }
    const saved = data as unknown as LeagueSession;
    await logLeagueAction({
      leagueId: league.id, seasonId,
      action: mode === "create" ? "session.created" : "session.updated",
      entityType: "session", entityId: saved.id,
      oldValue: initial ? { name: initial.name, status: initial.status } : null,
      newValue: payload,
    });
    toast.success(mode === "create" ? "Session created" : "Session updated");
    setSaving(false);
    await onDone();
  };

  return (
    <FormShell
      icon={<CalendarClock className="w-5 h-5" />}
      tone="violet"
      kicker={mode === "create" ? "New session" : "Session"}
      title={mode === "create" ? "New session" : "Edit session"}
      subtitle={mode === "create"
        ? "One night of play. Publishing surfaces it to enrolled players."
        : `Editing ${initial!.name}`}
      primaryLabel={mode === "create" ? "Create session" : "Save changes"}
      primaryLoading={saving}
      primaryDisabled={!name.trim()}
      onPrimary={submit}
    >
      <FormSection label="Basics">
        <FormRow label="Session name" required>
          <Input value={name} onChange={(e) => setName(e.target.value)}
            placeholder="Week 1" className={FIELD_H} />
        </FormRow>
        <FormRow label="Status">
          <ChoiceGrid
            value={status}
            onChange={(v) => setStatus(v as SessionStatus)}
            options={[
              { value: "draft",     label: "Draft",     desc: "Hidden from players" },
              { value: "published", label: "Published", desc: "Visible to enrolled players" },
              { value: "completed", label: "Completed", desc: "Night is done" },
              { value: "canceled",  label: "Canceled",  desc: "Called off" },
            ]}
          />
          <p className="text-xs text-muted-foreground">Before completing or canceling a session, finish or cancel its open matches. Reducing courts requires reassigning affected matches first.</p>
        </FormRow>
      </FormSection>

      <FormSection label="Schedule">
        <FormRow label="Date">
          <Input type="date" value={scheduledDate}
            onChange={(e) => setScheduledDate(e.target.value)}
            className={FIELD_H} />
        </FormRow>
        <div className="grid gap-3 min-[400px]:grid-cols-2">
          <FormRow label="Start time">
            <Input type="time" value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className={FIELD_H} />
          </FormRow>
          <FormRow label="End time">
            <Input type="time" value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className={FIELD_H} />
          </FormRow>
        </div>
      </FormSection>

      <FormSection label="Venue">
        <div className="grid grid-cols-2 gap-3">
          <FormRow label="Courts">
            <Input type="number" min="1" value={courtCount}
              onChange={(e) => setCourtCount(e.target.value)}
              placeholder="4" className={FIELD_H} />
          </FormRow>
          <FormRow label="Location">
            <Input value={location} onChange={(e) => setLocation(e.target.value)}
              className={FIELD_H} placeholder="Optional" />
          </FormRow>
        </div>
      </FormSection>
    </FormShell>
  );
}
