import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { getPlatformAccess } from '@/lib/permissions';
import { withAuthDeadline } from '@/lib/authDeadline';
import { useAuthState } from '@/hooks/useAuthState';
import { Button } from '@/components/ui/button';

const EmailMFAChallenge = lazy(() => import('@/components/auth/EmailMFAChallenge')
  .then(module => ({ default: module.EmailMFAChallenge })));

function OwnerSetup({ email, done }: { email: string; done: () => void }) {
  const [enrolling, setEnrolling] = useState(false);
  return <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
    <ShieldCheck aria-hidden className="size-10 text-primary" />
    <h1 className="text-2xl font-semibold tracking-tight">Protect your admin dashboard</h1>
    <p className="text-sm leading-6 text-muted-foreground">
      Turn on two-step verification to open admin tools. You’ll also use this second step for future PULSE sign-ins.
    </p>
    <Button onClick={() => setEnrolling(true)}>Set up email verification</Button>
    <Button variant="outline" asChild><Link to="/player/profile/security">Use an authenticator app</Link></Button>
    <p className="text-sm text-muted-foreground">After setting up an authenticator, return here from Profile → Admin dashboard.</p>
    <Link to="/player/dashboard" className="py-2 text-center text-sm underline underline-offset-4">Back to PULSE</Link>
    {enrolling && <Suspense fallback={<p role="status">Opening verification…</p>}>
      <EmailMFAChallenge open email={email} purpose="enroll" onCancel={() => setEnrolling(false)}
        onSuccess={() => { setEnrolling(false); done(); }} />
    </Suspense>}
  </main>;
}

/** The server also enforces the owner binding and live second factor on every admin operation. */
export function AdminGuard({ children, fallbackPath = '/player/dashboard' }: { children: ReactNode; fallbackPath?: string }) {
  const { loading, isAuthenticated, user, sessionError, refresh } = useAuthState();
  const location = useLocation();
  const access = useQuery({
    queryKey: ['platform-admin-access', user?.id],
    enabled: !loading && isAuthenticated && !!user?.id && !sessionError,
    queryFn: () => withAuthDeadline(signal => getPlatformAccess(user!.id, signal)),
    staleTime: 0, gcTime: 0, retry: false, refetchInterval: 60_000,
    refetchOnWindowFocus: 'always', refetchOnReconnect: 'always',
  });
  if (loading) return <CheckingAccess />;
  if (sessionError || (isAuthenticated && (access.isError || access.isPaused))) return <main className="mx-auto max-w-md space-y-4 p-6" role="alert">
    <p>Platform access couldn’t be verified. Check your connection or sign in again.</p>
    <Button onClick={() => void (sessionError ? refresh() : access.refetch())}>Retry access check</Button>
    <Link to="/auth" className="block py-2 text-sm underline">Go to sign-in</Link>
  </main>;
  if (!isAuthenticated || !user?.id) return <Navigate to="/auth" state={{ returnTo: location.pathname + location.search + location.hash }} replace />;
  if (access.isPending || !access.isFetchedAfterMount) return <CheckingAccess />;
  if (access.data === 'setup') return <OwnerSetup key={user.id} email={user.email ?? ''} done={() => void access.refetch()} />;
  if (access.data !== 'granted') return <Navigate to={fallbackPath} replace />;
  return <>{children}</>;
}

function CheckingAccess() {
  return <div className="flex min-h-dvh items-center justify-center p-6">
    <p role="status" className="text-sm text-muted-foreground">Checking platform access…</p>
  </div>;
}
