import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MeasurementChoice } from '@/components/MeasurementChoice';
import { reportFailure } from "@/lib/launchHealth";
import { useState, useEffect, useRef } from "react";
import { confirmMfaSession, getMfaStatus } from '@/lib/mfa';
import { withAuthDeadline } from '@/lib/authDeadline';
import { useNavigate, Link, useSearchParams, useLocation } from "react-router-dom";
import { supabase, canReturnFromOAuth } from "@/integrations/supabase/client";
import { emailReturnUrl } from "@/lib/authEmail";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { RequestPasswordReset } from "@/components/auth/RequestPasswordReset";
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

function signupProblem(error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
  switch (code) {
    case 'weak_password':
      return 'Choose a stronger password that you don’t use elsewhere. Enter it in both password fields.';
    case 'email_address_invalid':
    case 'email_address_not_authorized':
      return 'We couldn’t send to that address. Check both email fields or use another address.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many attempts. Check your inbox for a confirmation link and wait a few minutes before trying again.';
    default:
      return 'We couldn’t confirm signup. Check your inbox for a link, or try again. If you already have an account, sign in below.';
  }
}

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
    : `${window.location.origin}/auth`;
  // The browser can reload the inbox instructions without putting an email in the URL.
  const needsConfirmation = searchParams.get('check') === 'unconfirmed';
  const awaitingConfirmation = searchParams.get('check') === 'inbox' || needsConfirmation;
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
  const [isForgotPassword, setIsForgotPassword] = useState(() => searchParams.get('mode') === 'recovery');
  const [signupError, setSignupError] = useState('');
  const signupNotice = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (signupError) signupNotice.current?.focus(); }, [signupError]);
  const [providerError, setProviderError] = useState('');
  const leaving = useRef(false);
  const signup = !isLogin && !isForgotPassword && !awaitingConfirmation;
  const [checked, setChecked] = useState({ state: false, email: false, password: false });
  const formLink = "font-semibold text-foreground underline underline-offset-4 decoration-foreground/60 hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring";
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState(() => searchParams.get('email') ?? "");
  const [confirmEmail, setConfirmEmail] = useState(() => searchParams.get('email') ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const emailMismatch = checked.email && !!confirmEmail && email.trim() !== confirmEmail.trim();
  const passwordMismatch = checked.password && !!confirmPassword && password !== confirmPassword;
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

  function changeMode(login: boolean, inbox?: 'inbox' | 'unconfirmed') {
    setIsLogin(login);
    setSignupError('');
    setChecked({ state: false, email: false, password: false });
    setIsForgotPassword(false);
    setProviderError('');
    setTosAccepted(false);
    setShowBiometric(false);
    setPassword('');
    setConfirmPassword('');
    if (!inbox) setConfirmationAddress('');
    const query = new URLSearchParams({ mode: login ? 'login' : 'signup', redirect: redirectPath });
    if (inbox) query.set('check', inbox);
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
    setSignupError('');
    if (!isLogin) setChecked({ state: true, email: true, password: true });
    const invalid = (field: string, message: string) => {
      document.getElementById(field)?.focus();
      toast.error(message);
    };
    // Validate based on mode
    const validationData = isLogin
      ? { email, password }
      : { email, password, firstName, lastName, state: selectedState };

    const validationResult = authSchema.safeParse(validationData);

    if (!validationResult.success) {
      const firstError = validationResult.error.errors[0];
      return invalid(String(firstError.path[0]), firstError.message);
    }

    if (!isLogin) {
      if (!selectedState) return invalid("state", "Please select your state");
      if (password.length < 8) return invalid("password", "Use at least 8 characters for a new password.");
      if (validationResult.data.email !== confirmEmail.trim()) return invalid("confirmEmail", "Email addresses must match");
      if (password !== confirmPassword) return invalid("confirmPassword", "Passwords must match");
      if (!tosAccepted) return invalid("tosAccepted", "Please accept the Terms of Service and Privacy Policy");
    }

    authFlowActive.current = true;
    setLoading(true);
    let awaitingMfa = false;

    try {
      // Save "stay signed in" preference
      try { localStorage.setItem('pulse_persist_session', staySignedIn.toString()); } catch { /* Optional preference. */ }
      if (assessmentReturn && !stashPostAuthRedirect(redirectPath)) throw new Error('Allow browser storage before signing in so your assessment can return here.');
      if (sharedReturn) stashPostAuthRedirect(redirectPath);

      if (isLogin) {
        const { data: authData, error: authError } = await withAuthDeadline(() => supabase.auth.signInWithPassword({
          email: validationResult.data.email,
          password,
        }), 25_000);

        if (authError?.code === 'email_not_confirmed') {
          setConfirmationAddress(validationResult.data.email);
          changeMode(true, 'unconfirmed');
          return;
        }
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
            emailRedirectTo: emailReturnUrl(callbackUrl),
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
          changeMode(true, 'inbox');
          toast.success("Check your email to finish signing in.");
        } else {
          throw new Error('We could not confirm signup. Check your inbox or sign in to continue.');
        }
      }
    } catch (error) {
      if (!isLogin) {
        void reportFailure('signup');
        setSignupError(signupProblem(error));
      } else {
        toast.error(error instanceof Error ? error.message : "Authentication failed");
      }
    } finally {
      setLoading(false);
      // Keep ownership through MFA. Success/cancel explicitly releases it.
      // A failed sign-in can be retried without a background redirect.
      authFlowActive.current = awaitingMfa;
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

  useEffect(() => {
    // Browser Back from the Google account chooser may restore the frozen form.
    const resume = () => {
      if (leaving.current) {
        leaving.current = false;
        clearPostAuthRedirect(redirectPath);
        setLoading(false);
      }
    };
    window.addEventListener('pageshow', resume);
    return () => window.removeEventListener('pageshow', resume);
  }, [redirectPath]);

  const handleOAuth = async (provider: "google" | "apple") => {
    if (loading || authFlowActive.current || leaving.current) return;
    leaving.current = true;
    setLoading(true);
    setProviderError('');
    const storageMessage = 'Allow site storage and try again in your browser, or sign in with email and password.';
    try {
      try { localStorage.setItem('pulse_persist_session', staySignedIn.toString()); } catch { throw new Error(storageMessage); }
      if (!stashPostAuthRedirect(redirectPath)) throw new Error(storageMessage);
      const { data, error } = await withAuthDeadline(() => supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: callbackUrl, skipBrowserRedirect: true },
      }));
      if (error || !data?.url) throw new Error('Couldn’t start sign-in. Check your connection and try again.');
      if (!canReturnFromOAuth()) throw new Error(storageMessage);
      window.location.assign(data.url);
    } catch (err) {
      setProviderError(err instanceof Error && err.message === storageMessage ? storageMessage :
        'Couldn’t start sign-in. Check your connection and try again.');
      clearPostAuthRedirect(redirectPath);
      leaving.current = false;
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    if (awaitingConfirmation || isForgotPassword || !isLogin || !email.includes('@')) {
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
  }, [awaitingConfirmation, email, isForgotPassword, isLogin, showPasswordLogin]);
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
    <div className="min-h-screen flex items-start md:items-center justify-center bg-secondary px-4 pb-6 [padding-top:calc(1rem+env(safe-area-inset-top))]">
      <div className={signup ? "w-full max-w-2xl" : "w-full max-w-md"}>
        {/* Logo — wordmark inherits cream from text-secondary-foreground
            so it floats on the dark surface as a brand moment instead of
            sitting in a foreign cream rectangle. */}
        <div className="mb-3 text-center text-secondary-foreground">
          <Link
            to="/"
            className="inline-block hover:opacity-80 transition-opacity"
            aria-label="PULSE — home"
          >
            <Logo compact className="h-12 w-auto mx-auto" />
          </Link>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {isForgotPassword ? "Reset Password" : needsConfirmation ? "Confirm your email" : awaitingConfirmation ? "Check your inbox" : assessmentReturn ? isLogin ? "Sign in to save your analysis" : "Keep your skill analysis" : isLogin ? "Welcome Back" : "Create Account"}
            </CardTitle>
            <CardDescription>
              {isForgotPassword
                ? "Use your PULSE account email to choose a new password."
                : awaitingConfirmation
                ? "Already confirmed or have an account? Sign in below."
                : assessmentReturn
                ? "Save your results privately and track your progress over time."
                : sharedReturn
                ? 'We’ll take you back to your shared page after you sign in.'
                : isLogin
                ? "Sign in to track your pickleball matches"
                : "Join free to play with friends and track your scores."}
            </CardDescription>
          </CardHeader>
          <CardContent className="sm:pt-0">
            {awaitingConfirmation && !isForgotPassword && <SignupConfirmation
              initialCooldown={!needsConfirmation} address={confirmationAddress} signInEmail={email} callbackUrl={emailReturnUrl(callbackUrl)} disabled={loading}
              onCorrect={() => { setEmail(confirmationAddress || email); changeMode(false); }}
            />}
            {sharedReturn && <div className="mb-3 text-sm">
              {awaitingConfirmation && <p role="status">Sign in here to return to the page you were exploring.</p>}
              <Link className={formLink + " inline-flex min-h-11 items-center"} to={redirectPath}>
                {roundRobinReturn ? "Back to event" : "Back to shared page"}
              </Link>
            </div>}
            {assessmentReturn && <div className="mb-4 rounded-xl border bg-muted/30 px-4 pb-1 pt-3 text-sm leading-relaxed">
              <p>{awaitingConfirmation ? 'If the link opens somewhere else, return here and sign in to save your answers.' : 'Finish signing in on this browser to bring your guest answers with you.'}</p>
              {awaitingConfirmation && <p role="status" className="font-medium">Your analysis is still waiting here. It hasn’t been saved to an account yet.</p>}
              <Link className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4" to="/skill-assessment" onClick={() => clearPostAuthRedirect(redirectPath)}>Back to my full analysis</Link>
            </div>}
            {isForgotPassword ? (
              <RequestPasswordReset initialEmail={email} onBack={address => {
                setEmail(address);
                setPassword('');
                if (searchParams.get('mode') === 'recovery') changeMode(true);
                else setIsForgotPassword(false);
              }} />
            ) : showBiometric && isLogin ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    autoCapitalize="none"
                    maxLength={255}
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
                    {providerError && <p role="alert" className="text-sm font-medium text-red-800 dark:text-red-300">{providerError}</p>}
                    <Dialog open={!!provider} onOpenChange={open => { if (!open) setProvider(null); }}>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Continue with {provider === 'apple' ? 'Apple' : 'Google'}</DialogTitle>
                          <DialogDescription className="leading-relaxed">
                            This may create a new PULSE account. I’m at least 13, have guardian permission if under 18,
                            and agree to the <a href="/terms" target="_blank" rel="noopener noreferrer" className={formLink}>Terms of Service</a> and <a href="/privacy" target="_blank" rel="noopener noreferrer" className={formLink}>Privacy Policy</a>.
                          </DialogDescription>
                        </DialogHeader>
                        {provider === 'google' && /Instagram|FBAN|FBAV|TikTok|BytedanceWebview/i.test(navigator.userAgent) && (
                          <p className="text-sm leading-relaxed">
                            Google may block sign-in inside a social app. {assessmentReturn
                              ? 'Use email here to keep your assessment in this browser.'
                              : 'Use email here, or open this page in your regular browser for Google sign-in.'}
                          </p>
                        )}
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
              <form onSubmit={handleAuth} className={signup ? "grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 sm:gap-y-3 [&_input:not([type=checkbox])]:h-11" : "space-y-4"}>
                {!isLogin && (
                  <>
                    <div className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-1">
                      <div className="space-y-1">
                        <Label htmlFor="firstName">First Name *</Label>
                        <Input
                          id="firstName"
                          aria-describedby="league-name-hint"
                          maxLength={50}
                          autoComplete="given-name"
                          type="text"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          required
                          placeholder="First name"
                          disabled={loading}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="lastName">Last Name *</Label>
                        <Input
                          id="lastName"
                          aria-describedby="league-name-hint"
                          maxLength={50}
                          autoComplete="family-name"
                          type="text"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          required
                          placeholder="Last name"
                          disabled={loading}
                        />
                      </div>
                      <p id="league-name-hint" className="col-span-2 text-xs leading-relaxed text-muted-foreground">
                        First and last names lock at signup for leagues. You can edit your display name later.
                      </p>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="state">US State *</Label>
                      <Select
                        value={selectedState}
                        onValueChange={(value) => setSelectedState(value)}
                        disabled={loading}
                      >
                        <SelectTrigger id="state" className="h-11" aria-required="true" aria-invalid={checked.state && !selectedState}
                          aria-describedby={checked.state && !selectedState ? 'state-hint state-error' : 'state-hint'}>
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
                      <p id="state-hint" className="text-xs text-muted-foreground">Other players can see your state on your profile.</p>
                      {checked.state && !selectedState && (
                        <p id="state-error" className="text-xs font-medium text-red-800 dark:text-red-300">Please select your state</p>
                      )}
                    </div>
                  </>
                )}
                
                <div className="space-y-1">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    autoCapitalize="none"
                    maxLength={255}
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
                  <div className="space-y-1">
                    <Label htmlFor="confirmEmail">Confirm Email</Label>
                    <Input
                      id="confirmEmail"
                      autoCapitalize="none"
                      maxLength={255}
                      onBlur={() => setChecked(previous => ({ ...previous, email: true }))}
                      aria-invalid={emailMismatch}
                      aria-describedby={emailMismatch ? "confirmEmail-error" : undefined}
                      autoComplete="email"
                      type="email"
                      value={confirmEmail}
                      onChange={(e) => setConfirmEmail(e.target.value)}
                      required
                      placeholder="your@email.com"
                      className={emailMismatch ? "border-red-500" : ""}
                      disabled={loading}
                    />
                    {emailMismatch && (
                      <p id="confirmEmail-error" className="text-xs font-medium text-red-800 dark:text-red-300">Email addresses must match</p>
                    )}
                  </div>
                )}

                <div className="space-y-1">
                  <Label htmlFor="password">Password</Label>
                  <PasswordInput
                    key={isLogin ? "login" : "signup"}
                    id="password"
                    autoComplete={isLogin ? "current-password" : "new-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder={isLogin ? "Enter password" : "At least 8 characters"}
                    minLength={isLogin ? 6 : 8}
                    maxLength={72}
                    disabled={loading}
                  />
                </div>

                {!isLogin && (
                  <div className="space-y-1">
                    <Label htmlFor="confirmPassword">Confirm Password</Label>
                    <PasswordInput
                      id="confirmPassword"
                      onBlur={() => setChecked(previous => ({ ...previous, password: true }))}
                      aria-invalid={passwordMismatch}
                      aria-describedby={passwordMismatch ? "confirmPassword-error" : undefined}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      placeholder="Re-enter password"
                      minLength={8}
                      maxLength={72}
                      className={passwordMismatch ? "border-red-500" : ""}
                      disabled={loading}
                    />
                    {passwordMismatch && (
                      <p id="confirmPassword-error" className="text-xs font-medium text-red-800 dark:text-red-300">Passwords must match</p>
                    )}
                  </div>
                )}

                {!isLogin && (
                  <div className="flex items-start space-x-2 pt-2 sm:col-span-2">
                    <Checkbox 
                      id="tosAccepted"
                      aria-required="true"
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
                        disabled={loading}
                        onClick={() => { setIsForgotPassword(true); setPassword(""); setProviderError(""); }}
                        className={formLink + " min-h-11"}
                      >
                        Forgot password?
                      </button>
                    </div>
                  </>
                )}

                {!isLogin && <div className="sm:col-span-2 [&>div]:max-w-none"><MeasurementChoice /></div>}
                {signup && signupError && (
                  <p role="alert" tabIndex={-1} ref={signupNotice} className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-900 dark:bg-red-950 dark:text-red-100 sm:col-span-2">
                    {signupError}
                  </p>
                )}
                <Button type="submit" className="min-h-12 w-full rounded-full sm:col-span-2" disabled={loading}>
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
