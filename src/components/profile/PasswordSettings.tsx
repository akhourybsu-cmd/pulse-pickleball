import { useRef, useState } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { useAuthState } from "@/hooks/useAuthState";
import { useResendCooldown } from "@/hooks/useResendCooldown";
import { reportFailure } from "@/lib/launchHealth";
import { requestPasswordReset, resetRequestError } from "@/lib/authEmail";
import { withAuthDeadline } from "@/lib/authDeadline";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toast } from "sonner";

export function PasswordSettings() {
  const { user } = useAuthState();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const lock = useRef(false);
  const { remaining, restart } = useResendCooldown();
  const reset = async () => {
    if (!user?.email || lock.current || remaining) return;
    lock.current = true;
    setSending(true);
    try {
      await withAuthDeadline(() => requestPasswordReset(user.email!), 25_000);
      setSent(true);
      restart();
    } catch (error) {
      void reportFailure('reset');
      toast.error(resetRequestError(error));
    } finally {
      lock.current = false;
      setSending(false);
    }
  };
  return (
    <Card data-account-card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-5 w-5" /> Password
        </CardTitle>
        <CardDescription className="break-words">
          Send a secure reset link to {user?.email || "your account email"}.
        </CardDescription>
      </CardHeader>
      <CardContent data-account-content className="space-y-3">
        <Button
          variant="outline"
          disabled={!user?.email || sending || remaining > 0}
          onClick={() => void reset()}
        >
          {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {sending
            ? "Sending…"
            : remaining ? `Resend in ${remaining}s`
            : sent
            ? "Send another reset link"
            : "Send password reset link"}
        </Button>
        {sent && (
          <p role="status" className="text-sm text-muted-foreground">
            Check your inbox and spam folder. Use the newest PULSE link to change your password.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
