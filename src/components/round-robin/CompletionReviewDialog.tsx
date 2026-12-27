import { ChevronRight, Flag } from "lucide-react";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { completionReview } from "@/lib/roundRobin/completionReview";
import { RoundRobinButton as Button } from "./RoundRobinButton";

interface Props {
  name: string;
  review: ReturnType<typeof completionReview>;
  stale: boolean;
  loadError: string | null;
  busy: boolean;
  onCancel: () => void;
  onRefresh: () => void;
  onReview: () => void;
  onRound: (round: number) => void;
  onConfirm: () => void;
}

export function CompletionReviewDialog({
  name, review, stale, loadError, busy, onCancel, onRefresh, onReview, onRound, onConfirm,
}: Props) {
  const { pending, scored, excluded, rounds } = review;
  return (
    <AlertDialog open onOpenChange={next => { if (!next && !busy) onCancel(); }}>
      <AlertDialogContent className="min-w-0 grid-cols-1 gap-3 p-4 sm:p-6" aria-busy={busy}>
        <AlertDialogHeader className="min-w-0 text-left">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
            <Flag size={16} aria-hidden /><span className="truncate">{name}</span>
          </div>
          <AlertDialogTitle>Review event results</AlertDialogTitle>
          <AlertDialogDescription>
            Finishing closes live play. Only scored games count toward the final standings.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <dl className="grid grid-cols-3 rounded-2xl bg-muted py-3 text-center">
          {([["Scored", scored], ["Unscored", pending], ["Excluded", excluded]] as const).map(([label, count]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
              <dd className="text-xl font-bold tabular-nums">{count}</dd>
            </div>
          ))}
        </dl>
        {pending > 0 && <p className="rounded-xl border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm font-medium">
          {pending === 1 ? "1 unscored game will be skipped." : `${pending} unscored games will be skipped.`} Tap a round to check its courts.
        </p>}
        <div className="max-h-[min(31dvh,18rem)] divide-y overflow-y-auto overscroll-contain" aria-label="Review rounds" role="group">
          {rounds.map(group => (
            <button type="button" key={group.round} disabled={busy} onClick={() => onRound(group.round)}
              className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-muted focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-foreground">
              <span className="shrink-0 font-semibold">Round {group.round}</span>
              <span className="ml-auto min-w-0 text-right text-xs text-muted-foreground">
                {group.scored} scored{group.excluded > 0 && ` · ${group.excluded} excluded`}
                {group.pending.length > 0 && <span className="block font-medium text-foreground">Missing on {group.pending.length === 1 ? "court" : "courts"} {group.pending.join(", ")}</span>}
              </span>
              <ChevronRight size={16} className="shrink-0" aria-hidden />
            </button>
          ))}
        </div>
        {(loadError || stale) && <p role="alert" className="text-sm font-medium">{loadError || "The results changed. Check the updated totals before finishing."}</p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <AlertDialogCancel disabled={busy} className="m-0 min-h-11">Keep playing</AlertDialogCancel>
          {loadError ? <Button disabled={busy} onClick={onRefresh}>Refresh results</Button>
            : stale ? <Button disabled={busy} onClick={onReview}>Review updated results</Button>
            : <Button className="h-auto min-h-11 whitespace-normal text-center" busy={busy} disabled={!rounds.length} onClick={onConfirm}>
              {busy ? "Checking results…" : pending ? "Finish without missing scores" : "Finish event"}
            </Button>}
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
