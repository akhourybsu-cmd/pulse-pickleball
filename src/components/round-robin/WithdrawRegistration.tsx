import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { withAuthDeadline } from "@/lib/authDeadline";
import { RoundRobinButton as Button } from "./RoundRobinButton";

interface Props {
  eventId: string;
  name: string;
  waitlisted?: boolean;
  onCancel: () => void;
  onLeft: () => void;
}

export function WithdrawRegistration({ eventId, name, waitlisted, onCancel, onLeft }: Props) {
  const cache = useQueryClient();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function withdraw() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await withAuthDeadline(signal => supabase.rpc("rr_withdraw_registration", {
        p_event_id: eventId, p_expected_registration: waitlisted ? "waitlisted" : "confirmed",
      }).abortSignal(signal));
      if (result.error) throw result.error;
      if (result.data !== true) throw new Error();
      toast.success(waitlisted ? "You left the waitlist" : `You left ${name}`);
      onLeft();
    } catch (failure) {
      const message = (failure as { message?: string })?.message;
      setError(message && /^(Withdrawals|Your registration changed|Manage this booking|Sign in)/.test(message)
        ? message : "Couldn’t confirm your withdrawal. Check your registration before trying again.");
    } finally {
      pending.current = false;
      setBusy(false);
      // Refresh even if the acknowledgement was lost. Never retry a write automatically.
      for (const queryKey of [["player-round-robins"], ["available-round-robin-events"],
        ["round-robin-entry", eventId], ["event-registrations", eventId]]) {
        void cache.invalidateQueries({ queryKey });
      }
    }
  }

  return <AlertDialog open onOpenChange={next => { if (!next && !pending.current) onCancel(); }}>
    <AlertDialogContent className="grid-cols-1">
      <AlertDialogHeader>
        <AlertDialogTitle>{waitlisted ? "Leave this waitlist?" : "Leave this round robin?"}</AlertDialogTitle>
        <AlertDialogDescription className="break-words">
          You’ll give up your {waitlisted ? "waitlist position" : "playing spot"} in {name}. You’ll need to register again to rejoin.
        </AlertDialogDescription>
      </AlertDialogHeader>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <AlertDialogFooter className="gap-2">
        <AlertDialogCancel disabled={busy}>Keep my place</AlertDialogCancel>
        <Button variant="destructive" onClick={() => void withdraw()} busy={busy}>
          {busy ? "Leaving…" : waitlisted ? "Leave waitlist" : "Leave event"}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
