import { useCallback, useEffect, useMemo, useState } from 'react';
import { assessmentBank } from '@/lib/skill/banks';
import { adaptiveConfig, selectNextV2 } from '@/lib/skill/adaptiveV2';
import { scoreAssessment } from '@/lib/skill/scoring';
import { ASSESSMENT_VERSION, validResponse, type ResponseKey } from '@/lib/skill/model';
import { browserGuestStorage, clearGuestAssessment, createGuestAssessment, readGuestAssessment, sameGuestAnswers, writeGuestAssessment, subscribeGuestAssessment, type GuestAssessment } from '@/lib/skill/guestAssessment';
import { trackAssessmentFunnel } from '@/lib/skill/assessmentFunnel';

export function useGuestSkillAssessment() {
  const [draft, setDraft] = useState(() => readGuestAssessment(browserGuestStorage()));
  const [intro, setIntro] = useState(!draft);
  const [durable, setDurable] = useState(true);
  useEffect(() => subscribeGuestAssessment(next => {
    // An email callback in a second tab can clear storage while this tab is
    // still saving. The shared claim ID keeps both requests idempotent.
    setDraft(current => !next && current?.completedAt ? current : next);
    if (next) setIntro(false);
  }), []);
  const bank = assessmentBank(draft?.version ?? ASSESSMENT_VERSION);
  const responses = useMemo(() => draft?.responses ?? {}, [draft]);
  const nextItemKey = useMemo(() => selectNextV2(bank, responses), [bank, responses]);
  const complete = nextItemKey === null;
  const runningSnapshot = useMemo(() => scoreAssessment(bank, responses), [bank, responses]);
  const canFinalize = complete && !!runningSnapshot.meta.evidence?.sufficient;
  const persist = useCallback((next: GuestAssessment) => {
    const saved = writeGuestAssessment(browserGuestStorage(), next);
    setDraft(next);
    setDurable(saved);
    return saved;
  }, []);
  const start = async () => {
    const latest = readGuestAssessment(browserGuestStorage());
    if (latest && (!draft || !sameGuestAnswers(draft, latest))) {
      setDraft(latest);
      setIntro(false);
      return;
    }
    if (!draft || draft.completedAt || draft.expiresAt <= Date.now()) {
      persist(createGuestAssessment());
      trackAssessmentFunnel('started');
    }
    setIntro(false);
  };
  const answer = async (key: string, value: ResponseKey) => {
    if (!draft || draft.completedAt || !bank.some(i => i.itemKey === key) || !validResponse(draft.version, value)) return false;
    const stored = readGuestAssessment(browserGuestStorage());
    // Merge independent answers from another tab; never overwrite its new or
    // completed assessment while a storage event is still waiting to arrive.
    if (stored && (stored.id !== draft.id || stored.completedAt)) { setDraft(stored); return false; }
    const current = stored ?? draft;
    persist({ ...current, responses: { ...current.responses, [key]: value } });
    return true;
  };
  const finalize = async () => {
    if (!draft || draft.completedAt || !canFinalize) return;
    const latest = readGuestAssessment(browserGuestStorage());
    if (latest && !sameGuestAnswers(draft, latest)) { setDraft(latest); return; }
    persist({ ...draft, completedAt: Date.now() });
    trackAssessmentFunnel('completed', draft.version);
  };
  const requestSave = () => {
    if (!draft?.completedAt || !canFinalize || draft.expiresAt <= Date.now()) return false;
    const latest = readGuestAssessment(browserGuestStorage());
    if (latest && !sameGuestAnswers(draft, latest)) { setDraft(latest); return false; }
    return persist({ ...draft, saveRequested: true });
  };
  const clearSaved = (id: string) => clearGuestAssessment(browserGuestStorage(), id);
  return { draft, durable, bank, assessmentVersion: draft?.version ?? ASSESSMENT_VERSION, responses, nextItemKey,
    answeredCount: Object.keys(responses).length, complete, canFinalize, runningSnapshot,
    phase: intro || !draft ? 'intro' : draft.completedAt && canFinalize ? 'result' : 'in_progress',
    ...adaptiveConfig(draft && !draft.completedAt ? draft.version : ASSESSMENT_VERSION), saving: false,
    start, answer, finalize, requestSave, clearSaved, showIntro: () => setIntro(true), showResult: () => setIntro(false) };
}
