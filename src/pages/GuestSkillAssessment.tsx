import { publicAppUrl, copyText, shareLink } from "@/lib/share";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookmarkPlus, CheckCircle2, CircleAlert, Loader2, LockKeyhole, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogHeader, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import assessmentPublic from '@/lib/skill/assessmentPublic.json';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/Logo';
import '@/components/skill/assessment-brand.css';
import { PageSEO } from '@/components/seo/PageSEO';
import { AssessmentArtwork } from '@/components/skill/AssessmentArtwork';
import { SkillIntro } from '@/components/skill/SkillIntro';
import { useGuestSkillAssessment } from '@/hooks/useGuestSkillAssessment';
import { useAuthState } from '@/hooks/useAuthState';
import { supabase } from '@/integrations/supabase/client';
import { clearPostAuthRedirect, peekPostAuthRedirect, stashPostAuthRedirect } from '@/lib/authRedirect';
import { ASSESSMENT_PATH, canAutoSaveGuest, guestSaveReturnPath } from '@/lib/skill/guestAssessment';
import { trackAssessmentFunnel } from '@/lib/skill/assessmentFunnel';
import type { ScoringSnapshot } from '@/lib/skill/scoring';
import { claimGuestReport, GuestClaimError, type ClaimFailure } from '@/lib/skill/claimGuestReport';

const AssessmentWizard = lazy(() => import('@/components/skill/AssessmentWizard').then(m => ({ default: m.AssessmentWizard })));
const SkillFingerprint = lazy(() => import('@/components/skill/SkillFingerprint').then(m => ({ default: m.SkillFingerprint })));
const AssessmentShareDialog = lazy(() => import('@/components/skill/AssessmentShareDialog'));
const savedPath = '/player/self-assessment?mode=view';
const savedLogin = `/auth?mode=login&redirect=${encodeURIComponent(savedPath)}`;

function SavedAssessmentPrompt() {
  return <div className="skill-start">
    <section className="skill-intro-hero">
      <AssessmentArtwork />
      <div className="skill-start-title">
        <div className="skill-overline">Assessment history</div>
        <h1>Your saved <em>results.</em></h1>
      </div>
      <p>Sign in with the account you used to save your skill assessment.</p>
      <div className="skill-start-action">
        <Button asChild className="skill-primary-button min-h-12 h-auto w-full gap-2 whitespace-normal rounded-full">
          <Link to={savedLogin} replace>Sign in to view results <ArrowRight size={18} aria-hidden /></Link>
        </Button>
      </div>
    </section>
    <div className="skill-start-note"><LockKeyhole size={15} aria-hidden />Your individual answers stay private.</div>
    <Link className="skill-start-guide" to={ASSESSMENT_PATH} replace>Go to the free assessment <ArrowRight size={16} aria-hidden /></Link>
  </div>;
}

export default function GuestSkillAssessment() {
  const a = useGuestSkillAssessment();
  const auth = useAuthState();
  const navigate = useNavigate();
  const location = useLocation();
  const [shareId, setShareId] = useState<string | null>(null);
  const [replaceId, setReplaceId] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<ClaimFailure | null>(null);
  const [savedReport, setSaved] = useState<{ id: string; ownerId: string; snapshot: ScoringSnapshot } | null>(null);
  const saved = savedReport?.id === a.draft?.id && savedReport?.ownerId === auth.user?.id ? savedReport?.snapshot : null;
  const openingHistory = params.get('saved') === '1' && !saved;
  const expired = !!a.draft && a.draft.expiresAt <= Date.now();
  const atRisk = (!a.durable || expired) && !saved && !openingHistory;
  useEffect(() => {
    if (!atRisk) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [atRisk]);
  const returnId = params.get('save');
  const unavailable = params.has('save') && (!a.draft?.completedAt || a.draft.id !== returnId);
  const current = useRef({ ownerId: auth.user?.id, attemptId: a.draft?.id });
  current.current = { ownerId: auth.user?.id, attemptId: a.draft?.id };
  const inFlight = useRef(false);
  const autoTried = useRef<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  // A lazy question or report may mount after the phase transition.
  const focusHeading = useCallback((node: HTMLHeadingElement | HTMLAnchorElement | null) => node?.focus(), []);
  useEffect(() => {
    const saveId = params.get('save');
    // Acknowledge arrival only after the public destination has mounted with
    // a session. Other auth resolvers must retain this link until this point.
    if (auth.user && saveId && peekPostAuthRedirect() === guestSaveReturnPath(saveId)) clearPostAuthRedirect(guestSaveReturnPath(saveId));
  }, [auth.user, params]);

  const saveToAccount = useCallback(async () => {
    if (!a.draft || !a.canFinalize || !auth.user || !auth.isAuthenticated || inFlight.current || saved) return;
    inFlight.current = true;
    setSaving(true);
    setSaveError(null);
    const ownerId = auth.user.id;
    const attemptId = a.draft.id;
    try {
      const snapshot = await claimGuestReport(a.draft, ownerId, {
        getSession: () => supabase.auth.getSession(),
        invoke: (name, options) => supabase.functions.invoke(name, options),
        isCurrent: () => mounted.current && current.current.ownerId === ownerId && current.current.attemptId === attemptId,
      });
      setSaved({ id: attemptId, ownerId, snapshot });
      a.clearSaved(attemptId);
      setParams({ saved: '1' }, { replace: true, state: { savedAssessmentId: attemptId } });
      trackAssessmentFunnel('saved', a.assessmentVersion);
    } catch (error) {
      if (!mounted.current) return;
      setSaveError(error instanceof GuestClaimError ? error.reason : 'retry');
      trackAssessmentFunnel('save_failed', a.assessmentVersion);
    } finally { if (mounted.current) setSaving(false); inFlight.current = false; }
  }, [a, auth.user, auth.isAuthenticated, saved, setParams]);

  useEffect(() => {
    // Authentication alone never claims a cached report on a shared browser.
    // Require the explicit save intent AND its matching auth return URL.
    const saveKey = a.draft?.id ?? null;
    if (!openingHistory && a.durable && !auth.loading && auth.isAuthenticated && auth.user && !inFlight.current && autoTried.current !== saveKey && canAutoSaveGuest(a.draft, params.get('save'))) {
      autoTried.current = saveKey;
      void saveToAccount();
    }
  }, [openingHistory, a.durable, auth.loading, auth.user, auth.isAuthenticated, a.draft, params, saveToAccount]);

  const save = async (mode: 'signup' | 'login' = 'signup') => {
    trackAssessmentFunnel('save_requested', a.assessmentVersion);
    const needsSignIn = saveError === 'sign_in' || saveError === 'conflict';
    const needsVerification = saveError === 'mfa_required' || (auth.user && !auth.isAuthenticated);
    if (auth.user && !needsSignIn && !needsVerification) { void saveToAccount(); return; }
    if (!a.draft || !a.requestSave()) {
      toast.error(expired ? 'Your browser copy expired. Download your card before leaving.' :
        a.storageConflict ? 'Another tab has different answers. Download this card before switching tabs.' :
        'Couldn’t keep your results for sign-in. Allow site storage and try again.');
      return;
    }
    const returnTo = guestSaveReturnPath(a.draft.id);
    if (!stashPostAuthRedirect(returnTo)) { toast.error('Could not retain your return link. Allow site storage and try again.'); return; }
    if (auth.user && needsSignIn) {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) { toast.error('Could not end the current session. Try again before signing in.'); return; }
    }
    trackAssessmentFunnel('auth_started', a.assessmentVersion);
    navigate(`/auth?mode=${needsSignIn || needsVerification ? 'login' : mode}&redirect=${encodeURIComponent(returnTo)}`);
  };
  const inviteUrl = publicAppUrl(`${ASSESSMENT_PATH}?source=friend`);
  const start = () => {
    if (params.has('save') || params.has('saved')) setParams({}, { replace: true });
    if (a.draft) clearPostAuthRedirect(guestSaveReturnPath(a.draft.id));
    setSaved(null);
    setSaveError(null);
    void a.start();
  };
  const shareInvite = async () => {
    try {
      const result = await shareLink({ title: assessmentPublic.title, text: assessmentPublic.invitation, url: inviteUrl });
      if (result === 'copied') toast.success('Invitation copied. Paste it into your post.');
    } catch { toast.info('Select the link below to copy it.'); }
  };
  const copyInvite = async () => {
    try { await copyText(inviteUrl); trackAssessmentFunnel('invite_copied', a.assessmentVersion); toast.success('Assessment invitation copied.'); }
    catch { toast.info('Copy the assessment link shown below.'); }
  };

  // After a confirmed claim the account owns the report. On reload there are
  // no local answers to restore. History only looks up IDs in this account.
  if (savedReport && savedReport.ownerId !== auth.user?.id) {
    // A signed-out browser must never fall back to the in-memory guest copy.
    return <Navigate to="/" replace />;
  }
  if (openingHistory && auth.loading) {
    return <div role="status" className="grid min-h-screen place-items-center">Opening your saved analysis…</div>;
  }
  if (openingHistory && auth.isAuthenticated) {
    return <Navigate to={savedPath} replace state={location.state} />;
  }

  const storageNotice = atRisk && <div className="skill-storage-notice">
    <CircleAlert size={18} aria-hidden />
    <div role="alert">
      <strong>Changes are only in this tab</strong>
      <p>{expired ? 'The 7-day browser copy expired. You can still finish here and download a card.' : a.storageConflict
        ? 'Another tab saved different answers. Keep this tab open to finish or share these results.'
        : 'Allow site storage or free up space before leaving.'}</p>
    </div>
    {!expired && !a.storageConflict && <button type="button" onClick={() => {
      if (a.retryStorage()) toast.success('Answers saved in this browser.');
      else toast.error('Storage is still unavailable. Keep this tab open.');
    }}>Retry save</button>}
  </div>;

  return <div className="skill-studio skill-public">
    <PageSEO {...assessmentPublic} />
    <header className="skill-public-nav">
      <div className="skill-public-nav-inner">
        <Link to="/" className="skill-brand-link" reloadDocument={atRisk} aria-label="PULSE home"><Logo compact /><span className="skill-brand-caption">Know your game.<br />Find your next level.</span></Link>
        {openingHistory ? null : auth.user ? <Link className="text-sm text-muted-foreground underline underline-offset-4" to={savedPath} reloadDocument={atRisk} replace={!!saved} state={saved ? location.state : undefined}>My assessments</Link>
          : a.phase === 'result' ? <button type="button" disabled={auth.loading || saving} className="min-h-11 text-sm underline underline-offset-4" onClick={() => save('login')}>Sign in to save</button>
          : <span className="text-xs text-muted-foreground">Free assessment</span>}
      </div>
    </header>
    {openingHistory ? <main className="skill-public-main"><SavedAssessmentPrompt /></main> :
    <main className={`skill-public-main ${a.phase === 'in_progress' ? 'is-question' : 'space-y-5'}`}>
      {unavailable && <section role="status" className="skill-save-card space-y-3">
        <h1 className="text-xl font-semibold">Looking for your analysis?</h1>
        <p className="text-sm">This link can’t find the matching answers here. Check your saved history, or sign in on the browser where you took the assessment within 7 days.</p>
        {auth.isAuthenticated && <Button asChild><Link to={savedPath}>Check my saved assessments</Link></Button>}
        {a.draft && <p className="text-sm font-medium">The assessment below is a different draft. It won’t be saved automatically.</p>}
      </section>}
      {a.phase !== 'in_progress' && storageNotice}
      {a.phase === 'intro' ? <>
        <SkillIntro guest durable={!atRisk} draftVersion={a.assessmentVersion} answered={a.answeredCount} onStart={() => a.draft?.completedAt && !saved ? setReplaceId(a.draft.id) : start()} hasDraft={!!a.draft && !a.draft.completedAt} minItems={a.minItems} maxItems={a.maxItems} />
        <AlertDialog open={!!replaceId && replaceId === a.draft?.id} onOpenChange={open => { if (!open) setReplaceId(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Replace your guest analysis?</AlertDialogTitle>
              <AlertDialogDescription>Starting again erases this browser’s copy. Return to your results to save or share them first.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={a.showResult}>Keep my results</AlertDialogCancel>
              <AlertDialogAction onClick={start}>Replace and start again</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        {a.draft?.completedAt && <Button variant="ghost" className="w-full" onClick={a.showResult}>Back to my analysis</Button>}
      </> : a.phase === 'in_progress' ? <Suspense fallback={<p role="status">Loading your questions…</p>}>
        <h1 ref={focusHeading} tabIndex={-1} className="sr-only">Doubles skill assessment</h1>
        <AssessmentWizard a={a} onExit={a.showIntro} storageNotice={storageNotice} />
      </Suspense> : <Suspense fallback={<p role="status">Preparing your analysis…</p>}>
        {(saving || saveError || saved) && <div className="skill-save-status" role="status">
          {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving your analysis…</>
            : saved ? <><CheckCircle2 size={18} /> Saved to your account <Link to={savedPath} replace state={location.state}>Open report</Link></>
            : <>Save needs attention <a href="#save-analysis">Review &amp; retry</a></>}
        </div>}
        <SkillFingerprint key={a.draft?.id} onShare={() => setShareId(a.draft?.id ?? null)} readAnswers={async () => a.responses}
          reportAction={<a ref={focusHeading} className="skill-quiet-link text-sm underline underline-offset-4 py-3" href="#save-analysis">{saved ? 'Saved' : 'Save analysis'}</a>}
          snapshot={saved ?? a.runningSnapshot} completedAt={a.draft?.completedAt ? new Date(a.draft.completedAt).toISOString() : null} />
        {shareId && shareId === a.draft?.id && <Suspense fallback={<p role="status">Preparing your card…</p>}>
          <AssessmentShareDialog key={shareId} snapshot={saved ?? a.runningSnapshot} playerName=""
            completedAt={a.draft.completedAt ? new Date(a.draft.completedAt).toISOString() : null} onClose={() => setShareId(null)} />
        </Suspense>}
        <div className="skill-conversion-grid">
        <section id="save-analysis" className="skill-save-card scroll-mt-6 space-y-3" aria-labelledby="save-heading">
          {saved ? <>
            <h2 id="save-heading" className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5 shrink-0 text-primary" aria-hidden />Your analysis is saved</h2>
            <p role="status" className="text-sm text-muted-foreground">It’s now part of your assessment history. Revisit it on any device and use future assessments to check your progress.</p>
            <Button className="w-full" onClick={() => navigate(savedPath, { replace: true, state: location.state })}>View my saved analysis</Button>
            <Button variant="outline" className="w-full" onClick={() => navigate('/player/dashboard')}>Explore PULSE</Button>
            <p className="text-xs text-muted-foreground">A new skill profile saved from this page starts private. If you already had a profile, its visibility stays the same.</p>
          </> : <>
            <h2 id="save-heading" className="flex items-center gap-2 font-semibold"><BookmarkPlus className="h-5 w-5 shrink-0 text-primary" aria-hidden />Keep your results</h2>
            <p className="text-sm text-muted-foreground">Save your full breakdown to PULSE and compare assessments as you play more games.</p>
            {auth.user && <p className="text-xs text-muted-foreground">Saving to {auth.user.email ?? 'your signed-in PULSE account'}.</p>}
            {saveError && <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm">{saveError === 'mfa_required' ? 'Complete your account verification to save. Your analysis is still here.' : saveError === 'sign_in' ? 'Your session needs to be renewed. Sign in again to save; your answers are still here.' : saveError === 'conflict' ? 'This assessment is already linked to another account. Sign in to that account to view its saved history.' : saveError === 'account_changed' ? 'Your account or assessment changed during the save. Check the account shown here before trying again.' : saveError === 'timeout' ? 'The save is taking too long to confirm. Your answers are still here. Retry safely; the same assessment will not be duplicated.' : 'Your analysis hasn’t been saved to your account yet. It’s still here. Check your connection and retry; you won’t create a duplicate.'}</p>}
            <Button disabled={saving || auth.loading} className="skill-primary-button min-h-12 w-full whitespace-normal" onClick={() => save()}>
              {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving your analysis…</> : saveError === 'mfa_required' || (auth.user && !auth.isAuthenticated) ? 'Verify my account & save analysis' : saveError === 'sign_in' ? 'Sign in again to save my analysis' : saveError === 'conflict' ? 'Sign in to the linked account' : saveError ? 'Retry saving my analysis' : auth.user ? 'Save my analysis to my account' : 'Create free account & save'}
            </Button>
            {!auth.user && <button type="button" disabled={saving || auth.loading} className="min-h-11 w-full text-sm underline underline-offset-4" onClick={() => save('login')}>Already a member? Sign in to save</button>}
            {!atRisk && <p className="text-xs leading-relaxed text-muted-foreground">Guest answers stay here for up to 7 days. Finish signing in on this browser before clearing site data.</p>}
          </>}
        </section>
        <section className="skill-surface space-y-3">
          <h2 className="flex items-center gap-2 text-xl font-semibold leading-tight tracking-tight"><Share2 className="h-5 w-5 shrink-0 text-primary" aria-hidden />Invite a partner</h2>
          <p className="text-sm text-muted-foreground">Send a link to the assessment. It contains none of your answers or results.</p>
          <div className="flex flex-wrap gap-2">
            <Button className="flex-1 gap-2" onClick={shareInvite}><Share2 size={16} /> Share invite</Button>
            <Button variant="outline" className="flex-1" onClick={copyInvite}>Copy link</Button>
          </div>
          <textarea aria-label="Assessment invitation link" rows={2} readOnly value={inviteUrl} className="block min-h-11 w-full resize-none rounded-lg border bg-muted p-2 text-sm" onFocus={e => e.target.select()} />
        </section>
        </div>
        <Button variant="ghost" className="w-full gap-2" disabled={saving} onClick={() => {
          if (params.has('saved')) setParams({}, { replace: true });
          a.showIntro();
        }}><ArrowLeft className="h-4 w-4" /> Assessment introduction</Button>
      </Suspense>}
      {a.draft && !saved && !atRisk && <p className="mt-5 text-center text-xs text-muted-foreground">Saved in this browser until {new Date(a.draft.expiresAt).toLocaleDateString()}.</p>}
    </main>}
  </div>;
}
