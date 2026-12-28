import { ASSESSMENT_PATH, browserGuestStorage, readGuestAssessment, subscribeGuestAssessment } from '@/lib/skill/guestAssessment';
import { readResponses } from '@/lib/skill/readResponses';
import { withAuthDeadline } from '@/lib/authDeadline';
import { localBackAction } from '@/lib/navigation/backActions';
import { useBackAction } from "@/hooks/useBackAction";
import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Loader2, History, Gauge, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AssessmentWizard } from "@/components/skill/AssessmentWizard";
import { SkillIntro } from "@/components/skill/SkillIntro";
import { SkillFingerprint } from "@/components/skill/SkillFingerprint";
import { useSkillAssessment, type CompletedAttempt } from "@/hooks/useSkillAssessment";
import { useAuthState } from '@/hooks/useAuthState';
import { cn } from "@/lib/utils";

const loadAnswers = (attempt: CompletedAttempt) => () =>
  withAuthDeadline(signal => readResponses(attempt.id, attempt.assessment_version, signal));

const AssessmentShareDialog = lazy(() => import('@/components/skill/AssessmentShareDialog'));

/**
 * Dedicated player route: /player/self-assessment. Renders inside
 * PlayerShell (header + bottom nav preserved). Drives the whole flow:
 * intro → adaptive wizard (save-and-resume) → finalize → Skill Fingerprint,
 * plus assessment history. Mobile-first.
 *
 * Intent is explicit via `?mode=view` (show the latest Skill Fingerprint) or
 * `?mode=retake` (start a fresh assessment), so "View Skill Fingerprint"
 * never drops the player into the questionnaire.
 */
export default function SelfAssessment() {
  const navigate = useNavigate();
  const back = useReturnNavigation("/player/profile", "Profile");
  const a = useSkillAssessment();
  const { profile } = useAuthState();
  const playerName = profile?.display_name || profile?.full_name || '';
  const [shareAttempt, setShareAttempt] = useState<CompletedAttempt | null>(null);
  const shareIntentApplied = useRef(false);
  const reduced = useReducedMotion();
  const [showHistory, setShowHistory] = useState(false);
  const [selectedHistory, setSelectedHistory] = useState<CompletedAttempt | null>(null);
  const [params] = useSearchParams();
  const savedAssessmentId = useLocation().state?.savedAssessmentId;
  // A player may have joined from a different page. Offer a review, never
  // automatically associate a browser draft with a newly signed-in account.
  const [guest, setGuest] = useState(() => readGuestAssessment(browserGuestStorage()));
  useEffect(() => subscribeGuestAssessment(setGuest), []);
  const initialMode = params.get("mode") === "retake" ? "retake" : params.get("mode") === "view" ? "view" : null;
  const [mode, setMode] = useState<"view" | "retake" | null>(initialMode);
  const historyVisible = showHistory && (a.phase !== "in_progress" || mode === 'view');
  const closeHistory = () => selectedHistory ? setSelectedHistory(null) : setShowHistory(false);
  useBackAction(historyVisible ? closeHistory : undefined);
  const intentApplied = useRef(false);
  const { phase: assessmentPhase, showIntro } = a;
  useEffect(() => {
    if (intentApplied.current || assessmentPhase === 'loading' || assessmentPhase === 'error') return;
    intentApplied.current = true;
    if (initialMode === 'retake' && assessmentPhase === 'result') showIntro();
    if (initialMode === 'view' && savedAssessmentId && savedAssessmentId !== a.latest?.id) {
      const saved = a.history.find(attempt => attempt.id === savedAssessmentId);
      if (saved?.scoring_snapshot) { setSelectedHistory(saved); setShowHistory(true); }
    }
  }, [assessmentPhase, showIntro, initialMode, savedAssessmentId, a.history, a.latest?.id]);

  useEffect(() => {
    if (shareIntentApplied.current || params.get('share') !== '1' || !a.latest?.scoring_snapshot || (a.phase !== 'result' && mode !== 'view')) return;
    shareIntentApplied.current = true;
    setShareAttempt(a.latest);
  }, [a.latest, a.phase, mode, params]);

  if (a.phase === "loading") {
    return <Centered><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></Centered>;
  }
  if (a.phase === "signed_out") {
    return (
      <Centered>
        <p className="text-sm text-muted-foreground">Sign in to take the skill assessment.</p>
        <Button className="mt-4" onClick={() => navigate("/auth")}>Sign in</Button>
      </Centered>
    );
  }
  if (a.phase === 'error') {
    return <Centered><p>We couldn’t load your assessment.</p><Button className="mt-4" onClick={a.reload}>Retry</Button></Centered>;
  }

  const hasResult = !!a.latest?.scoring_snapshot;
  // Show the Skill Fingerprint whenever there's a freshly-finalized result
  // (`phase === "result"`, which finalize sets) OR the player explicitly chose
  // to view it. The `phase === "result"` case is what makes a RETAKE land on
  // its new result: previously a stuck `mode === "retake"` vetoed the result
  // even after finalize, dumping the player back on the intro screen. `mode`
  // only gates the in-progress wizard below, not a completed result.
  const showFingerprint =
    hasResult && (a.phase === "result" || mode === "view");

  return (
    <div className="skill-studio skill-account pb-24 pt-1">
      {shareAttempt?.scoring_snapshot && <Suspense fallback={<p role="status" className="skill-help">Opening your share card…</p>}><AssessmentShareDialog key={shareAttempt.id} snapshot={shareAttempt.scoring_snapshot} completedAt={shareAttempt.completed_at} playerName={playerName} onClose={() => setShareAttempt(null)} /></Suspense>}
      {/* In-page top row (global header/bottom nav are untouched). */}
      <div className="skill-account-nav mb-4 flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" className="-ml-2 group min-h-11" onClick={() => (localBackAction() ?? back.goBack)()}>
          <ArrowLeft className="w-4 h-4 mr-1.5 motion-safe:transition-transform motion-safe:group-hover:-translate-x-0.5" />
          Back
        </Button>
        {a.history.length > 0 && (a.phase !== "in_progress" || mode === 'view') && (
          <Button variant="ghost" size="sm" className="min-h-11" onClick={() => { setSelectedHistory(null); setShowHistory((v) => !v); }}>
            <History className="w-4 h-4 mr-1.5" /> {showHistory ? "Hide history" : "History"}
          </Button>
        )}
      </div>

      {guest?.completedAt && !historyVisible && a.phase !== 'in_progress' && a.phase !== 'finalizing' &&
        !a.history.some(attempt => attempt.id === guest.id) && (
        <div className="skill-save-status mb-4">
          A guest analysis is available in this browser.
          <Link to={ASSESSMENT_PATH}>Review guest results</Link>
        </div>
      )}
      {historyVisible ? (
        selectedHistory?.scoring_snapshot ? <div className="space-y-4">
          <Button variant="outline" onClick={() => setSelectedHistory(null)}><ArrowLeft className="mr-2 h-4 w-4" /> Back to history</Button>
          <SkillFingerprint key={selectedHistory.id} readAnswers={loadAnswers(selectedHistory)} snapshot={selectedHistory.scoring_snapshot} completedAt={selectedHistory.completed_at} onShare={() => setShareAttempt(selectedHistory)} />
        </div> : <AssessmentHistory history={a.history} onSelect={setSelectedHistory} />
      ) : a.phase === "finalizing" ? (
        <Centered>
          <div className="relative flex h-20 w-20 items-center justify-center">
            <motion.span
              aria-hidden
              className="absolute inset-0 rounded-full"
              style={{ background: "radial-gradient(circle, hsl(var(--primary) / 0.2), transparent 70%)" }}
              animate={reduced ? undefined : { scale: [1, 1.18, 1], opacity: [0.55, 1, 0.55] }}
              transition={reduced ? undefined : { duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
            />
            <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/12 text-primary ring-1 ring-primary/25">
              <Gauge className="h-7 w-7" />
            </span>
          </div>
          <p className="mt-4 text-sm font-semibold">Building your Skill Fingerprint…</p>
          <p className="mt-1 text-xs text-muted-foreground">Scoring your answers securely on the server</p>
        </Centered>
      ) : showFingerprint ? (
        <div className="space-y-3">
          {/* An unfinished draft is still waiting — offer it without hijacking the view. */}
          {a.attemptId && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/35 bg-primary/10 p-3">
              <p className="text-xs text-muted-foreground">You have an assessment in progress.</p>
              <Button size="sm" className="min-h-11 gap-1.5 shrink-0" onClick={() => { setMode("retake"); void a.start(); }}>
                <PlayCircle className="h-3.5 w-3.5" /> Resume
              </Button>
            </div>
          )}
          <SkillFingerprint
            key={a.latest!.id} readAnswers={loadAnswers(a.latest!)}
            snapshot={a.latest!.scoring_snapshot!}
            completedAt={a.latest!.completed_at}
            onRetake={() => { setMode("retake"); a.showIntro(); }}
            canRetake
            onShare={() => setShareAttempt(a.latest)}
          />
        </div>
      ) : a.phase === "in_progress" && mode !== 'view' ? (
        <AssessmentWizard a={a} onExit={back.goBack} />
      ) : (
        <div className="space-y-3">
          <SkillIntro
            onStart={() => { setMode('retake'); void a.start(); }}
            starting={a.starting}
            hasDraft={!!a.attemptId}
            draftVersion={a.assessmentVersion}
            answered={a.answeredCount}
            minItems={a.minItems}
            maxItems={a.maxItems}
          />
          {hasResult && (
            <Button variant="ghost" className="w-full text-muted-foreground" onClick={() => { setMode("view"); a.showResult(); }}>
              View my current Skill Fingerprint
            </Button>
          )}
        </div>
      )}
    </div>
  );
}


/* ---------------- adaptive wizard step ---------------- */

/* ---------------- history ---------------- */

function AssessmentHistory({ history, onSelect }: { history: CompletedAttempt[]; onSelect: (attempt: CompletedAttempt) => void }) {
  if (history.length === 0) {
    return <p className="text-sm text-muted-foreground text-center py-8">No completed assessments yet.</p>;
  }
  return (
    <div className="skill-history"><div className="skill-overline">Your game over time</div>
      <h2>Assessment history</h2><p className="skill-help mb-5">Revisit your analysis or share a card from any completed assessment.</p>
      {history.map((h) => (
        <button type="button" key={h.id} disabled={!h.scoring_snapshot} onClick={() => onSelect(h)} className={cn("skill-history-row")}>
          <div className="min-w-0">
            <div className="text-sm font-semibold">
              {h.estimated_level_display?.toFixed(1) ?? "—"} · {h.display_band ?? "—"}
            </div>
            <div className="text-xs text-muted-foreground">
              {h.completed_at ? new Date(h.completed_at).toLocaleDateString() : "—"}
              {h.confidence_label ? ` · ${h.confidence_label}` : ""}
              {` · v${h.assessment_version}`}
            </div>
            {h.scoring_snapshot && <span className="text-xs text-primary underline underline-offset-4">View full analysis</span>}
          </div>
          {h.primary_style && (
            <span className="text-xs font-medium text-primary shrink-0">{h.primary_style}</span>
          )}
        </button>
      ))}
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="container mx-auto max-w-lg px-4 py-16 flex flex-col items-center justify-center text-center">
      {children}
    </div>
  );
}
