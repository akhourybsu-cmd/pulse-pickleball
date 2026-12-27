import { useEffect, useRef, useState } from "react";
import { communityCodeFromInput } from "@/lib/communityShare";
import { QrCode, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { communityJoinMessage, communityJoinSucceeded, type CommunityJoinResult } from "@/lib/community/membership";

interface JoinGroupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onJoin: (code: string) => Promise<CommunityJoinResult | null>;
  onJoined?: (result: CommunityJoinResult & { group_id: string }) => void;
}

export function JoinGroupDialog({
  open,
  onOpenChange,
  onJoin,
  onJoined,
}: JoinGroupDialogProps) {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const generation = useRef(0);
  useEffect(() => {
    const currentGeneration = generation;
    currentGeneration.current++;
    busy.current = false;
    setLoading(false);
    setError("");
    setCode("");
    return () => {
      currentGeneration.current++;
    };
  }, [open]);

  const handleJoin = async () => {
    if (!code.trim() || busy.current) return;
    const inviteCode = communityCodeFromInput(code);
    if (!inviteCode) {
      setError("Enter an invite code or paste a PULSE community invitation.");
      return;
    }
    busy.current = true;
    const request = generation.current;
    setLoading(true);
    setError("");
    try {
      const result = await onJoin(inviteCode);
      if (request !== generation.current) return;
      if (result && communityJoinSucceeded(result)) {
        onOpenChange(false);
        setCode("");
        onJoined?.(result);
      } else {
        setError(communityJoinMessage(result ?? undefined) || "We could not join this community. Check the code and try again.");
      }
    } catch {
      if (request === generation.current)
        setError("We could not connect. Please try again.");
    } finally {
      if (request === generation.current) {
        busy.current = false;
        setLoading(false);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Guard on `loading` too — the submit button is already disabled
    // while loading, but holding Enter (or hitting it twice fast on a
    // slow network) would otherwise re-fire the RPC.
    if (e.key === "Enter" && code.trim() && !loading) {
      e.preventDefault();
      void handleJoin();
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy.current) onOpenChange(next); }}>
      <DialogContent
        onOpenAutoFocus={(event) => { event.preventDefault(); title.current?.focus(); }}
        className="max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] gap-3 overflow-y-auto rounded-2xl p-4 sm:max-w-md sm:p-6"
      >
        <DialogHeader className="pr-7 text-left">
          <DialogTitle ref={title} tabIndex={-1} className="flex items-center gap-2 focus:outline-none">
            <QrCode className="h-5 w-5" aria-hidden />
            Join a community
          </DialogTitle>
          <DialogDescription>
            Paste an invitation or enter a code. For a QR code, open your phone’s camera and scan it.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="code">Invite code or link</Label>
            <Input
              id="code"
              placeholder="A4K9-7P2M-6W3N"
              value={code}
              disabled={loading}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              onChange={(e) => { setCode(e.target.value); setError(""); }}
              onKeyDown={handleKeyDown}
              className="h-12 font-mono text-base"
              maxLength={1024}
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          <div className="flex gap-3">
            <Button
              variant="outline"
              className="min-h-11 flex-1"
              disabled={loading}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              className="min-h-11 flex-1"
              onClick={handleJoin}
              disabled={!code.trim() || loading}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Joining...
                </>
              ) : (
                "Join community"
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
