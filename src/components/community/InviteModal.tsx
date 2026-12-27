import { useRef, useState } from "react";
import { Copy, Share2, MessageSquare } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  communityShareTarget,
  communityShareData,
  copyCommunityText,
  shareCommunity,
} from "@/lib/communityShare";

interface InviteModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  inviteCode: string | null;
  groupName: string;
  shareUrl?: string;
  requiresApproval?: boolean;
}

export function InviteModal({
  open,
  onOpenChange,
  inviteCode,
  groupName,
  shareUrl,
  requiresApproval,
}: InviteModalProps) {
  const { toast } = useToast();
  const heading = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  // Public shares open the overview. Private communities still use an invitation.
  const url = communityShareTarget(shareUrl, inviteCode);
  if (!url) return null;
  const data = communityShareData(groupName, url);
  const copy = async (text: string, label: string) => {
    try {
      await copyCommunityText(text);
      toast({ title: `${label} copied` });
    } catch {
      toast({
        title: "Could not copy",
        description: "Select the link below to copy it.",
        variant: "destructive",
      });
    }
  };
  const share = async () => {
    setBusy(true);
    try {
      if ((await shareCommunity(data)) === "copied")
        toast({
          title: "Invitation copied",
          description: "Paste it into a message to invite your friends.",
        });
    } catch {
      toast({
        title: "Could not share",
        description: "Select the link below to copy it.",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onOpenAutoFocus={event => { event.preventDefault(); heading.current?.focus({ preventScroll: true }); }}
        className="max-h-[92dvh] w-[calc(100%-1.5rem)] gap-3 overflow-y-auto rounded-2xl p-4 sm:max-w-md sm:p-6"
      >
        <DialogHeader className="min-w-0 pr-5 text-left">
          <DialogTitle ref={heading} tabIndex={-1} className="text-xl leading-tight [overflow-wrap:anywhere] focus:outline-none">
            Invite to {groupName}
          </DialogTitle>
          <DialogDescription>
            {shareUrl ? "Share the public page or scan to open it on another phone."
              : requiresApproval ? "Scan or share to request access. An organizer approves each player."
              : "Anyone with this invitation can join. Share it with your players."}
          </DialogDescription>
        </DialogHeader>
        <div className="min-w-0 space-y-3">
          <div className="flex flex-col items-center gap-2.5 rounded-2xl bg-[linear-gradient(150deg,hsl(var(--primary)/0.17),hsl(var(--muted)/0.5))] p-3 sm:p-4">
            <div className="rounded-2xl bg-white p-3.5 ring-1 ring-foreground/5">
              <QRCodeSVG value={url} size={172} level="M" title={`Join ${groupName}`} className="h-auto max-w-full" />
            </div>
            {inviteCode && <Button variant="outline" className="h-auto min-h-11 max-w-full gap-2 whitespace-normal rounded-xl bg-card px-3 py-2.5"
              aria-label={`Copy invite code ${inviteCode}`} onClick={() => void copy(inviteCode, "Invite code")}>
              <span className="break-all font-mono text-base font-bold tracking-wide sm:text-lg">{inviteCode}</span>
              <Copy className="h-4 w-4 shrink-0" aria-hidden />
            </Button>}
            <p className="text-center text-xs text-muted-foreground">{inviteCode ? "Scan to join or tap the code to copy" : "Scan with your camera"}</p>
          </div>
          <Button
            className="play-action min-h-12 w-full gap-2"
            onClick={() => void share()}
            disabled={busy}
          >
            <Share2 className="h-4 w-4" />
            {busy ? "Opening share…" : "Share invitation"}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              className="min-h-11 gap-2 px-2"
              onClick={() => void copy(url, "Link")}
            >
              <Copy className="h-4 w-4" />
              Copy link
            </Button>
            <Button variant="outline" className="min-h-11 gap-2 px-2" asChild>
              <a
                href={`sms:?&body=${encodeURIComponent(
                  `${data.text}\n${url}`
                )}`}
              >
                <MessageSquare className="h-4 w-4" />
                Text invite
              </a>
            </Button>
          </div>
          <p className="select-all break-all text-center text-xs leading-5 text-muted-foreground">{url}</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
