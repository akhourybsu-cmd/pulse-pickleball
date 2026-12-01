import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Download, ImagePlus, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { downloadFile, shareFile } from "@/lib/share";
import {
  renderLeagueStandingsImage, STANDINGS_IMAGE_FORMATS, STANDINGS_IMAGE_MAX_COLUMNS,
  type StandingsImageFormat, type StandingsImageOptions,
} from "@/lib/leagues/standingsExportArt";
import type { StandingRow } from "@/lib/leagues/standings";
import type { LeagueGraphicPeriod } from "@/lib/leagues/weeklyGraphic";

const FORMATS: { id: StandingsImageFormat; label: string }[] = [
  { id: "portrait", label: "4:5 Portrait" },
  { id: "square", label: "1:1 Square" },
];

const COLUMNS = [
  { id: "wins", name: "Wins", label: "W" },
  { id: "losses", name: "Losses", label: "L" },
  { id: "pointsFor", name: "Total points", label: "PTS" },
  { id: "pointsAgainst", name: "Points allowed", label: "PA" },
  { id: "pointDiff", name: "Point differential", label: "+/−" },
  { id: "gamesPlayed", name: "Games played", label: "GP" },
  { id: "winPct", name: "Win percentage", label: "WIN %" },
] as const satisfies readonly { id: keyof StandingRow; name: string; label: string }[];

const RANKINGS = [
  { id: "league", label: "League ranking", title: "Standings" },
  { id: "pointsFor", label: "Total points", title: "Points leaders" },
  { id: "pointDiff", label: "Point differential", title: "Differential leaders" },
  { id: "winPct", label: "Win percentage", title: "Win rate leaders" },
] as const;

type ColumnId = (typeof COLUMNS)[number]["id"];
type RankingId = (typeof RANKINGS)[number]["id"];
const winPercent = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });

interface WeeklyGraphicProps {
  leagueName: string;
  seasonName: string;
  entrantLabel: "players" | "teams";
  periods: readonly LeagueGraphicPeriod[];
  loading: boolean;
  error: string | null;
  retry: () => void;
}

const SELECT_CLASS = "min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-2.5 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 sm:text-sm";

export function WeeklyGraphicDialog({ open, onOpenChange, ...props }: WeeklyGraphicProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" className="h-12 shrink-0 gap-2 rounded-xl px-3.5 font-semibold shadow-none sm:px-4">
          <ImagePlus className="h-4 w-4" aria-hidden />
          Create weekly graphic
        </Button>
      </DialogTrigger>
      {open && <WeeklyGraphicEditor {...props} />}
    </Dialog>
  );
}

function WeeklyGraphicEditor({ leagueName, seasonName, entrantLabel, periods, loading, error, retry }: WeeklyGraphicProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const formId = useId();
  const [format, setFormat] = useState<StandingsImageFormat>("portrait");
  const [requestedRows, setRequestedRows] = useState(10);
  const [periodId, setPeriodId] = useState("");
  const [rankingId, setRankingId] = useState<RankingId>("league");
  const [columnIds, setColumnIds] = useState<ColumnId[]>(["wins", "losses", "pointsFor"]);
  const [prepared, setPrepared] = useState<{ options: StandingsImageOptions; file: File }>();
  const [failedOptions, setFailedOptions] = useState<StandingsImageOptions>();
  const [sharing, setSharing] = useState(false);
  const period = periods.find((item) => item.id === periodId) ?? periods.find((item) => item.standings.length > 0) ?? periods[0];
  const rows = useMemo(() => {
    if (!period) return [];
    const standings = rankingId === "league"
      ? period.standings
      : [...period.standings].sort((a, b) => b[rankingId] - a[rankingId]);
    return standings.map((row, index) => ({
      rank: index + 1,
      name: row.teamName,
      values: {
        wins: row.wins, losses: row.losses, pointsFor: row.pointsFor, pointsAgainst: row.pointsAgainst,
        pointDiff: row.pointDiff > 0 ? `+${row.pointDiff}` : row.pointDiff,
        gamesPlayed: row.gamesPlayed, winPct: winPercent.format(row.winPct),
      },
    }));
  }, [period, rankingId]);
  const size = STANDINGS_IMAGE_FORMATS[format];
  const maxRows = Math.min(size.maxRows, rows.length);
  const rowCount = Math.min(requestedRows, maxRows);
  const selectedColumns = useMemo(() =>
    columnIds.flatMap((id) => COLUMNS.find((column) => column.id === id) ?? []),
  [columnIds]);

  const options = useMemo<StandingsImageOptions | undefined>(() => {
    if (!period || !rowCount || loading || error) return undefined;
    return {
      leagueName, seasonName, weekLabel: period.label, format, entrantLabel,
      title: RANKINGS.find((ranking) => ranking.id === rankingId)?.title,
      columns: selectedColumns, rows: rows.slice(0, rowCount), totalParticipants: rows.length,
    };
  }, [period, rowCount, loading, error, leagueName, seasonName, format, entrantLabel, rankingId, selectedColumns, rows]);

  useEffect(() => {
    if (!canvas || !options) return;
    let active = true;
    try {
      renderLeagueStandingsImage(canvas, options);
      canvas.toBlob((blob) => {
        if (!active) return;
        if (!blob) {
          setFailedOptions(options);
          return;
        }
        const name = [leagueName, options.weekLabel, format].join(" ")
          .normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
          .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 110);
        setPrepared({ options, file: new File([blob], `pulse-${name || "league-standings"}.png`, { type: "image/png" }) });
      }, "image/png");
    } catch {
      setFailedOptions(options);
    }
    return () => { active = false; };
  }, [canvas, options, leagueName, format]);

  const file = prepared?.options === options ? prepared?.file : undefined;
  const canShare = !!file && typeof navigator.share === "function" && navigator.canShare?.({ files: [file] });
  const exportImage = async (share: boolean) => {
    if (!file || sharing) return;
    setSharing(true);
    try {
      if (share) {
        const result = await shareFile(file, { title: `${leagueName} · ${period?.label ?? "Weekly standings"}` });
        if (result === "downloaded") toast.success("Graphic downloaded");
      } else {
        downloadFile(file);
        toast.success("Graphic downloaded");
      }
    } catch {
      toast.error("Couldn't export the graphic");
    } finally {
      setSharing(false);
    }
  };

  const toggleColumn = (id: ColumnId) => {
    setColumnIds((current) => current.includes(id)
      ? current.filter((column) => column !== id)
      : [...current, id]);
  };
  const moveColumn = (id: ColumnId, offset: number) => {
    setColumnIds((current) => {
      const index = current.indexOf(id);
      const target = index + offset;
      if (target < 0 || target >= current.length || index < 0) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  return (
    <DialogContent
      onOpenAutoFocus={(event) => { event.preventDefault(); titleRef.current?.focus(); }}
      className="league-menu flex max-h-[calc(100dvh-1rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-4xl sm:rounded-3xl"
    >
      <DialogHeader className="shrink-0 border-b border-border/70 px-4 pb-3 pt-4 pr-12 text-left sm:px-5 sm:pr-14">
        <DialogTitle ref={titleRef} tabIndex={-1} className="font-display text-lg leading-tight focus:outline-none sm:text-xl">
          Weekly standings graphic
        </DialogTitle>
        <DialogDescription>Turn this season’s confirmed scores into a graphic you can share.</DialogDescription>
      </DialogHeader>

      <div className="min-h-0 overflow-y-auto overscroll-contain">
        <div className="grid min-w-0 gap-4 p-4 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] md:items-start md:gap-5 sm:p-5">
          <div className="min-w-0 space-y-3">
            <div className="space-y-1.5">
              <label htmlFor={`${formId}-week`} className="block text-sm font-semibold">Week or session</label>
              <select id={`${formId}-week`} className={SELECT_CLASS} value={period?.id ?? ""} disabled={loading || !periods.length} onChange={(event) => setPeriodId(event.target.value)}>
                {!periods.length && <option value="">{loading ? "Loading weeks…" : "No weeks with results"}</option>}
                {periods.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="min-w-0 space-y-1.5">
                <label htmlFor={`${formId}-count`} className="block text-sm font-semibold">{entrantLabel === "teams" ? "Teams shown" : "Players shown"}</label>
                <select id={`${formId}-count`} className={SELECT_CLASS} value={rowCount} disabled={!maxRows} onChange={(event) => setRequestedRows(Number(event.target.value))}>
                  {!maxRows && <option value={0}>0</option>}
                  {Array.from({ length: maxRows }, (_, index) => index + 1).map((count) => <option value={count} key={count}>{count}</option>)}
                </select>
              </div>
              <div className="min-w-0 space-y-1.5">
                <label htmlFor={`${formId}-format`} className="block text-sm font-semibold">Image format</label>
                <select id={`${formId}-format`} className={SELECT_CLASS} value={format} onChange={(event) => setFormat(event.target.value as StandingsImageFormat)}>
                  {FORMATS.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}
                </select>
              </div>
            </div>

            <details className="group rounded-xl border border-border/80 bg-card">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                Ranking and columns
                <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground motion-safe:transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <div className="space-y-3 border-t border-border/70 p-3">
                <div className="space-y-1.5">
                  <label htmlFor={`${formId}-ranking`} className="block text-sm font-semibold">Rank by</label>
                  <select id={`${formId}-ranking`} className={SELECT_CLASS} value={rankingId} onChange={(event) => setRankingId(event.target.value as RankingId)}>
                    {RANKINGS.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}
                  </select>
                </div>
                <fieldset>
                  <legend className="mb-1.5 text-sm font-semibold">Stats to display</legend>
                  <p className="mb-1.5 text-xs text-muted-foreground">Use the arrows to set the column order.</p>
                  <ul className="divide-y divide-border/60">
                    {[...selectedColumns, ...COLUMNS.filter((column) => !columnIds.includes(column.id))].map((column, index) => {
                      const selected = columnIds.includes(column.id);
                      const blocked = selected ? columnIds.length === 1 : columnIds.length >= STANDINGS_IMAGE_MAX_COLUMNS;
                      return (
                        <li key={column.id} className="flex min-h-11 items-center justify-between gap-1">
                          <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 py-1 text-sm">
                            <input type="checkbox" className="h-4 w-4 shrink-0 accent-[hsl(var(--primary))]" checked={selected} disabled={blocked} onChange={() => toggleColumn(column.id)} />
                            {column.name}
                          </label>
                          {selected && <div className="flex shrink-0 items-center">
                            <Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label={`Move ${column.name} earlier`} disabled={index === 0} onClick={() => moveColumn(column.id, -1)}><ArrowUp className="h-4 w-4" aria-hidden /></Button>
                            <Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label={`Move ${column.name} later`} disabled={index === selectedColumns.length - 1} onClick={() => moveColumn(column.id, 1)}><ArrowDown className="h-4 w-4" aria-hidden /></Button>
                          </div>}
                        </li>
                      );
                    })}
                  </ul>
                </fieldset>
              </div>
            </details>
          </div>

          <section className="min-w-0 overflow-hidden rounded-2xl border border-border/80 bg-muted/50 p-3 sm:p-4" aria-labelledby={`${formId}-preview`}>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <h3 id={`${formId}-preview`} className="text-sm font-semibold">Graphic preview</h3>
              <span className="text-xs tabular-nums text-muted-foreground">{size.width} × {size.height} px</span>
            </div>
            {loading ? (
              <p role="status" className="rounded-xl bg-card p-4 text-sm text-muted-foreground">Loading weekly results…</p>
            ) : error ? (
              <div role="alert" className="space-y-3 rounded-xl bg-card p-4 text-sm">
                <p>{error}</p>
                <Button type="button" variant="outline" onClick={retry}>Try again</Button>
              </div>
            ) : !rows.length ? (
              <p role="status" className="rounded-xl bg-card p-4 text-sm text-muted-foreground">
                Confirm a match in this season to create a weekly graphic.
              </p>
            ) : (
              <>
                <canvas ref={setCanvas} width={size.width} height={size.height} className="mx-auto block h-auto w-full max-w-[26rem] rounded-lg shadow-md" aria-hidden />
                <table className="sr-only">
                  <caption>{period?.label} · {rowCount} of {rows.length} {entrantLabel}</caption>
                  <thead>
                    <tr><th scope="col">Rank</th><th scope="col">{entrantLabel === "teams" ? "Team" : "Player"}</th>{selectedColumns.map((column) => <th scope="col" key={column.id}>{column.name}</th>)}</tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, rowCount).map((row) => <tr key={row.rank}><td>{row.rank}</td><th scope="row">{row.name}</th>{selectedColumns.map((column) => <td key={column.id}>{row.values[column.id]}</td>)}</tr>)}
                  </tbody>
                </table>
                {failedOptions === options && <p role="alert" className="mt-2 text-sm text-destructive">The image could not be prepared on this device.</p>}
              </>
            )}
          </section>
        </div>
      </div>

      <DialogFooter className="shrink-0 flex-row gap-2 border-t border-border/70 bg-card px-4 py-3 sm:gap-2 sm:px-5">
        {canShare && (
          <Button type="button" variant="outline" className="min-h-11 min-w-0 flex-1 gap-1.5 rounded-xl sm:flex-none" disabled={sharing} onClick={() => void exportImage(true)}>
            <Share2 className="h-4 w-4 shrink-0" aria-hidden />
            Share
          </Button>
        )}
        <Button type="button" className="min-h-11 min-w-0 flex-1 gap-1.5 rounded-xl font-semibold shadow-none sm:flex-none" disabled={!file || sharing} onClick={() => void exportImage(false)}>
          <Download className="h-4 w-4 shrink-0" aria-hidden />
          Download PNG
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
