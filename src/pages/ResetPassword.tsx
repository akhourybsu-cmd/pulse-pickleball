import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, KeyRound, MailCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { takeEmailAction, type EmailAction } from '@/lib/authArrival';
import { forgetRecovery, matchesRecovery, preparePasswordRecovery } from '@/lib/passwordRecovery';
import { isAuthCallbackReturnPath, sanitizeRedirectPath } from '@/lib/authRedirect';
import { withAuthDeadline } from '@/lib/authDeadline';
import { isTransientAuthError } from '@/lib/authErrors';
import { confirmMfaSession, getMfaStatus } from '@/lib/mfa';
import { reportFailure } from '@/lib/launchHealth';
import { MFAChallenge } from '@/components/auth/MFAChallenge';
import { EmailMFAChallenge } from '@/components/auth/EmailMFAChallenge';
import { RequestPasswordReset } from '@/components/auth/RequestPasswordReset';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Recovery = Awaited<ReturnType<typeof preparePasswordRecovery>>;
type Phase = 'checking' | 'confirm' | 'invalid' | 'mfa' | 'ready' | 'success' | 'signout';
const primary = 'min-h-12 w-full rounded-full';

export default function ResetPassword() {
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const redirect = sanitizeRedirectPath(query.get('redirect'));
  const signIn = isAuthCallbackReturnPath(redirect) ? '/auth?' + new URLSearchParams({ redirect }) : '/auth';
  const [phase, setPhase] = useState<Phase>('checking');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [show, setShow] = useState(false);
  const [challenge, setChallenge] = useState(false);
  const [signup, setSignup] = useState(false);
  const action = useRef<EmailAction | null>(null);
  const recovery = useRef<Recovery | null>(null);
  const initialized = useRef(false);
  const lock = useRef(false);
  const mounted = useRef(false);

  const verify = useCallback(async () => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    const link = action.current;
    try {
      if (link?.type === 'signup') {
        const { data, error } = await withAuthDeadline(() => supabase.auth.verifyOtp(link));
        if (error || !data.session) throw error ?? new Error('Expired');
        if (mounted.current) navigate(signIn, { replace: true });
      } else {
        const result = await preparePasswordRecovery(supabase.auth, () => window.location.href,
          path => window.history.replaceState(window.history.state, '', path), getMfaStatus, link?.token_hash);
        if (!mounted.current) return;
        recovery.current = result;
        if (result.status.verified) setPhase('ready');
        else if (['authenticator', 'email'].includes(result.status.method)) {
          setPhase('mfa');
          setChallenge(true);
        } else throw new Error('Unsupported verification');
      }
      action.current = null;
    } catch (failure) {
      if (!mounted.current) return;
      if (link && isTransientAuthError(failure)) {
        setError('Check your connection and try again. If the link has already been used, request a new one.');
      } else {
        action.current = null;
        setPhase('invalid');
      }
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [navigate, signIn]);

  useEffect(() => {
    mounted.current = true;
    if (!initialized.current) {
      initialized.current = true;
      action.current = takeEmailAction();
      if (action.current || window.location.pathname === '/auth/confirm') {
        if (action.current?.type === 'recovery') forgetRecovery();
        setSignup(action.current?.type === 'signup' || query.get('for') === 'signup');
        setPhase(action.current ? 'confirm' : 'invalid');
      } else void verify();
    }
    return () => { mounted.current = false; };
  }, [query, verify]);

  async function checkIdentity() {
    const status = await getMfaStatus();
    if (!recovery.current || !matchesRecovery(recovery.current.marker, status)) {
      setPhase('invalid');
      return false;
    }
    if (!status.verified) {
      recovery.current.status = status;
      setPhase('mfa');
      setChallenge(true);
      return false;
    }
    return true;
  }

  async function finishVerification() {
    try {
      await confirmMfaSession();
      if (await checkIdentity()) setPhase('ready');
    } catch {
      setChallenge(false);
      setError('Couldn’t confirm your identity. Please try again.');
    }
  }

  async function endSession() {
    setBusy(true);
    try {
      const { error } = await withAuthDeadline(() => supabase.auth.signOut());
      setPhase(error ? 'signout' : 'success');
    } catch { setPhase('signout'); }
    finally { setBusy(false); }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (phase !== 'ready' || lock.current) return;
    if (password.length < 8 || password.length > 72) return setError('Use 8 to 72 characters.');
    if (password !== confirmation) return setError('The passwords don’t match.');
    lock.current = true;
    setError('');
    setBusy(true);
    try {
      if (!await checkIdentity() || !mounted.current) return;
      const { data, error } = await withAuthDeadline(() => supabase.auth.updateUser({ password }), 25_000);
      if (error || !data.user) throw error;
      forgetRecovery();
      setPassword('');
      setConfirmation('');
      await endSession();
    } catch (failure) {
      const code = (failure as { code?: string } | null)?.code;
      if (code === 'same_password' || code === 'weak_password') {
        setError('Choose a stronger password that’s different from your current one.');
      } else {
        void reportFailure('reset');
        setError('We couldn’t confirm the change. Check your connection or try signing in with the new password.');
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const done = phase === 'success' || phase === 'signout';
  const Icon = done ? CheckCircle2 : signup ? MailCheck : KeyRound;
  const heading = done ? 'Password updated' : phase === 'invalid' ? 'This link is unavailable'
    : signup ? 'Confirm your email' : phase === 'ready' ? 'Choose a new password' : 'Reset your password';
  return <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-4 py-8 text-foreground">
    <Logo className="h-16 w-auto" />
    <section className="w-full max-w-sm space-y-5 rounded-3xl border bg-card p-5 shadow-sm sm:p-7" aria-labelledby="email-title">
      <div className="space-y-3 text-center">
        <Icon className="mx-auto size-8" aria-hidden />
        <h1 id="email-title" className="text-2xl font-bold tracking-tight">{heading}</h1>
      </div>
      {phase === 'checking' && <p role="status">Verifying your reset link…</p>}
      {phase === 'confirm' && <>
        <p className="text-sm leading-relaxed text-muted-foreground">{signup
          ? 'Confirm your email to finish setting up your PULSE account on this device.'
          : 'Continue on this device to choose a new password. If you didn’t request a reset, close this page.'}</p>
        <Button className={primary} disabled={busy} onClick={verify}>
          {busy ? 'Verifying…' : signup ? 'Confirm email' : 'Continue to reset'}
        </Button>
      </>}
      {phase === 'invalid' && <>
        <p role="alert" className="text-sm leading-relaxed">Open the newest link in your email. The previous link may have expired or already been used.</p>
        {signup ? <Button className={primary} onClick={() => navigate(signIn + (signIn.includes('?') ? '&' : '?') + 'check=unconfirmed', { replace: true })}>
          Sign in or resend email
        </Button> : <RequestPasswordReset onBack={() => navigate(signIn, { replace: true })} />}
      </>}
      {phase === 'mfa' && <>
        <Button className={primary} onClick={() => { setError(''); setChallenge(true); }}>Verify your identity</Button>
        {recovery.current?.status.method === 'email'
          ? <EmailMFAChallenge open={challenge} email={recovery.current.email} onSuccess={finishVerification} onCancel={() => setChallenge(false)} />
          : <MFAChallenge open={challenge} onSuccess={finishVerification} onCancel={() => setChallenge(false)} />}
      </>}
      {phase === 'ready' && <form className="space-y-4" onSubmit={save}>
        <p className="text-sm text-muted-foreground">Use 8 to 72 characters and a password you haven’t used here before.</p>
        {(['password', 'confirmPassword'] as const).map((id, i) => <div className="space-y-2" key={id}>
          <Label htmlFor={id}>{i ? 'Confirm new password' : 'New password'}</Label>
          <Input id={id} autoComplete="new-password" type={show ? 'text' : 'password'} required minLength={8} maxLength={72}
            value={i ? confirmation : password} disabled={busy} onChange={e => {
              (i ? setConfirmation : setPassword)(e.target.value);
              setError('');
            }} />
        </div>)}
        <button type="button" className="flex min-h-11 items-center gap-2 text-sm font-medium" onClick={() => setShow(!show)}>
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}{show ? 'Hide passwords' : 'Show passwords'}
        </button>
        <Button type="submit" className={primary} disabled={busy}>{busy ? 'Updating…' : 'Update password'}</Button>
      </form>}
      {error && <p role="alert" className="text-sm font-medium text-red-800 dark:text-red-300">{error}</p>}
      {done && <p role="status" className="text-sm">{phase === 'signout'
        ? 'Your new password is saved. Sign-out didn’t finish. Try again before leaving this device.'
        : 'Sign in with your new password to get back on court.'}</p>}
      {phase === 'signout' && <Button className={primary} disabled={busy} onClick={endSession}>Retry sign-out</Button>}
      {phase === 'success' && <Button className={primary} onClick={() => navigate(signIn, { replace: true })}>Sign in</Button>}
    </section>
  </main>;
}
