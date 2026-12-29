import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MeasurementChoice } from '@/components/MeasurementChoice';
import { reportFailure } from "@/lib/launchHealth";
import { useState, useEffect, useRef } from "react";
import { confirmMfaSession, getMfaStatus } from '@/lib/mfa';
import { withAuthDeadline } from '@/lib/authDeadline';
import { useNavigate, Link, useSearchParams, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { sendAuthEmail } from "@/lib/authEmail";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { z } from "zod";
import { MFAChallenge } from "@/components/auth/MFAChallenge";
import { EmailMFAChallenge } from "@/components/auth/EmailMFAChallenge";
import { SignupConfirmation } from "@/components/auth/SignupConfirmation";
import { BiometricLogin } from "@/components/auth/BiometricLogin";
import { Logo } from "@/components/Logo";
import {
  clearPostAuthRedirect,
  peekNavigationRedirect,
  sanitizeRedirectPath,
  stashPostAuthRedirect,
  isSharedPageReturnPath,
  isAuthCallbackReturnPath,
  isRoundRobinReturnPath,
  isAssessmentSaveRedirect,
} from "@/lib/authRedirect";

const GoogleIcon = () => (
  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.74-6-6.1s2.7-6.1 6-6.1c1.9 0 3.16.8 3.88 1.5l2.65-2.55C16.94 3.3 14.7 2.3 12 2.3 6.85 2.3 2.7 6.45 2.7 11.6S6.85 20.9 12 20.9c6.93 0 9.3-4.87 9.3-9.4 0-.63-.07-1.1-.16-1.3H12z"/>
  </svg>
);

const AppleIcon = () => (
  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M16.365 1.43c0 1.14-.466 2.23-1.226 3.01-.816.84-2.144 1.49-3.235 1.41-.135-1.1.418-2.25 1.142-3.01.81-.85 2.213-1.49 3.319-1.41zM20.5 17.27c-.55 1.28-.81 1.85-1.52 2.98-.99 1.57-2.39 3.53-4.12 3.55-1.54.02-1.94-1.01-4.03-1-2.09.01-2.53 1.02-4.07 1-1.73-.02-3.06-1.79-4.05-3.36C.92 17.54-.13 12.6 1.96 9.34 3.43 7.06 5.77 5.71 7.99 5.71c2.26 0 3.68 1.24 5.55 1.24 1.81 0 2.92-1.24 5.54-1.24 1.97 0 4.07 1.08 5.55 2.94-4.88 2.67-4.09 9.65.87 8.62z"/>
  </svg>
);

// State list comes from the shared module; Auth historically stores the FULL
// state name (not the 2-letter code), so we use US_STATE_NAMES here. Keep this
// format until a deliberate data migration switches to codes everywhere.
import { US_STATE_NAMES } from "@/lib/us-states";
import { isNativeApp } from "@/lib/platform";

// Zod needs a non-empty tuple at compile time. The shared array is readonly
// string[], so we cast to the tuple shape Zod expects without changing values.
const US_STATE_NAMES_TUPLE = US_STATE_NAMES as unknown as readonly [string, ...string[]];

const authSchema = z.object({
  email: z.string().trim().email("Invalid email address").max(255, "Email too long"),
  password: z.string().min(6, "Password must be at least 6 characters").max(72, "Password too long"),
  firstName: z.string().trim().min(1, "First name is required").max(50, "First name too long").optional(),
  lastName: z.string().trim().min(1, "Last name is required").max(50, "Last name too long").optional(),
  state: z.enum(US_STATE_NAMES_TUPLE, {
    errorMap: () => ({ message: "Please select your state" }),
  }).optional(),
});

const waitForAuthenticatedUser = async (expectedUserId: string | undefined) => {
  const { data: { user }, error } = await withAuthDeadline(() => supabase.auth.getUser());
  if (error || !user || user.id !== expectedUserId) {
    throw error || new Error("Sign-in completed, but the session was not ready. Please try again.");
  }
  return user;
};

// OAuth providers default to enabled. Individual environments can explicitly
// disable a provider until its Supabase credentials are configured.
const googleOAuthEnabled = import.meta.env.VITE_AUTH_GOOGLE !== "false";
const appleOAuthEnabled = import.meta.env.VITE_AUTH_APPLE !== "false";

const Auth = () => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  // Auth bounce protocol: AuthGuard now passes the full URL (pathname +
  // search + hash) as `returnTo` in location.state. Preferred over the
  // legacy ?redirect=… query param because it preserves search params
  // like ?invite=XYZ-ABCD that the player tried to deep-link with.
  const returnFromState = (location.state as { returnTo?: string } | null)?.returnTo;
  // OAuth redirects strip location.state, so we also persist the intended
  // destination in sessionStorage and restore it after the provider bounces
  // back to /auth (or directly to origin).
  const stashedReturn = typeof window !== 'undefined' ? peekNavigationRedirect() : null;
  const redirectPath = sanitizeRedirectPath(returnFromState || searchParams.get('redirect') || stashedReturn);
  const assessmentReturn = isAssessmentSaveRedirect(redirectPath);
  const roundRobinReturn = isRoundRobinReturnPath(redirectPath);
  const sharedReturn = isSharedPageReturnPath(redirectPath);
  const callbackUrl = isAuthCallbackReturnPath(redirectPath)
    ? `${window.location.origin}/auth?${new URLSearchParams({ redirect: redirectPath })}`
    : undefined;
  // The browser can reload the inbox instructions without putting an email in the URL.
  const awaitingConfirmation = searchParams.get('check') === 'inbox';
  const [confirmationAddress, setConfirmationAddress] = useState('');

  // Already-logged-in detection. If a returning user lands on /auth (via
  // bookmark, deep link, or stale tab), bounce them to their dashboard
  // instead of showing the sign-in form. QoL pass — no form-flash.
  const [sessionChecked, setSessionChecked] = useState(false);
  const [alreadyAuthed, setAlreadyAuthed] = useState(false);
  // A password session arrives before the MFA check. This form owns that
  // transition until the challenge finishes; background listeners must wait.
  const authFlowActive = useRef(false);
  const [sessionCheckError, setSessionCheckError] = useState(false);
  const [sessionCheckAttempt, setSessionCheckAttempt] = useState(0);

  const [isLogin, setIsLogin] = useState(() => awaitingConfirmation || searchParams.get('mode') !== 'signup');
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const assessmentSignup = assessmentReturn && !isLogin && !isForgotPassword;
  const formLink = "font-semibold text-foreground underline underline-offset-4 decoration-foreground/60 hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring";
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState(() => searchParams.get('email') ?? "");
  const [confirmEmail, setConfirmEmail] = useState(() => searchParams.get('email') ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [selectedState, setSelectedState] = useState<string>("");
  const [showMFAChallenge, setShowMFAChallenge] = useState(false);
  const [showEmailMFA, setShowEmailMFA] = useState(false);
  const [showBiometric, setShowBiometric] = useState(false);
  const [showPasswordLogin, setShowPasswordLogin] = useState(false);
  const [staySignedIn, setStaySignedIn] = useState(() => {
    // Check localStorage for persisted preference (default to true)
    try {
      const saved = localStorage.getItem('pulse_persist_session');
      return saved === null ? true : saved === 'true';
    } catch { return true; }
  });
  const [provider, setProvider] = useState<'google' | 'apple' | null>(null);
  const [tosAccepted, setTosAccepted] = useState(false);
  const navigate = useNavigate();

  function changeMode(login: boolean, inbox = false) {
    setIsLogin(login);
    setIsForgotPassword(false);
    setTosAccepted(false);
    setShowBiometric(false);
    setPassword('');
    setConfirmPassword('');
    if (!inbox) setConfirmationAddress('');
    const query = new URLSearchParams({ mode: login ? 'login' : 'signup', redirect: redirectPath });
    if (inbox) query.set('check', 'inbox');
    navigate('/auth?' + query, { replace: true });
    window.scrollTo(0, 0);
  }

  // Session check — runs once on mount. If the user is already signed in,
  // we mark alreadyAuthed=true and show a brief redirect screen instead of
  // the sign-in form.
  useEffect(() => {
    let cancelled = false;
    let checkId = 0;
    const resolveSession = async (userId: string) => {
      const generation = ++checkId;
      const security = await getMfaStatus();
      if (cancelled || generation !== checkId || authFlowActive.current) return;
      if (security.userId !== userId) throw new Error('Session changed during verification.');
      if (security.verified) setAlreadyAuthed(true);
      else if (security.method === 'email' || security.method === 'authenticator') {
        authFlowActive.current = true;
        setShowEmailMFA(security.method === 'email');
        setShowMFAChallenge(security.method === 'authenticator');
      } else throw new Error('This verification method needs account support.');
      setSessionChecked(true);
    };
    const failed = () => { if (!cancelled && !authFlowActive.current) { setSessionCheckError(true); setSessionChecked(true); } };
    withAuthDeadline(() => supabase.auth.getUser()).then(async ({ data: { user }, error }) => {
      if (cancelled || authFlowActive.current) return;
      if (error && error.name !== 'AuthSessionMissingError' && error.status !== 401 && error.status !== 403) throw error;
      if (user) {
        await resolveSession(user.id);
        return;
      }
      setSessionChecked(true);
    }).catch(failed);

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!cancelled && !authFlowActive.current && session?.user) {
        // Defer Supabase calls until its auth event callback has released its lock.
        setTimeout(() => { if (!cancelled) void resolveSession(session.user.id).catch(failed); }, 0);
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [sessionCheckAttempt]);

  // Once the session check confirms we're authed, send the user along.
  useEffect(() => {
    if (alreadyAuthed) {
      if (!assessmentReturn && !sharedReturn) clearPostAuthRedirect(redirectPath);
      navigate(redirectPath, { replace: true });
    }
  }, [alreadyAuthed, redirectPath, assessmentReturn, sharedReturn, navigate]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || authFlowActive.current) return;
    authFlowActive.current = true;
    setLoading(true);
    let awaitingMfa = false;

    try {
      // Validate based on mode
      const validationData = isLogin 
        ? { email, password }
        : { email, password, firstName, lastName, state: selectedState };
      
      const validationResult = authSchema.safeParse(validationData);
      
      if (!validationResult.success) {
        const firstError = validationResult.error.errors[0];
        toast.error(firstError.message);
        setLoading(false);
        return;
      }

      if (!isLogin) {
        // Signup validations
        if (validationResult.data.email !== confirmEmail.trim()) {
          toast.error("Email addresses must match");
          setLoading(false);
          return;
        }

        if (password !== confirmPassword) {
          toast.error("Passwords must match");
          setLoading(false);
          return;
        }

        if (!selectedState) {
          toast.error("Please select your state");
          setLoading(false);
          return;
        }

        if (!tosAccepted) {
          toast.error("Please accept the Terms of Service and Privacy Policy");
          setLoading(false);
          return;
        }
      }

      // Save "stay signed in" preference
      try { localStorage.setItem('pulse_persist_session', staySignedIn.toString()); } catch { /* Optional preference. */ }
      if (assessmentReturn && !stashPostAuthRedirect(redirectPath)) throw new Error('Allow browser storage before signing in so your assessment can return here.');
      if (sharedReturn) stashPostAuthRedirect(redirectPath);

      if (isLogin) {
        const { data: authData, error: authError } = await withAuthDeadline(() => supabase.auth.signInWithPassword({
          email: validationResult.data.email,
          password,
        }), 25_000);

        if (authError) throw authError;

        const security = await getMfaStatus();
        if (security.userId !== authData.user?.id) throw new Error('Your account changed. Please sign in again.');

        if (!security.verified && security.method === 'authenticator') {
          awaitingMfa = true;
          // Need to complete MFA challenge
          setShowMFAChallenge(true);
          return;
        } else if (!security.verified && security.method === 'email') {
          awaitingMfa = true;
          setShowEmailMFA(true);
          return;
        }
        if (!security.verified) throw new Error('This verification method needs account support.');

        await waitForAuthenticatedUser(authData.user?.id);
        toast.success("Logged in successfully!");
        navigate(redirectPath, { replace: true });
      } else {
        const { email: address, firstName: first, lastName: last } = validationResult.data;
        const { data: authData, error: authError } = await withAuthDeadline(() => supabase.auth.signUp({
          email: address,
          password,
          options: {
            ...(callbackUrl ? { emailRedirectTo: callbackUrl } : {}),
            data: {
              first_name: first,
              last_name: last,
              full_name: `${first} ${last}`.trim(),
              state: selectedState,
            }
          }
        }), 25_000);

        if (authError) throw authError;

        if (authData.session) {
          await waitForAuthenticatedUser(authData.user?.id);
          toast.success("Account created! Welcome to PULSE!");
          navigate(redirectPath, { replace: true });
        } else if (authData.user) {
          setConfirmationAddress(address);
          setEmail(address);
          setConfirmEmail('');
          changeMode(true, true);
          toast.success("Check your email to finish signing in.");
        } else {
          throw new Error('We could not confirm signup. Check your inbox or sign in to continue.');
        }
      }
    } catch (error) {
      if (!isLogin) void reportFailure('signup');
      toast.error(error instanceof Error ? error.message : "Authentication failed");
    } finally {
      setLoading(false);
      // Keep ownership through MFA. Success/cancel explicitly releases it.
      // A failed sign-in can be retried without a background redirect.
      authFlowActive.current = awaitingMfa;
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);

    try {
      const emailValidation = z.string().email("Invalid email address").safeParse(email);
      
      if (!emailValidation.success) {
        toast.error("Please enter a valid email address");
        setLoading(false);
        return;
      }

      await withAuthDeadline(() => sendAuthEmail({
        type: "recovery",
        email,
        redirectTo: `${window.location.origin}/reset-password`,
      }), 25_000);

      toast.success("If your account is eligible, look for a reset link in your inbox.");
      setIsForgotPassword(false);
      setEmail("");
    } catch (error) {
      void reportFailure('reset');
      const errorMessage = error instanceof Error ? error.message : "An error occurred";
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleMFASuccess = async () => {
    try {
      await confirmMfaSession();
      authFlowActive.current = false;
      setShowMFAChallenge(false);
      setShowEmailMFA(false);
      toast.success("Logged in successfully!");
      navigate(redirectPath, { replace: true });
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not confirm verification.'); }
  };

  const handleMFACancel = async () => {
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
      setShowMFAChallenge(false);
      setShowEmailMFA(false);
      authFlowActive.current = false;
      setAlreadyAuthed(false);
      setSessionCheckError(false);
      setSessionChecked(true);
      toast.info("Signed out on this device. Your assessment is still here.");
    } catch { toast.error('Could not sign out. Check your connection and retry.'); }
  };

  const handleBiometricSuccess = () => {
    toast.success("Logged in successfully!");
    navigate(redirectPath, { replace: true });
  };

  const handleOAuth = async (provider: "google" | "apple") => {
    if (loading || authFlowActive.current) return;
    setLoading(true);
    try {
      try { localStorage.setItem('pulse_persist_session', staySignedIn.toString()); } catch { /* Optional preference. */ }
      // Stash the intended deep link — OAuth strips React Router location.state
      // when the browser bounces back from the provider.
      if (!stashPostAuthRedirect(redirectPath) && assessmentReturn) throw new Error('Allow browser storage before signing in so your assessment can return here.');
      // Assessment and shared-page links carry their destination through the provider.
      const { error } = await withAuthDeadline(() => supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: callbackUrl ?? window.location.origin,
        },
      }), 25_000);
      if (error) {
        toast.error(error.message || `Could not sign in with ${provider}`);
        clearPostAuthRedirect(redirectPath);
        setLoading(false);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "OAuth sign-in failed");
      clearPostAuthRedirect(redirectPath);
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    if (awaitingConfirmation || !isLogin || !email.includes('@')) {
      setShowBiometric(false);
      return;
    }
    const debounce = setTimeout(async () => {
      try {
        const { data, error } = await supabase.functions.invoke('get-biometric-credentials', { body: { email } });
        if (cancelled) return;
        const available = !error && !!data?.biometric_enabled && data?.credentials?.length > 0 && window.PublicKeyCredential !== undefined;
        setShowBiometric(available && !showPasswordLogin);
      } catch {
        if (!cancelled) setShowBiometric(false);
      }
    }, 500);
    return () => { cancelled = true; clearTimeout(debounce); };
  }, [awaitingConfirmation, email, isLogin, showPasswordLogin]);
  // Short-circuit while we check the session, or while we're bouncing
  // an already-authed user. Avoids the sign-in form flashing on screen
  // for returning users.
  if (sessionCheckError && !alreadyAuthed) {
    return <div className="min-h-screen flex items-center justify-center p-6"><div role="alert" className="max-w-sm space-y-4 text-center"><h1 className="text-xl font-semibold">Couldn’t check your session</h1><p>Check your connection and try again, or sign out on this device to start a fresh sign-in. Your assessment stays in this browser.</p><Button onClick={() => { setSessionCheckError(false); setSessionChecked(false); setSessionCheckAttempt(n => n + 1); }}>Retry session check</Button><Button variant="outline" onClick={() => void handleMFACancel()}>Sign out on this device</Button></div></div>;
  }
  if (!sessionChecked || alreadyAuthed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-secondary">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          {alreadyAuthed && (
            <p className="text-sm text-muted-foreground">Already signed in — taking you in…</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-start md:items-center justify-center bg-secondary p-4 md:py-12 [padding-top:calc(2rem+env(safe-area-inset-top))]">
      <div className={assessmentSignup ? "w-full max-w-2xl" : "w-full max-w-md"}>
        {/* Logo — wordmark inherits cream from text-secondary-foreground
            so it floats on the dark surface as a brand moment instead of
            sitting in a foreign cream rectangle. */}
        <div className={assessmentReturn ? "mb-4 text-center text-secondary-foreground" : "text-center mb-6 md:mb-10 text-secondary-foreground"}>
          <Link
            to="/"
            className="inline-block hover:opacity-80 transition-opacity"
            aria-label="PULSE — home"
          >
            <Logo className={assessmentReturn ? "h-16 w-auto mx-auto" : "h-28 md:h-36 w-auto mx-auto"} showSubtitle={!assessmentReturn} />
          </Link>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {isForgotPassword ? "Reset Password" : awaitingConfirmation ? "Check your inbox" : assessmentReturn ? isLogin ? "Sign in to save your analysis" : "Keep your skill analysis" : isLogin ? "Welcome Back" : "Create Account"}
            </CardTitle>
            <CardDescription>
              {isForgotPassword
                ? "Enter your email to receive a password reset link"
                : awaitingConfirmation
                ? "Already confirmed or have an account? Sign in below."
                : assessmentReturn
                ? "Save your results privately and track your progress over time."
                : sharedReturn
                ? 'Create a free PULSE account or sign in to join in. We’ll bring you back to the page you were exploring.'
                : isLogin
                ? "Sign in to track your pickleball matches"
                : "Join PULSE to start tracking your rating"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {awaitingConfirmation && !isForgotPassword && <SignupConfirmation
              address={confirmationAddress} signInEmail={email} callbackUrl={callbackUrl} disabled={loading}
              onCorrect={() => { setEmail(confirmationAddress || email); changeMode(false); }}
            />}
            {sharedReturn && <div className="mb-5 space-y-2 rounded-xl border bg-muted/30 p-3 text-sm">
              {awaitingConfirmation && <p role="status">Sign in here to return to the page you were exploring.</p>}
              <Link className="inline-block min-h-11 text-foreground underline underline-offset-4" to={redirectPath}>{roundRobinReturn ? "Back to event" : "Back to shared page"}</Link>
            </div>}
            {assessmentReturn && <div className="mb-4 rounded-xl border bg-muted/30 px-4 pb-1 pt-3 text-sm leading-relaxed">
              <p>{awaitingConfirmation ? 'If the link opens somewhere else, return here and sign in to save your answers.' : 'Finish signing in on this browser to bring your guest answers with you.'}</p>
              {awaitingConfirmation && <p role="status" className="font-medium">Your analysis is still waiting here. It hasn’t been saved to an account yet.</p>}
              <Link className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4" to="/skill-assessment" onClick={() => clearPostAuthRedirect(redirectPath)}>Back to my full analysis</Link>
            </div>}
            {isForgotPassword ? (
              <form onSubmit={handlePasswordReset} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    autoComplete={isLogin ? "username" : "email"}
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="your@email.com"
                  />
                </div>

                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? "Sending..." : "Send Reset Link"}
                </Button>

                <div className="text-center text-sm">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setIsForgotPassword(false);
                      setEmail("");
                    }}
                    className={formLink}
                  >
                    Back to sign in
                  </button>
                </div>
              </form>
            ) : showBiometric && isLogin ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    autoComplete={isLogin ? "username" : "email"}
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setShowPasswordLogin(false);
                    }}
                    placeholder="your@email.com"
                  />
                </div>

                <BiometricLogin
                  email={email}
                  onSuccess={handleBiometricSuccess}
                  onFallback={() => setShowPasswordLogin(true)}
                />
              </div>
            ) : (
              <>
                {/* Social sign-in is WEB-ONLY: Google blocks OAuth inside the
                    native WebView (disallowed_useragent), so on the installed
                    app we hide these and show email/password only. Re-enable on
                    native once the Custom-Tab OAuth flow lands (see
                    GOOGLE_PLAY_LAUNCH.md §8). */}
                {!isNativeApp() && (googleOAuthEnabled || appleOAuthEnabled) && (
                  <>
                    <div className="space-y-2 mb-4">
                      {googleOAuthEnabled && (
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full"
                          onClick={() => setProvider("google")}
                          disabled={loading}
                        >
                          <GoogleIcon />
                          <span className="ml-2">Continue with Google</span>
                        </Button>
                      )}
                      {appleOAuthEnabled && (
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full"
                          onClick={() => setProvider("apple")}
                          disabled={loading}
                        >
                          <AppleIcon />
                          <span className="ml-2">Continue with Apple</span>
                        </Button>
                      )}
                    </div>
                    <Dialog open={!!provider} onOpenChange={open => { if (!open) setProvider(null); }}>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Continue with {provider === 'apple' ? 'Apple' : 'Google'}</DialogTitle>
                          <DialogDescription className="leading-relaxed">
                            This may create a new PULSE account. I’m at least 13, have guardian permission if under 18,
                            and agree to the <a href="/terms" target="_blank" rel="noopener noreferrer" className={formLink}>Terms of Service</a> and <a href="/privacy" target="_blank" rel="noopener noreferrer" className={formLink}>Privacy Policy</a>.
                          </DialogDescription>
                        </DialogHeader>
                        <DialogFooter>
                          <Button variant="ghost" onClick={() => setProvider(null)}>Cancel</Button>
                          <Button disabled={loading} onClick={() => {
                            if (provider) void handleOAuth(provider);
                            setProvider(null);
                          }}>Agree and continue</Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                    <div className="relative my-4">
                      <div className="absolute inset-0 flex items-center">
                        <span className="w-full border-t" />
                      </div>
                      <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-card px-2 text-muted-foreground">or continue with email</span>
                      </div>
                    </div>
                  </>
                )}
              <form onSubmit={handleAuth} className={assessmentSignup ? "grid gap-x-4 gap-y-3 sm:grid-cols-2" : "space-y-4"}>
                {!isLogin && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label htmlFor="firstName">First Name *</Label>
                        <Input
                          id="firstName"
                          autoComplete="given-name"
                          type="text"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          required
                          placeholder="First name"
                          disabled={loading}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="lastName">Last Name *</Label>
                        <Input
                          id="lastName"
                          autoComplete="family-name"
                          type="text"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          required
                          placeholder="Last name"
                          disabled={loading}
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="state">State</Label>
                      <Select
                        value={selectedState}
                        onValueChange={(value) => setSelectedState(value)}
                        disabled={loading}
                      >
                        <SelectTrigger id="state">
                          <SelectValue placeholder="Select your state" />
                        </SelectTrigger>
                        <SelectContent>
                          {US_STATE_NAMES.map((state) => (
                            <SelectItem key={state} value={state}>
                              {state}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                )}
                
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    autoComplete={isLogin ? "username" : "email"}
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (!isLogin) {
                        setShowPasswordLogin(false);
                      }
                    }}
                    required
                    placeholder="your@email.com"
                    disabled={loading}
                  />
                </div>

                {!isLogin && (
                  <div className="space-y-2">
                    <Label htmlFor="confirmEmail">Confirm Email</Label>
                    <Input
                      id="confirmEmail"
                      autoComplete="email"
                      type="email"
                      value={confirmEmail}
                      onChange={(e) => setConfirmEmail(e.target.value)}
                      required
                      placeholder="your@email.com"
                      className={confirmEmail && email.trim() !== confirmEmail.trim() ? "border-red-500" : ""}
                      disabled={loading}
                    />
                    {confirmEmail && email.trim() !== confirmEmail.trim() && (
                      <p className="text-xs font-medium text-red-800 dark:text-red-300">Email addresses must match</p>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    autoComplete={isLogin ? "current-password" : "new-password"}
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder={isLogin ? "Enter password" : "Create password"}
                    minLength={6}
                    disabled={loading}
                  />
                </div>

                {!isLogin && (
                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">Confirm Password</Label>
                    <Input
                      id="confirmPassword"
                      autoComplete="new-password"
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      placeholder="Re-enter password"
                      minLength={6}
                      className={confirmPassword && password !== confirmPassword ? "border-red-500" : ""}
                      disabled={loading}
                    />
                    {confirmPassword && password !== confirmPassword && (
                      <p className="text-xs font-medium text-red-800 dark:text-red-300">Passwords must match</p>
                    )}
                  </div>
                )}

                {!isLogin && (
                  <div className="flex items-start space-x-2 pt-2 sm:col-span-2">
                    <Checkbox 
                      id="tosAccepted" 
                      checked={tosAccepted}
                      onCheckedChange={(checked) => setTosAccepted(checked as boolean)}
                      disabled={loading}
                      className="mt-0.5"
                    />
                    <Label 
                      htmlFor="tosAccepted" 
                      className="text-sm font-normal leading-relaxed cursor-pointer"
                    >
                      I’m at least 13, have guardian permission if under 18, and agree to the{" "}
                      <a
                        href="/terms"
                        target="_blank"
                        rel="noopener noreferrer"
                        className={formLink}
                        onClick={(e) => e.stopPropagation()}
                      >
                        Terms of Service
                      </a>
                      {" "}and{" "}
                      <a
                        href="/privacy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className={formLink}
                        onClick={(e) => e.stopPropagation()}
                      >
                        Privacy Policy
                      </a>
                    </Label>
                  </div>
                )}

                {isLogin && (
                  <>
                    <div className="flex items-center space-x-2">
                      <Checkbox 
                        id="staySignedIn" 
                        checked={staySignedIn}
                        onCheckedChange={(checked) => setStaySignedIn(checked as boolean)}
                      />
                      <Label 
                        htmlFor="staySignedIn" 
                        className="text-sm font-normal cursor-pointer"
                      >
                        Stay signed in
                      </Label>
                    </div>
                    <div className="text-right text-sm">
                      <button
                        type="button"
                        onClick={() => setIsForgotPassword(true)}
                        className={formLink + " min-h-11"}
                      >
                        Forgot password?
                      </button>
                    </div>
                  </>
                )}

                {!isLogin && <div className="sm:col-span-2"><MeasurementChoice /></div>}
                <Button type="submit" className={assessmentReturn ? "min-h-12 w-full rounded-full sm:col-span-2" : "w-full"} disabled={loading}>
                  {loading ? "Please wait..." : assessmentReturn ? isLogin ? "Sign in & save analysis" : "Create free account" : isLogin ? "Sign In" : "Sign Up"}
                </Button>

                <div className="text-center text-sm sm:col-span-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => changeMode(!isLogin)}
                    className={formLink + " min-h-11"}
                  >
                    {isLogin
                      ? "Don't have an account? Sign up"
                      : "Already have an account? Sign in"}
                  </button>
                </div>
              </form>
              </>
            )}
          </CardContent>
        </Card>

        <MFAChallenge
          open={showMFAChallenge}
          onSuccess={handleMFASuccess}
          onCancel={handleMFACancel}
        />

        <EmailMFAChallenge
          open={showEmailMFA}
          email={email}
          onSuccess={handleMFASuccess}
          onCancel={handleMFACancel}
        />
      </div>
    </div>
  );
};

export default Auth;
