import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowRight, LockKeyhole, MessagesSquare, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthState } from "@/hooks/useAuthState";
import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { supabase } from "@/integrations/supabase/client";
import { withAuthDeadline } from "@/lib/authDeadline";
import { stashPostAuthRedirect } from "@/lib/authRedirect";
import { communityAuthUrl } from "@/lib/communityAccess";
import { circleInvitePath, circleTokenPattern, readInviteState, type InviteState } from "@/lib/social/circleInvite";

export default function CircleInvitation() {
  const { token = "" } = useParams();
  const { user, loading, isAuthenticated } = useAuthState();
  if (loading) return <div className="p-8 text-center" role="status">Opening invitation…</div>;
  const id = isAuthenticated ? user?.id : undefined;
  return <Invitation key={token + ":" + id} token={token} userId={id} />;
}

async function visit(token: string, join: boolean) {
  const { data, error } = await withAuthDeadline(signal => supabase.rpc("visit_circle_invite", {
    p_token: token, p_join: join,
  }).abortSignal(signal));
  if (error) throw error;
  return readInviteState(data);
}

function Invitation({ token, userId }: { token: string; userId?: string }) {
  const cache = useQueryClient();
  const navigate = useNavigate();
  const back = useReturnNavigation("/player/social?filter=circles", "Circles");
  const valid = circleTokenPattern.test(token);
  const path = circleInvitePath(token);
  const [state, setState] = useState<InviteState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState(false);
  const [joining, setJoining] = useState(false);
  const lock = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    if (!userId || !valid) return;
    mounted.current = true;
    let active = true;
    setError(false);
    visit(token, false).then(result => {
      if (active) setState(result);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; mounted.current = false; };
  }, [token, userId, valid, attempt]);

  const open = (id: string) => {
    for (const key of ["group-members", "group-detail", "group-messages"]) {
      void cache.invalidateQueries({ queryKey: [key, id, userId] });
    }
    void cache.invalidateQueries({ queryKey: ["group-inbox", userId] });
    navigate("/player/messages/circle/" + encodeURIComponent(id), { replace: true });
  };

  const accept = async () => {
    if (lock.current || state?.status !== "preview") return;
    lock.current = true;
    setJoining(true);
    setError(false);
    try {
      const result = await visit(token, true);
      if (!mounted.current) return;
      if (result.status === "joined" || result.status === "member") open(result.group_id);
      else setState(result);
    } catch {
      if (mounted.current) setError(true);
    } finally {
      lock.current = false;
      if (mounted.current) setJoining(false);
    }
  };

  const unavailable = !valid || state?.status === "unavailable";
  const full = state?.status === "full";
  const title = unavailable ? "Invite unavailable" : full ? "This circle is full"
    : state && "name" in state ? state.name : "You’re invited to a circle";
  return <div className="pulse-panel-in mx-auto w-full max-w-md py-5 sm:py-12">
    <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-sm">
      <div className="relative isolate overflow-hidden bg-[#102438] px-5 py-6 text-white sm:p-7">
        <div aria-hidden className="absolute -right-8 -top-12 -z-10 h-56 w-36 -rotate-[28deg] border-2 border-white/15 before:absolute before:inset-y-1/3 before:w-full before:border-y-2 before:border-white/15 after:absolute after:inset-y-0 after:left-1/2 after:border-l-2 after:border-white/15" />
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.16em] text-[#ffd057]">
          <MessagesSquare className="h-5 w-5" aria-hidden />Private circle
        </p>
        <h1 className="mt-3 font-display text-3xl font-bold tracking-tight [overflow-wrap:anywhere]">{title}</h1>
        {state?.status === "preview" && <p className="mt-2 flex items-center gap-1.5 text-sm">
          <UsersRound className="h-4 w-4" aria-hidden />{state.players} of 32 players
        </p>}
      </div>
      <section className="space-y-3 p-5 text-sm leading-6 sm:p-7" aria-label="Circle invitation">
        {unavailable ? <p role="status">This link may have expired or been turned off. Ask the owner for a new invitation.</p>
          : full ? <p role="status">All 32 spots are taken. Check again when a spot opens up.</p>
          : !userId ? <>
            <p>Sign in to see the circle and choose whether to join its group chat. You don’t need to be friends on PULSE.</p>
            <Button asChild className="play-action min-h-12 w-full rounded-full">
              <Link to={communityAuthUrl(path, "signin")} onClick={() => stashPostAuthRedirect(path)}>Sign in to PULSE</Link>
            </Button>
            <Button asChild variant="outline" className="min-h-12 w-full rounded-full">
              <Link to={communityAuthUrl(path)} onClick={() => stashPostAuthRedirect(path)}>Create a free account</Link>
            </Button>
          </> : state?.status === "member" || state?.status === "joined" ? <>
            <p>You’re already in this circle.</p>
            <Button className="play-action min-h-12 w-full rounded-full" onClick={() => open(state.group_id)}>Open chat</Button>
          </> : state?.status === "preview" ? <>
            <p>Join the group chat to plan your next game. You’ll see earlier messages and other members will see you on the player list.</p>
            <p className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"><LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />Joining won’t add anyone to your friends.</p>
            {error && <p role="alert">Couldn’t confirm that you joined. Try again to check your spot.</p>}
            <Button disabled={joining} onClick={() => void accept()} className="play-action min-h-12 w-full gap-2 rounded-full">
              {joining ? "Joining…" : "Join circle"}<ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
          </> : error ? <p role="alert">Couldn’t check this invitation. Check your connection and try again.</p>
            : <p role="status">Checking your invitation…</p>}
        {(full || (error && !state)) && <Button variant="outline" className="min-h-11 w-full rounded-full"
          onClick={() => { setState(null); setAttempt(value => value + 1); }}>Try again</Button>}
        {!userId && unavailable && <Button asChild variant="outline" className="min-h-11 w-full rounded-full">
          <Link to="/players#invite">Open another invite</Link>
        </Button>}
        {userId && <Button onClick={back.goBack} variant="ghost" className="min-h-11 w-full rounded-full" disabled={joining}>
          {unavailable || full ? "Go back" : "Not now"}
        </Button>}
      </section>
    </div>
  </div>;
}
