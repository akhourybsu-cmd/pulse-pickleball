import { useEffect } from "react";
import { useViewState } from "@/hooks/useNavigationTrail";

/** null follows the event. A deliberately browsed round stays put across
 * tabs and refreshes until the host reaches it or the schedule changes. */
export function useRoundSelection(eventId: string, currentRound: number, rounds: number[]) {
  const [preview, setPreview] = useViewState<number | null>(`round-robin-round:${eventId}`, null);
  const available = preview !== null && rounds.includes(preview);
  useEffect(() => {
    if (preview !== null && rounds.length && (!available || preview === currentRound)) setPreview(null);
  }, [available, currentRound, preview, rounds.length, setPreview]);

  return {
    viewedRound: available ? preview : currentRound,
    viewRound: (round: number) => setPreview(round === currentRound ? null : round),
  };
}
