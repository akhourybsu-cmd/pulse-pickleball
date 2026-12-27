import { courtReviewKey, type ReviewedCourt } from "./scoreSubmission";
import { countsTowardScore } from "./standings";

type ReviewEvent = {
  id: string;
  schedule_version: number;
  current_round: number | null;
  num_rounds: number;
  status: string;
  voided: boolean;
};

export function completionReview(event: ReviewEvent, rows: ReviewedCourt[]) {
  const courts = rows.filter(row => !row.is_bye && !row.voided_at && !row.superseded_by_schedule_id)
    .sort((a, b) => a.round_no - b.round_no || a.court_no - b.court_no || a.id.localeCompare(b.id));
  const rounds = new Map<number, { round: number; scored: number; pending: number[]; excluded: number }>();
  let scored = 0, pending = 0, excluded = 0;
  for (const court of courts) {
    const group = rounds.get(court.round_no) ?? { round: court.round_no, scored: 0, pending: [] as number[], excluded: 0 };
    rounds.set(court.round_no, group);
    if (court.abandoned) {
      group.excluded++;
      excluded++;
    } else if (countsTowardScore(court)) {
      group.scored++;
      scored++;
    } else {
      group.pending.push(court.court_no);
      pending++;
    }
  }

  // Stable across polling and name/avatar hydration. A different pairing or a
  // correction to an already recorded result matters even if the totals agree.
  const key = JSON.stringify([
    event.id, event.status, event.voided, event.schedule_version, event.current_round, event.num_rounds,
    courts.map(row => [courtReviewKey(row, event.schedule_version), !!row.abandoned]),
  ]);
  return { key, scored, pending, excluded, rounds: [...rounds.values()] };
}
