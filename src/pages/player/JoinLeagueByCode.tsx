import { leagueInvitePath, playerLeaguePath } from "@/lib/leagues/playerNavigation";
import {
  LeagueBrandMark,
  LeagueCover,
} from "@/components/leagues/LeagueIdentity";
import { useEffect, useRef, useState } from "react";
import { useAuthState } from "@/hooks/useAuthState";
import { communityAuthUrl } from "@/lib/communityAccess";
import {
  lookupLeagueInvitation,
  joinLeagueInvitation,
  leagueInvitationError,
} from "@/lib/leagues/invitations";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Loader2,
  CheckCircle2,
  AlertTriangle,
  CalendarClock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  clearPostAuthRedirect,
  stashPostAuthRedirect,
} from "@/lib/authRedirect";
import { LeagueScope } from "@/components/leagues/_leagueScope";
import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { readReturnContext } from "@/lib/navigation/returnContext";
import { Logo } from "@/components/Logo";
import "@/components/leagues/playerLeague.css";

/** Preview an invitation before committing a membership. */
export default function JoinLeagueByCode() {
  const { code = "" } = useParams<{ code: string }>();
  return <LeagueInvitation key={code} code={code} />;
}

export function LeagueInvitation({ code }: { code: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const invitationReturn = useReturnNavigation("/player/leagues", "My leagues");
  const client = useQueryClient();
  const auth = useAuthState();
  const [joining, setJoining] = useState(false);
  const [joinedUser, setJoinedUser] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const busy = useRef(false);
  const active = useRef(true);
  const actor = useRef(auth.user?.id);
  actor.current = auth.user?.id;
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const preview = useQuery({
    queryKey: ["league-invitation", code],
    queryFn: () => lookupLeagueInvitation(code),
    retry: false,
    staleTime: 30_000,
  });
  const league = preview.data;
  const path = leagueInvitePath(code);
  useEffect(() => {
    if (auth.isAuthenticated) clearPostAuthRedirect(path);
  }, [auth.isAuthenticated, path]);

  const join = async () => {
    if (busy.current || !league || !auth.isAuthenticated || !auth.user?.id)
      return;
    busy.current = true;
    setJoining(true);
    setErrorMsg("");
    const userId = auth.user.id;
    try {
      await joinLeagueInvitation(code, league.id);
      void client.invalidateQueries({ queryKey: ["my-leagues"] });
      void client.invalidateQueries({ queryKey: ["player-league-detail"] });
      void client.invalidateQueries({ queryKey: ["browseable-leagues"] });
      if (active.current && actor.current === userId) setJoinedUser(userId);
    } catch (error) {
      if (active.current && actor.current === userId)
        setErrorMsg(leagueInvitationError(error));
    } finally {
      busy.current = false;
      if (active.current) setJoining(false);
    }
  };
  const goToAuth = (mode: "signin" | "signup") => {
    stashPostAuthRedirect(path);
    navigate(communityAuthUrl(path, mode));
  };
  const openLeague = () => {
    if (!league) return;
    const returnContext = readReturnContext(location.state);
    navigate(playerLeaguePath(league.id), {
      state: returnContext ? { returnContext } : undefined,
    });
  };
  const phase =
    preview.isPending || auth.loading
      ? "loading"
      : preview.isError
      ? "error"
      : joinedUser && joinedUser === auth.user?.id
      ? "success"
      : joining
      ? "joining"
      : !auth.isAuthenticated
      ? "need_auth"
      : "preview";

  const closesLabel = league?.registration_closes_at
    ? new Date(`${league.registration_closes_at}T00:00:00`).toLocaleDateString(
        undefined,
        {
          month: "short",
          day: "numeric",
          year: "numeric",
        }
      )
    : null;

  return (
    <LeagueScope
      brand={league?.branding}
      className="league-player flex items-start justify-center px-3 py-4 sm:items-center sm:p-6"
    >
      <Card className="w-full max-w-md overflow-hidden rounded-[1.25rem] border-[color:var(--lg-border)] shadow-lg shadow-black/5 sm:rounded-3xl">
        <header className="relative overflow-hidden bg-[var(--league-header,#1c2621)] p-4 text-[#faf7ef] sm:p-6">
          <LeagueCover branding={league?.branding} />
          <div className="relative flex items-center gap-3 sm:gap-4">
            {league ? (
              <LeagueBrandMark
                name={league.name}
                branding={league.branding}
                className="h-12 w-12 shrink-0 text-[48px] sm:h-16 sm:w-16 sm:text-[64px]"
              />
            ) : (
              <Logo compact className="w-16 shrink-0 sm:w-20" />
            )}
            <div className="min-w-0">
              {league && <p className="mb-0.5 text-xs font-medium text-[color:var(--league-brand-accent,#e3ca92)]">League invitation</p>}
              <h1 className="break-words font-display text-xl font-bold leading-tight sm:text-2xl">
                {league?.name ?? "League invitation"}
              </h1>
            </div>
          </div>
        </header>
        <CardContent className="space-y-4 p-4 sm:p-6">
          {phase === "loading" && (
            <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />
              Looking up invite…
            </p>
          )}

          {phase === "error" && (
            <>
              <div>
                <p className="flex items-center gap-2 text-lg font-semibold">
                  <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden />
                  Invite not available
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  {leagueInvitationError(preview.error)}
                </p>
              </div>
              <Button onClick={() => void preview.refetch()} className="min-h-11 w-full">
                Try again
              </Button>
              <Button
                variant="outline"
                onClick={invitationReturn.goBack}
                className="min-h-11 w-full"
              >
                Browse leagues
              </Button>
            </>
          )}

          {(phase === "need_auth" ||
            phase === "preview" ||
            phase === "joining") &&
            league && (
              <>
                {(league.location || league.description || (closesLabel && league.registration_open)) && <div className="space-y-2">
                  {league.location && (
                    <p className="break-words text-sm font-medium">
                      {league.location}
                    </p>
                  )}
                  {league.description && (
                    <p className="break-words text-sm text-muted-foreground">
                      {league.description}
                    </p>
                  )}
                  {closesLabel && league.registration_open && (
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      Registration open until {closesLabel}
                    </p>
                  )}
                </div>}

                {!league.registration_open && (
                  <p className="rounded-xl border p-3 text-sm text-muted-foreground">
                    Registration is closed to new players. Existing members can
                    still open their league.
                  </p>
                )}

                {phase === "joining" && (
                  <div role="status" className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />
                    <span className="text-sm">Joining…</span>
                  </div>
                )}

                {phase === "need_auth" && (
                  <div className="space-y-2">
                    <Button
                      onClick={() => goToAuth("signin")}
                      className="min-h-11 w-full"
                    >
                      {league.registration_open
                        ? "Sign in to join"
                        : "Sign in to view league"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => goToAuth("signup")}
                      className="min-h-11 w-full"
                    >
                      Create an account
                    </Button>
                  </div>
                )}

                {phase === "preview" && (
                  <div className="space-y-2">
                    {errorMsg && (
                      <p
                        role="alert"
                        className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                      >
                        {errorMsg}
                      </p>
                    )}
                    <Button
                      onClick={() => void join()}
                      className="w-full min-h-11 whitespace-normal h-auto py-3"
                    >
                      {league.registration_open
                        ? "Join league"
                        : "Check my membership"}
                    </Button>
                    <Button
                      variant="ghost"
                      className="min-h-11 w-full"
                      onClick={invitationReturn.goBack}
                    >
                      {invitationReturn.label}
                    </Button>
                  </div>
                )}
              </>
            )}

          {phase === "success" && league && (
            <>
              <div>
                <p className="flex items-start gap-2 text-lg font-bold">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
                  <span className="min-w-0 break-words">
                    {league.registration_open ? `You joined ${league.name}` : "Membership confirmed"}
                  </span>
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  You're in. Check your schedule and standings any time.
                </p>
              </div>
              <div className="space-y-2">
                <Button
                  onClick={openLeague}
                  className="h-auto min-h-11 w-full whitespace-normal py-3"
                >
                  Open {league.name}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => navigate("/player/leagues")}
                  className="min-h-11 w-full"
                >
                  My leagues
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </LeagueScope>
  );
}
