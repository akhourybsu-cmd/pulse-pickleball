import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { RoundRobinTopBar } from "@/components/round-robin/RoundRobinTopBar";
import { RoundRobinRegistration } from "@/components/round-robin/RoundRobinRegistration";
import { useRoundRobinEntry } from "@/hooks/useRoundRobinEntry";
import { clearPostAuthRedirect } from "@/lib/authRedirect";

const RoundRobinDetail = lazy(() => import("./RoundRobinDetail"));

export default function RoundRobinEntry() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
  const invite = params.get("invite");
  const entry = useRoundRobinEntry(id, invite);
  const [lastLive, setLastLive] = useState<string | null>(null);
  const viewer = entry.auth.user?.id;
  const accessKey = viewer ? `${viewer}:${id}` : null;
  useEffect(() => {
    if (accessKey && entry.auth.isAuthenticated && entry.data?.can_open && entry.data.status === "live") {
      setLastLive(accessKey);
    } else {
      setLastLive(previous => previous === accessKey ? previous : null);
    }
  }, [accessKey, entry.auth.isAuthenticated, entry.data?.can_open, entry.data?.status]);
  useEffect(() => {
    if (entry.auth.isAuthenticated && !entry.isPending) clearPostAuthRedirect(`${location.pathname}${location.search}${location.hash}`);
  }, [entry.auth.isAuthenticated, entry.isPending, location.pathname, location.search, location.hash]);
  if (entry.auth.isAuthenticated && entry.data?.can_open) return <Suspense fallback={<div role="status" className="p-12 text-center">Opening event…</div>}><RoundRobinDetail /></Suspense>;
  // When a temporary assignment expires, clear the event view and give
  // the same signed-in player a path to their results. Never reuse event data.
  const accessEnded = accessKey && lastLive === accessKey && entry.auth.isAuthenticated &&
    entry.isSuccess && !entry.data?.can_open && entry.data?.registration_status !== "waitlisted";
  return <div className="rr-event-page">
    <RoundRobinTopBar backHref={entry.auth.isAuthenticated ? "/player/round-robins" : "/players#invite"} />
    <main className="mx-auto max-w-2xl px-4 pb-12 pt-3">
      {accessEnded ? (
        <section className="mx-auto max-w-sm space-y-4 py-10 text-center">
          <h1 role="status" className="text-2xl font-semibold tracking-tight">Your live court access has ended</h1>
          <p className="text-sm text-muted-foreground">Check your match history for saved scores. If you’re playing another round, ask the host to check your court assignment.</p>
          <Link className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-primary px-5 font-semibold text-primary-foreground" to="/player/matches">View match history</Link>
          <button type="button" className="min-h-11 px-4 font-medium" onClick={() => setLastLive(null)}>View event details</button>
        </section>
      ) : <RoundRobinRegistration key={`${id}:${invite ?? ""}`} entry={entry} eventId={id} inviteCode={invite} />}
    </main>
  </div>;
}
