import { CalendarDays, CheckCircle2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { LeagueSession } from "@/lib/leagues/types";
import { sessionOrder, type sessionProgress } from "@/lib/leagues/weeklyPlay";

export function LeagueSessionPicker({
  sessions,
  selected,
  onChange,
  allLabel = "All sessions",
}: {
  sessions: LeagueSession[];
  selected?: LeagueSession;
  onChange: (id?: string) => void;
  allLabel?: string;
}) {
  if (!sessions.length) return null;
  return (
    <Select value={selected?.id ?? "all"} onValueChange={(id) => onChange(id === "all" ? undefined : id)}>
      <SelectTrigger
        aria-label="Session filter"
        className="lg-field h-auto min-h-11 min-w-0 gap-2 rounded-xl bg-card text-left [&>span]:line-clamp-2 [&>svg]:shrink-0"
      >
        <CalendarDays className="size-4 text-primary" aria-hidden />
        <span className="min-w-0 flex-1 text-sm font-semibold [overflow-wrap:anywhere]">
          <SelectValue />
        </span>
      </SelectTrigger>
      <SelectContent className="league-menu max-w-[calc(100vw-2rem)]">
        <SelectItem value="all" className="min-h-11">
          {allLabel}
        </SelectItem>
        {sessionOrder(sessions).map((s) => (
          <SelectItem key={s.id} value={s.id} className="min-h-11 [overflow-wrap:anywhere]">
            {s.name}
            {s.scheduled_date && ` · ${format(parseISO(s.scheduled_date), "MMM d")}`}
            {s.status === "published" ? "" : ` · ${s.status}`}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function LeagueProgress({ progress }: { progress: ReturnType<typeof sessionProgress> }) {
  const { confirmed, total, review, scheduled } = progress;
  if (!total) return null;
  return (
    <div className="min-w-0 space-y-2 text-xs tabular-nums text-muted-foreground">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="inline-flex items-center gap-1 font-semibold text-foreground">
          <CheckCircle2 className="size-3.5 text-primary" aria-hidden />
          {confirmed} of {total} confirmed
        </span>
        {review > 0 && (
          <span className="font-semibold text-amber-800 dark:text-amber-300">{review} in review</span>
        )}
        {scheduled > 0 && <span>{scheduled} to play</span>}
      </div>
      <div aria-hidden className="flex h-1 overflow-hidden rounded-full bg-muted">
        <span
          className="bg-primary motion-safe:transition-[width]"
          style={{ width: (100 * confirmed) / total + "%" }}
        />
        <span
          className="bg-amber-500 motion-safe:transition-[width]"
          style={{ width: (100 * review) / total + "%" }}
        />
      </div>
    </div>
  );
}
