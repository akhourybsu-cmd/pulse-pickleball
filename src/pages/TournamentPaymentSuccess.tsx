import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle2, Loader2, Trophy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { withAuthDeadline } from "@/lib/authDeadline";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Footer } from "@/components/Footer";
import { Logo } from "@/components/Logo";

export default function TournamentPaymentSuccess() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [status, setStatus] = useState<"verifying" | "success" | "pending">("verifying");
  const [tournamentName, setTournamentName] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let polls = 0;
    setStatus("verifying");
    setTournamentName("");

    const poll = async () => {
      try {
        const { data, error } = await withAuthDeadline((signal) => supabase
          .from("tournaments_events")
          .select("name, payment_status")
          .eq("id", id)
          .abortSignal(signal)
          .single());
        if (!active) return;
        if (error || !data) {
          setStatus("pending");
          return;
        }
        setTournamentName(data.name);
        if (data.payment_status === "paid") {
          setStatus("success");
          return;
        }
        if (++polls < 10) {
          timer = setTimeout(poll, 2000);
          return;
        }
      } catch {
        // A failed status read cannot confirm payment. Let the user check again.
      }
      if (active) setStatus("pending");
    };

    if (id) void poll();
    else setStatus("pending");
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id, attempt]);

  return (
    <div className="min-h-screen bg-background">
      {/* Navigation */}
      <nav className="bg-secondary border-b border-secondary-foreground/10 shadow-sm">
        <div className="w-full max-w-[1280px] mx-auto px-4 lg:px-6 py-5 flex items-center justify-between h-[72px]">
          <Link to="/tournaments">
            <Logo className="h-[52px] sm:h-[65px] w-auto text-secondary-foreground hover:opacity-80 transition-opacity" />
          </Link>
          <ThemeToggle />
        </div>
      </nav>

      <div className="max-w-lg mx-auto px-4 py-20">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
        >
          <Card className="overflow-hidden">
            <CardContent className="p-8 text-center space-y-6">
              {status === "verifying" && (
                <>
                  <div className="mx-auto w-16 h-16 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
                    <Loader2 className="h-8 w-8 text-primary animate-spin" />
                  </div>
                  <div className="space-y-2">
                    <h1 className="text-2xl font-bold">Finalizing Payment...</h1>
                    <p className="text-muted-foreground">
                      Please wait while we confirm your payment
                    </p>
                  </div>
                </>
              )}

              {status === "success" && (
                <>
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 200, damping: 15 }}
                    className="mx-auto w-20 h-20 rounded-full bg-green-500/10 border border-green-500/20 flex items-center justify-center"
                  >
                    <CheckCircle2 className="h-10 w-10 text-green-500" />
                  </motion.div>
                  <div className="space-y-2">
                    <h1 className="text-2xl font-bold">Payment Successful!</h1>
                    <p className="text-muted-foreground">
                      Your tournament <span className="font-medium text-foreground">{tournamentName}</span> is now unlocked and ready to manage.
                    </p>
                  </div>
                  <div className="pt-4 space-y-3">
                    <Button
                      size="lg"
                      className="w-full"
                      onClick={() => navigate(`/tournaments/${id}`)}
                    >
                      <Trophy className="mr-2 h-5 w-5" />
                      Go to Tournament Dashboard
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => navigate("/tournaments")}
                    >
                      View All Tournaments
                    </Button>
                  </div>
                </>
              )}

              {status === "pending" && (
                <>
                  <div className="mx-auto w-16 h-16 rounded-full bg-yellow-500/10 border border-yellow-500/20 flex items-center justify-center">
                    <Loader2 className="h-8 w-8 text-yellow-500 animate-spin" />
                  </div>
                  <div className="space-y-2">
                    <h1 className="text-2xl font-bold">Payment not confirmed yet</h1>
                    <p className="text-muted-foreground">
                      We couldn’t confirm your payment yet. Check again in a moment before making another payment.
                    </p>
                  </div>
                  <div className="pt-4 space-y-3">
                    <Button
                      size="lg"
                      className="w-full"
                      onClick={() => navigate(`/tournaments/${id}`)}
                    >
                      Go to Tournament
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => setAttempt((current) => current + 1)}
                    >
                      Check Again
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      <Footer />
    </div>
  );
}
