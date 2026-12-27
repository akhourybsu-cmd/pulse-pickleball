import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { returnContextState } from "@/lib/navigation/returnContext";
import { circleInvitePath, circleTokenFromText } from "@/lib/social/circleInvite";

export function JoinCircleDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [link, setLink] = useState("");
  const [invalid, setInvalid] = useState(false);
  const close = () => {
    onOpenChange(false);
    setLink("");
    setInvalid(false);
  };
  return <Dialog open={open} onOpenChange={next => { if (!next) close(); }}>
    <DialogContent className="w-[calc(100%-1.5rem)] rounded-3xl p-5 sm:max-w-sm">
      <DialogHeader className="pr-4 text-left">
        <DialogTitle>Join a circle</DialogTitle>
        <DialogDescription>Paste the invitation here, or scan the owner’s QR code with your phone camera.</DialogDescription>
      </DialogHeader>
      <form className="space-y-3" onSubmit={event => {
        event.preventDefault();
        const token = circleTokenFromText(link);
        if (!token) { setInvalid(true); return; }
        close();
        navigate(circleInvitePath(token), { state: returnContextState(location, "Circles") });
      }}>
        <Input aria-label="Circle invite link" aria-invalid={invalid} placeholder="Paste invite link" value={link}
          className="h-12 rounded-xl text-base" autoCapitalize="off" spellCheck={false} autoComplete="off"
          onChange={event => { setLink(event.target.value); setInvalid(false); }} />
        {invalid && <p role="alert" className="text-sm text-destructive">Paste a PULSE circle invitation link.</p>}
        <Button type="submit" className="play-action min-h-12 w-full rounded-full" disabled={!link.trim()}>View invitation</Button>
      </form>
    </DialogContent>
  </Dialog>;
}
