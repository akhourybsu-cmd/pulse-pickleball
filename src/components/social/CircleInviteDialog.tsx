import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Link2Off, Loader2, QrCode, RefreshCw, Share2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { withAuthDeadline } from "@/lib/authDeadline";
import { copyText, shareLink } from "@/lib/share";
import { circleInviteUrl, circleTokenPattern } from "@/lib/social/circleInvite";
import { supabase } from "@/integrations/supabase/client";

type Action = "open" | "replace" | "disable";
type Invitation = { url: string; expires: number };

async function manage(id: string, action: Action): Promise<Invitation | null> {
  const { data, error } = await withAuthDeadline(signal => supabase.rpc("manage_circle_invite", {
    p_group_id: id, p_action: action,
  }).abortSignal(signal));
  if (error) throw error;
  if (data && typeof data === "object" && !Array.isArray(data)) {
    if (data.status === "disabled" && action === "disable") return null;
    if (data.status === "ready" && typeof data.token === "string" && circleTokenPattern.test(data.token) &&
        typeof data.expires_at === "string" && Number.isFinite(Date.parse(data.expires_at))) {
      return { url: circleInviteUrl(data.token), expires: Date.parse(data.expires_at) };
    }
  }
  throw new Error("Could not confirm the invitation");
}

// Mount only when the owner requests an invite. Closing drops the secret,
// including on account switches. Never put it into the Circle or inbox cache.
export function CircleInviteDialog({ id, name, count, onClose }: {
  id: string; name: string; count: number; onClose: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const pending = useRef(false);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [confirm, setConfirm] = useState<Exclude<Action, "open"> | null>(null);
  const [sharing, setSharing] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [expired, setExpired] = useState(false);

  const change = useCallback(async (action: Action) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setFailed(false);
    setFeedback("");
    setConfirm(null);
    try {
      const result = await manage(id, action);
      setInvitation(result);
      setExpired(!!result && result.expires <= Date.now());
      if (action === "replace") setFeedback("New link ready. The old QR code and link are off.");
    } catch {
      // The server might have rotated the link even if the response was lost.
      setInvitation(null);
      setFailed(true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [id]);

  useEffect(() => { void change("open"); }, [change]);
  useEffect(() => {
    if (!invitation) return;
    const timer = setTimeout(() => setExpired(true), Math.max(0, invitation.expires - Date.now()));
    return () => clearTimeout(timer);
  }, [invitation]);

  const share = async (copy: boolean) => {
    if (!invitation || sharing) return;
    if (invitation.expires <= Date.now()) { setExpired(true); return; }
    setSharing(true);
    setFeedback("");
    try {
      if (copy) {
        await copyText(invitation.url);
        setFeedback("Link copied");
      } else {
        const result = await shareLink({
          title: "Join " + name,
          text: "Join " + name + " on PULSE for our next game!",
          url: invitation.url,
        });
        if (result === "copied") setFeedback("Invitation copied. Paste it into a message.");
      }
    } catch {
      setFeedback("Couldn’t share automatically. Select the link below to copy it.");
    } finally {
      setSharing(false);
    }
  };
  const full = count >= 32;

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[92dvh] w-[calc(100%-1.5rem)] gap-3 overflow-y-auto overscroll-contain rounded-3xl p-4 sm:max-w-sm sm:p-5"
      onOpenAutoFocus={e => { e.preventDefault(); heading.current?.focus({ preventScroll: true }); }}>
      <DialogHeader className="min-w-0 space-y-1 pr-5 text-left">
        <DialogTitle ref={heading} tabIndex={-1} className="font-display text-xl leading-tight outline-none [overflow-wrap:anywhere]">
          Invite to {name}
        </DialogTitle>
        <DialogDescription>{full ? "All 32 spots are taken. An active link will work again when a player leaves."
          : "Anyone with this invite can join and read earlier messages. No friend request needed."}</DialogDescription>
      </DialogHeader>
      {busy ? <p role="status" className="flex min-h-48 items-center justify-center gap-2 text-sm">
        <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden />Updating invitation…
      </p> : failed || !invitation || expired ? <div className="space-y-3 py-2">
        <p role="status" className="text-sm">{failed ? "Couldn’t confirm the link status. Check your connection."
          : expired ? "This invitation has expired." : "Invitations are off. The link and QR code no longer work."}</p>
        <Button className="play-action min-h-11 w-full rounded-full" onClick={() => void change("open")}>
          {failed ? "Open invitation" : "Create new link"}
        </Button>
      </div> : confirm ? <div className="space-y-3 py-1">
        <p className="text-sm" role="status">The current link and QR code will stop working for everyone. Players already in the circle will stay.</p>
        <Button className="min-h-11 w-full rounded-full" variant={confirm === "disable" ? "destructive" : "default"} onClick={() => void change(confirm)}>
          {confirm === "disable" ? "Turn off invitation" : "Create replacement link"}
        </Button>
        <Button variant="outline" className="min-h-11 w-full rounded-full" onClick={() => setConfirm(null)}>Keep current link</Button>
      </div> : <div className="min-w-0 space-y-2.5">
        {!full && <div className="pulse-panel-in flex flex-col items-center gap-2 rounded-2xl bg-[linear-gradient(145deg,hsl(var(--primary)/0.19),hsl(var(--muted)/0.6))] p-3">
          <div className="max-w-full rounded-2xl bg-white p-4 shadow-sm">
            <QRCodeSVG value={invitation.url} title={"Join " + name} level="M" size={184} className="h-auto max-w-full" />
          </div>
          <p className="flex items-center gap-1.5 text-xs font-medium"><QrCode className="h-4 w-4" aria-hidden />Scan with your camera</p>
        </div>}
        <p className="text-center text-xs text-muted-foreground">
          Expires {new Date(invitation.expires).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
        </p>
        {!full && <div className="grid grid-cols-2 gap-2">
          <Button className="play-action min-h-12 gap-1.5 rounded-full" disabled={sharing} onClick={() => void share(false)}>
            <Share2 className="h-4 w-4" aria-hidden />Share
          </Button>
          <Button variant="outline" className="min-h-12 gap-1.5 rounded-full px-2" disabled={sharing} onClick={() => void share(true)}>
            {feedback === "Link copied" ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}Copy link
          </Button>
        </div>}
        <p role="status" className="text-center text-sm font-medium empty:hidden">{feedback}</p>
        {feedback.startsWith("Couldn’t") && <p className="select-all break-all text-sm">{invitation.url}</p>}
        <div className="flex flex-wrap justify-center border-t pt-1">
          <Button disabled={sharing} variant="ghost" className="min-h-11 gap-1.5 rounded-full px-2 text-xs" onClick={() => setConfirm("replace")}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />Replace link
          </Button>
          <Button disabled={sharing} variant="ghost" className="min-h-11 gap-1.5 rounded-full px-2 text-xs text-destructive" onClick={() => setConfirm("disable")}>
            <Link2Off className="h-3.5 w-3.5" aria-hidden />Turn off
          </Button>
        </div>
      </div>}
    </DialogContent>
  </Dialog>;
}
