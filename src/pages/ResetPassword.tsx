import { getErrorMessage } from "@/lib/getErrorMessage";
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { preparePasswordRecovery } from "@/lib/passwordRecovery";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Eye, EyeOff, Lock } from "lucide-react";
import { z } from "zod";

const passwordSchema = z.object({
  password: z.string().min(8, "Password must be at least 8 characters"),
  confirmPassword: z.string()
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"]
});

export default function ResetPassword() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [recoveryState, setRecoveryState] = useState<"checking" | "ready" | "invalid">("checking");
  const recoveryCheck = useRef<Promise<void> | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    let cancelled = false;
    recoveryCheck.current ??= preparePasswordRecovery(
      supabase.auth,
      () => window.location.href,
      (path) => window.history.replaceState(window.history.state, "", path),
    );
    recoveryCheck.current.then(
      () => { if (!cancelled) setRecoveryState("ready"); },
      () => { if (!cancelled) setRecoveryState("invalid"); },
    );
    return () => { cancelled = true; };
  }, []);

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recoveryState !== "ready" || loading) return;

    // Validate inputs
    const validation = passwordSchema.safeParse({ password, confirmPassword });
    if (!validation.success) {
      const error = validation.error.errors[0];
      toast({
        title: "Validation Error",
        description: error.message,
        variant: "destructive"
      });
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password: password
      });

      if (error) throw error;

      toast({
        title: "Password updated successfully",
        description: "You can now sign in with your new password"
      });

      // Sign out the user after password reset
      await supabase.auth.signOut();
      
      // Redirect to login page
      setTimeout(() => {
        navigate("/auth");
      }, 1500);

    } catch (error: unknown) {
      console.error("Password reset error:", error);
      toast({
        title: "Error",
        description: getErrorMessage(error, "Failed to reset password"),
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-secondary/20 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1 text-center">
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center">
              <Lock className="w-8 h-8 text-primary" />
            </div>
          </div>
          <CardTitle className="text-2xl font-bold">Reset Your Password</CardTitle>
          <CardDescription>
            {recoveryState === "checking" ? "Verifying your reset link…"
              : recoveryState === "invalid" ? "This reset link is invalid or has expired."
              : "Enter your new password below"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {recoveryState === "checking" ? (
            <p role="status" className="text-center text-sm text-muted-foreground">Checking your secure session…</p>
          ) : recoveryState === "invalid" ? (
            <div className="space-y-4 text-center">
              <p role="alert" className="text-sm text-muted-foreground">Please return to sign in and request a new password reset email.</p>
              <Button onClick={() => navigate("/auth")}>Back to Login</Button>
            </div>
          ) : <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="password">New Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter new password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                  disabled={loading}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm New Password</Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Confirm new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                  disabled={loading}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Updating password..." : "Update Password"}
            </Button>

            <div className="text-center">
              <Button
                type="button"
                variant="link"
                onClick={() => navigate("/auth")}
                className="text-sm"
              >
                Back to Login
              </Button>
            </div>
          </form>}
        </CardContent>
      </Card>
    </div>
  );
}
