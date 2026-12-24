import { lazy, Suspense, useEffect, useState } from 'react';
import { useSearchParams, Link, useLocation } from 'react-router-dom';
import { Compass, KeyRound, Plus } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { PlayerPageHeader } from '@/components/layout/PlayerPageHeader';
import { JoinByInviteCodeDialog } from '@/components/round-robin/JoinByInviteCodeDialog';
import { UpcomingPlaySection } from '@/components/play/UpcomingPlaySection';
import { clearPostAuthRedirect } from '@/lib/authRedirect';

const FindEvents = lazy(() => import('@/pages/player/FindEvents'));

const TabSkeleton = () => (
  <div className="px-4 sm:px-6 py-4 max-w-3xl mx-auto space-y-3">
    {[1, 2, 3].map((i) => (
      <Skeleton key={i} className="h-28 w-full rounded-xl" />
    ))}
  </div>
);

/** Upcoming play, event discovery and deep links for round robin invite codes. */
export default function PlayHub() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const inviteParam = searchParams.get('invite');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [autoPreview, setAutoPreview] = useState(false);
  // Snapshot the invite code before we strip it from the URL — otherwise
  // inviteParam is null on the next render and the dialog auto-preview never
  // fires with an empty initialCode.
  const [inviteCode, setInviteCode] = useState('');

  // Deep-link consumer — open the dialog automatically when the URL
  // carries ?invite=…. We strip the param from the URL after consumption
  // so a refresh doesn't re-trigger the dialog.
  useEffect(() => {
    if (inviteParam) {
      clearPostAuthRedirect(`${location.pathname}${location.search}${location.hash}`);
      setInviteCode(inviteParam);
      setAutoPreview(true);
      setDialogOpen(true);
      // Clean the search param so the dialog is dismissible without
      // leaving a stale URL.
      const next = new URLSearchParams(searchParams);
      next.delete('invite');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  return (
    <div className="min-h-screen bg-background">
      <div className="player-page player-page--narrow pb-0">
        <PlayerPageHeader
          icon={Compass}
          title="Play"
          action={
            <div className="player-hero-actions">
              <Button
                type="button"
                onClick={() => {
                  setAutoPreview(false);
                  setDialogOpen(true);
                }}
                className="play-action"
              >
                <KeyRound aria-hidden="true" /> Join with code
              </Button>
              <Button asChild variant="outline">
                <Link to="/player/matches/new" aria-label="Record a match">
                  <Plus aria-hidden="true" /> Record Match
                </Link>
              </Button>
            </div>
          }
        />
      </div>

      {/* Lead with what the player already has coming up... */}
      <UpcomingPlaySection />

      {/* ...then the discovery feed to find more to join. */}
      <div className="px-4 sm:px-6 pt-5 pb-1 max-w-3xl mx-auto">
        <h2 className="text-sm font-semibold tracking-tight font-display text-muted-foreground">
          Discover more nearby
        </h2>
      </div>
      <Suspense fallback={<TabSkeleton />}>
        <FindEvents hideHeader />
      </Suspense>

      <JoinByInviteCodeDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setAutoPreview(false);
        }}
        initialCode={inviteCode}
        autoPreviewOnOpen={autoPreview}
      />
    </div>
  );
}
