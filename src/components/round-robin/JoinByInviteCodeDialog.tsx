import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Key, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RoundRobinButton as Button } from "@/components/round-robin/RoundRobinButton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { withAuthDeadline } from "@/lib/authDeadline";
import { parseRoundRobinInvite, roundRobinPath } from "@/lib/roundRobin/sharing";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialCode?: string;
  autoPreviewOnOpen?: boolean;
}

/** Code entry and legacy ?invite links lead to the same public event page. */
export function JoinByInviteCodeDialog({ open, onOpenChange, initialCode = "", autoPreviewOnOpen = false }: Props) {
  const navigate = useNavigate();
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  const pending = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const cancelRequest = useCallback(() => { request.current++; pending.current = false; }, []);
  const lookup = async (raw: string) => {
    if (pending.current) return;
    const parsed = parseRoundRobinInvite(raw);
    if (!parsed) {
      setError("Enter the host’s invite code or paste a PULSE Round Robin link.");
      return;
    }
    if ("path" in parsed) {
      onOpenChange(false);
      navigate(parsed.path);
      return;
    }
    pending.current = true;
    const current = ++request.current;
    setLoading(true); setError(null);
    try {
      const normalized = parsed.code;
      const { data, error: rpcError } = await withAuthDeadline(signal => supabase.rpc("preview_round_robin_by_code", { p_code: normalized }).abortSignal(signal));
      if (current !== request.current) return;
      if (rpcError) throw rpcError;
      const event = data?.[0];
      if (!event) throw new Error("Invalid invite code");
      onOpenChange(false);
      navigate(roundRobinPath(event.event_id, normalized));
    } catch (failure) {
      if (current === request.current) {
        const message = (failure as { message?: string })?.message;
        setError(message?.includes("Invalid invite code") ? "That code could not be found. Check it or ask the host for a new invitation." : "The event could not load. Please try again.");
      }
    } finally { if (current === request.current) { pending.current = false; setLoading(false); } }
  };
  useEffect(() => {
    setCode(initialCode); setError(null); setLoading(false);
    if (open && initialCode && autoPreviewOnOpen) void lookup(initialCode);
    return cancelRequest;
    // Opening the dialog is the intent; callback identity changes must not restart a lookup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialCode, autoPreviewOnOpen, cancelRequest]);
  return <Dialog open={open} onOpenChange={next => { if (!next) cancelRequest(); onOpenChange(next); }}>
    <DialogContent className="sm:max-w-md" onOpenAutoFocus={event => { event.preventDefault(); heading.current?.focus(); }}>
      <DialogHeader><DialogTitle ref={heading} tabIndex={-1} className="flex items-center gap-2 pr-6 outline-none"><Key className="h-5 w-5 text-primary" />Join a Round Robin</DialogTitle><DialogDescription>Paste a PULSE link or enter your host’s code to see the event before joining.</DialogDescription></DialogHeader>
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); if (code.trim() && !loading) void lookup(code); }}>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="rr-invite-code">Invite code or link</Label>
          <Input id="rr-invite-code" placeholder="XYZ-ABCD or paste a link" maxLength={2048}
            value={code} disabled={loading} autoComplete="off" autoCorrect="off" spellCheck={false}
            aria-invalid={!!error} aria-describedby={error ? "rr-invite-error" : undefined}
            onChange={e => { setCode(e.target.value); setError(null); }} className="h-14 text-base" />
        </div>
        {error && <p id="rr-invite-error" role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={!code.trim() || loading}>{loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{loading ? "Finding event…" : "View Event"}</Button>
      </form>
    </DialogContent>
  </Dialog>;
}
