import { Link } from "react-router-dom";
import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { backendConfig } from '@/integrations/supabase/config';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ArrowLeft, AlertTriangle, ExternalLink } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function AdminPasswordReset() {
  const back = useReturnNavigation("/admin", "Admin");

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto p-4 space-y-6 max-w-2xl">
        <div className="flex justify-between items-center">
          <Button
            variant="ghost"
            onClick={back.goBack}
            className="gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to {back.label}
          </Button>
          <ThemeToggle />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>User Management</CardTitle>
            <CardDescription>
              Help a player regain access to PULSE
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Start with a password reset link</AlertTitle>
              <AlertDescription>
                Ask the player to choose Forgot password on the sign-in page. They should open the newest PULSE email and follow the prompts on their own device. Keep passwords, verification codes and email links private.
              </AlertDescription>
            </Alert>
            <div className="space-y-3 text-sm">
              <h3 className="font-semibold">If the message is missing</h3>
              <ol className="list-decimal list-inside space-y-2 text-muted-foreground">
                <li>Check the account address and spam folder. Players who use Google can also choose Continue with Google.</li>
                <li>Check the email log in <Link to="/admin/system-health" className="font-semibold underline underline-offset-4">System Health</Link> for failed or delayed messages.</li>
                <li>For an individual account, authorized staff can check authentication activity in Supabase.</li>
              </ol>
            </div>

            <Button
              variant="outline"
              className="w-full gap-2"
              onClick={() => {
                const projectId = backendConfig.projectId;
                const url = projectId
                  ? `https://supabase.com/dashboard/project/${projectId}/auth/users`
                  : "https://supabase.com/dashboard/projects";
                window.open(url, "_blank", "noopener,noreferrer");
              }}
            >
              <ExternalLink className="h-4 w-4" />
              Open Backend Panel
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
