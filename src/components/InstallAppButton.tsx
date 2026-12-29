import { useState, useSyncExternalStore } from "react";
import { Download } from "lucide-react";
import { isNativeApp } from "@/lib/platform";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { installationState, requestInstallation, subscribeInstallation } from "@/lib/appInstallation";

/** Installation is always a deliberate action from the signed-in profile. */
export function InstallAppButton() {
  const [instructions, setInstructions] = useState(false);
  const offer = useSyncExternalStore(subscribeInstallation, installationState, () => null);
  const ua = globalThis.navigator?.userAgent ?? "";
  const apple = /iPad|iPhone|iPod/.test(ua);
  const mobile = apple || /Android/.test(ua);

  if (offer === 'installed' || isNativeApp() || (!mobile && !offer) ||
      window.matchMedia?.("(display-mode: standalone)").matches ||
      ("standalone" in navigator && navigator.standalone)) return null;

  async function install() {
    if (await requestInstallation() === 'instructions') setInstructions(true);
  }

  return <>
    <Button variant="ghost" className="min-h-11 w-full justify-start gap-3 px-3" onClick={install}>
      <Download size={16} aria-hidden />Add PULSE to home screen
    </Button>
    <Dialog open={instructions} onOpenChange={setInstructions}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add PULSE to your home screen</DialogTitle>
          <DialogDescription>
            {apple ? "Open pulsepb.com in Safari, tap Share, then Add to Home Screen and Add."
              : "Open pulsepb.com in your browser. In its menu, choose Install app or Add to Home screen."}
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">You’ll have a shortcut to PULSE. Connect to the internet to open the app and sync scores.</p>
        <Button onClick={() => setInstructions(false)}>Done</Button>
      </DialogContent>
    </Dialog>
  </>;
}
