import { useLeagueSessionFilter } from "@/hooks/useLeagueSessionFilter";
import { useLeagueWorkspace } from "@/hooks/useLeagueWorkspace";
import { useLeagueSeasons } from "@/hooks/useLeagueSeasons";
import { validateSessionInputs } from "@/lib/leagues/operations";
import { leagueErrorMessage } from "@/lib/leagues/data";
import { useEffect, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { nextWeek, sessionOrder, sessionProgress } from "@/lib/leagues/weeklyPlay";
import { LeagueDateTile } from "@/components/leagues/PlayerLeagueStage";
import { leagueSessionTime } from "@/lib/leagues/sessionTime";
import { LeagueProgress } from "@/components/leagues/LeagueSessionPicker";
import "@/components/leagues/playerLeague.css";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/dialog";
import { Plus, CalendarClock, ChevronRight, CalendarPlus, MapPin, Pencil, Trophy } from "lucide-react";
import type { League, LeagueMatch, LeagueSession, SessionStatus } from "@/lib/leagues/types";
import { logLeagueAction } from "@/lib/leagues/audit";
import { cn } from "@/lib/utils";
import {
  EmptyState,
  TabSkeleton,
  LeagueTabProps,
  FormShell,
  FormSection,
  FormRow,
  FIELD_H,
  ChoiceGrid,
  SeasonSelect,
} from "./_shared";

export function SessionsTab({ league, dataVersion, onMutated, onNavigate }: LeagueTabProps) {
  const {
    seasons,
    season,
    seasonId,
    setSeasonId,
    loading: seasonsLoading,
    error: seasonsError,
    retry,
  } = useLeagueSeasons(league.id, dataVersion);
  const { sessions, matches, loading, error, reload } = useLeagueWorkspace(league.id, seasonId, dataVersion, [
    "sessions",
    "schedule",
  ]);
  const [editor, setEditor] = useState<{
    season: string;
    edit?: LeagueSession;
    copy?: LeagueSession;
    status?: SessionStatus;
  } | null>(null);
  const { selected } = useLeagueSessionFilter(sessions);
  const [highlight, setHighlight] = useState<string | null>(null);
  const finished = league.status === "archived" || season?.status === "completed" || season?.status === "archived";
  useEffect(() => {
    setEditor(null);
    setHighlight(null);
  }, [seasonId]);
  useEffect(() => {
    const focusId = highlight || selected?.id;
    if (!focusId) return;
    const row = document.getElementById("league-session-" + focusId);
    if (row) {
      row.focus({ preventScroll: true });
      row.scrollIntoView({ block: "nearest" });
    }
  }, [highlight, selected?.id]);

  if (seasonsError || error)
    return (
      <EmptyState
        title="Couldn't load this season"
        desc={leagueErrorMessage(seasonsError ?? error)}
        action={{
          label: "Try again",
          onClick: () => {
            void retry();
            void reload();
          },
        }}
      />
    );
  if (seasonsLoading || loading) return <TabSkeleton lines={3} />;
  if (!seasons.length)
    return (
      <EmptyState
        icon={<CalendarClock className="size-5" />}
        title="Create a season first"
        desc="Sessions live inside a season."
        action={onNavigate && { label: "Set up season", onClick: () => onNavigate("seasons") }}
      />
    );

  const grouped = new Map<string, LeagueMatch[]>();
  for (const m of matches) {
    if (!m.session_id) continue;
    const games = grouped.get(m.session_id) ?? [];
    games.push(m);
    grouped.set(m.session_id, games);
  }
  const ordered = sessionOrder(sessions);
  const previous = ordered
    .filter((s) => s.scheduled_date && s.status !== "canceled")
    .sort((a, b) => b.scheduled_date!.localeCompare(a.scheduled_date!))[0];
  const change = (next: typeof editor) => {
    setHighlight(null);
    setEditor(next);
  };

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center lg:flex-wrap">
        <SeasonSelect
          seasons={seasons}
          value={seasonId}
          onChange={setSeasonId}
          className="lg:w-auto lg:min-w-48 lg:flex-1"
        />
        {!finished && (
          <div className="flex flex-wrap gap-2">
            {previous && (
              <Button
                variant="outline"
                className="h-11 flex-1 gap-1.5 px-2 text-xs sm:px-4 sm:text-sm"
                onClick={() => change({ season: seasonId, copy: previous })}
              >
                <CalendarPlus aria-hidden />
                Plan next week
              </Button>
            )}
            <Button
              className="h-11 flex-1 gap-1.5 px-2 text-xs sm:px-4 sm:text-sm"
              onClick={() => change({ season: seasonId })}
            >
              <Plus aria-hidden />
              New session
            </Button>
          </div>
        )}
      </div>
      {!ordered.length ? (
        <EmptyState
          icon={<CalendarClock className="size-5" />}
          title="No sessions scheduled"
          desc={
            finished
              ? "This season has ended."
              : "Create a draft, schedule the games, then publish when the lineups are ready."
          }
        />
      ) : (
        <ul className="grid min-w-0 gap-3 xl:grid-cols-2">
          {ordered.map((s) => {
            const games = grouped.get(s.id) ?? [];
            const progress = sessionProgress(games);
            const ready = s.status === "published" && progress.total > 0 && progress.confirmed === progress.total;
            const draft = s.status === "draft";
            return (
              <li
                key={s.id}
                id={"league-session-" + s.id}
                tabIndex={-1}
                className={cn(
                  "flex min-w-0 scroll-mt-40 flex-col gap-3 rounded-2xl border border-border/70 bg-card p-3 outline-none sm:p-4",
                  highlight === s.id && "ring-2 ring-primary/60"
                )}
              >
                <div className="flex items-start gap-3">
                  <LeagueDateTile date={s.scheduled_date} />
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <SessionStatusBadge status={s.status} />
                      <span className="text-xs font-semibold text-muted-foreground">
                        {s.scheduled_date ? format(parseISO(s.scheduled_date), "EEE") : "Date pending"}
                        {s.start_time && " · " + leagueSessionTime(s.start_time)}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold leading-tight [overflow-wrap:anywhere]">{s.name}</h3>
                    {(s.location || s.court_count) && (
                      <p className="mt-1 flex items-start gap-1 text-xs text-muted-foreground">
                        <MapPin className="mt-px size-3.5 shrink-0" aria-hidden />
                        <span className="[overflow-wrap:anywhere]">
                          {[s.location, s.court_count && `${s.court_count} court${s.court_count === 1 ? "" : "s"}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </p>
                    )}
                  </div>
                  {!finished && (
                    <Button
                      variant="ghost"
                      className="size-11 shrink-0 p-0"
                      aria-label={`Edit ${s.name}`}
                      onClick={() => change({ season: seasonId, edit: s })}
                    >
                      <Pencil aria-hidden />
                    </Button>
                  )}
                </div>
                {progress.total ? (
                  <LeagueProgress progress={progress} />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {games.length ? "All matches canceled" : "No matches yet"}
                  </p>
                )}
                {draft && <p className="text-xs text-muted-foreground">Hidden from players until published.</p>}
                <div className="mt-auto flex flex-wrap gap-2">
                  <Button
                    variant={progress.review || !progress.total ? "default" : "outline"}
                    className="h-11 min-w-0 flex-1 gap-1 px-2 text-sm"
                    onClick={() => onNavigate?.("matches", s.id)}
                  >
                    {!games.length && !finished && draft ? "Plan matches" : "Matches"} <ChevronRight aria-hidden />
                  </Button>
                  {!finished && (draft || ready) ? (
                    <Button
                      variant={progress.total ? "default" : "outline"}
                      className="h-11 flex-1 px-2"
                      onClick={() =>
                        change({ season: seasonId, edit: s, status: draft ? "published" : "completed" })
                      }
                    >
                      {draft ? "Publish" : "Finish session"}
                    </Button>
                  ) : (
                    progress.confirmed > 0 && (
                      <Button
                        variant="ghost"
                        className="h-11 flex-1 gap-1.5 px-2"
                        onClick={() => onNavigate?.("standings", s.id)}
                      >
                        <Trophy aria-hidden />
                        Standings
                      </Button>
                    )
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editor && editor.season === seasonId && !finished && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setEditor(null);
          }}
        >
          <SessionEditor
            mode={editor.edit ? "edit" : "create"}
            league={league}
            seasonId={seasonId}
            initial={editor.edit ?? null}
            copy={editor.copy}
            statusOverride={editor.status}
            matches={grouped.get(editor.edit?.id ?? "") ?? []}
            onDone={async (saved) => {
              await reload();
              setEditor(null);
              setHighlight(saved.id);
              onMutated();
            }}
          />
        </Dialog>
      )}
    </div>
  );
}

function SessionStatusBadge({ status }: { status: SessionStatus }) {
  const tone =
    status === "published"
      ? "bg-primary/15 text-primary"
      : status === "completed"
      ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
      : status === "canceled"
      ? "bg-destructive/15 text-destructive"
      : "bg-muted text-muted-foreground";
  return (
    <span className={cn("text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded", tone)}>
      {status}
    </span>
  );
}

function SessionEditor({
  mode,
  league,
  seasonId,
  initial,
  onDone,
  copy,
  statusOverride,
  matches,
}: {
  mode: "create" | "edit";
  league: League;
  seasonId: string;
  initial: LeagueSession | null;
  copy?: LeagueSession;
  statusOverride?: SessionStatus;
  matches: LeagueMatch[];
  onDone: (session: LeagueSession) => Promise<void>;
}) {
  const defaults = copy ? nextWeek(copy) : initial;
  const savingRef = useRef(false);
  const [problem, setProblem] = useState("");
  const [name, setName] = useState(defaults?.name ?? "");
  const [scheduledDate, setScheduledDate] = useState(defaults?.scheduled_date ?? "");
  const [startTime, setStartTime] = useState(defaults?.start_time ?? "");
  const [endTime, setEndTime] = useState(defaults?.end_time ?? "");
  const [courtCount, setCourtCount] = useState(defaults?.court_count?.toString() ?? "");
  const [location, setLocation] = useState(defaults?.location ?? league.location ?? "");
  const [status, setStatus] = useState<SessionStatus>(statusOverride ?? defaults?.status ?? "draft");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (savingRef.current) return;
    if (!name.trim()) {
      setProblem("Name is required");
      return;
    }
    const inputError = validateSessionInputs(startTime, endTime, courtCount);
    if (inputError) {
      setProblem(inputError);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setProblem("");
    try {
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
      const q =
        mode === "create"
          ? supabase
              .from("league_sessions" as never)
              .insert(payload as never)
              .select()
              .single()
          : supabase
              .from("league_sessions" as never)
              .update(payload as never)
              .eq("id", initial!.id)
              .eq("updated_at", initial!.updated_at)
              .select()
              .maybeSingle();
      const { data, error } = await q;
      if (error) throw error;
      if (!data) {
        setProblem("This session changed. Reopen it to review the latest schedule.");
        return;
      }
      const saved = data as unknown as LeagueSession;
      await logLeagueAction({
        leagueId: league.id,
        seasonId,
        action: mode === "create" ? "session.created" : "session.updated",
        entityType: "session",
        entityId: saved.id,
        oldValue: initial ? { name: initial.name, status: initial.status } : null,
        newValue: payload,
      });
      toast.success(
        initial?.status !== status && status === "published"
          ? "Session published to players"
          : status === "completed"
          ? "Session finished"
          : mode === "create"
          ? "Session created"
          : "Session updated"
      );
      await onDone(saved);
    } catch (error) {
      setProblem(leagueErrorMessage(error));
    } finally {
      setSaving(false);
      savingRef.current = false;
    }
  };

  return (
    <FormShell
      icon={<CalendarClock className="w-5 h-5" />}
      tone="primary"
      kicker="League schedule"
      title={copy ? "Plan next week" : mode === "create" ? "New session" : "Edit session"}
      subtitle={
        copy
          ? "Check the new date. Lineups and scores stay with the previous session."
          : mode === "create"
          ? "Plan in draft, then publish to players."
          : undefined
      }
      primaryLabel={
        status === "published" && initial?.status !== status
          ? "Publish session"
          : status === "completed" && initial?.status !== status
          ? "Finish session"
          : mode === "create"
          ? "Create session"
          : "Save changes"
      }
      error={problem}
      primaryLoading={saving}
      primaryDisabled={!name.trim()}
      onPrimary={submit}
    >
      {initial && scheduledDate !== initial.scheduled_date && matches.some((m) => m.scheduled_time) && (
        <p role="alert" className="text-sm font-medium text-amber-800 dark:text-amber-300">
          Games with their own start times keep their original dates. Update those games in Matches.
        </p>
      )}
      <FormSection label="Basics">
        <FormRow label="Session name" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Week 1" className={FIELD_H} />
        </FormRow>
        <FormRow label="Status">
          <ChoiceGrid
            value={status}
            onChange={(v) => setStatus(v as SessionStatus)}
            options={[
              { value: "draft", label: "Draft", desc: "Hidden from players" },
              { value: "published", label: "Published", desc: "Visible to enrolled players" },
              { value: "completed", label: "Completed", desc: "Night is done" },
              { value: "canceled", label: "Canceled", desc: "Called off" },
            ]}
          />
          <p className="text-xs text-muted-foreground">
            Before completing or canceling a session, finish or cancel its open matches. Reducing courts requires
            reassigning affected matches first.
          </p>
        </FormRow>
      </FormSection>

      <FormSection label="Schedule">
        <FormRow label="Date">
          <Input
            type="date"
            value={scheduledDate}
            onChange={(e) => setScheduledDate(e.target.value)}
            className={FIELD_H}
          />
        </FormRow>
        <div className="grid gap-3 min-[400px]:grid-cols-2">
          <FormRow label="Start time">
            <Input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className={FIELD_H}
            />
          </FormRow>
          <FormRow label="End time">
            <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={FIELD_H} />
          </FormRow>
        </div>
      </FormSection>

      <FormSection label="Venue">
        <div className="grid gap-3 min-[400px]:grid-cols-[6rem_minmax(0,1fr)]">
          <FormRow label="Courts">
            <Input
              type="number"
              min="1"
              value={courtCount}
              onChange={(e) => setCourtCount(e.target.value)}
              placeholder="4"
              className={FIELD_H}
            />
          </FormRow>
          <FormRow label="Location">
            <Input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className={FIELD_H}
              placeholder="Optional"
            />
          </FormRow>
        </div>
      </FormSection>
    </FormShell>
  );
}
