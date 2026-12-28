import { useEffect, useMemo, useState } from 'react';
import { assessmentBank } from '@/lib/skill/banks';
import { adaptiveConfig, selectNextV2 } from '@/lib/skill/adaptiveV2';
import { scoreAssessment } from '@/lib/skill/scoring';
import { ASSESSMENT_VERSION, validResponse, type ResponseKey } from '@/lib/skill/model';
import {
  browserGuestStorage, clearGuestAssessment, createGuestAssessment, readGuestAssessment,
  sameGuestAnswers, writeGuestAssessment, subscribeGuestAssessment, type GuestAssessment,
} from '@/lib/skill/guestAssessment';
import { trackAssessmentFunnel } from '@/lib/skill/assessmentFunnel';

type PendingDraft = { draft: GuestAssessment; base: GuestAssessment | null };

function changedElsewhere(pending: PendingDraft | null, latest: GuestAssessment | null) {
  return !!pending && !!latest && (!pending.base || !sameGuestAnswers(pending.base, latest));
}

export function useGuestSkillAssessment() {
  const [stored, setStored] = useState(() => readGuestAssessment(browserGuestStorage()));
  // A failed write can leave an older, still readable copy in localStorage.
  // Keep working from this tab until the full set of answers is retained.
  const [pending, setPending] = useState<PendingDraft | null>(null);
  const draft = pending?.draft ?? stored;
  const durable = !pending;
  const [intro, setIntro] = useState(!draft);
  useEffect(() => subscribeGuestAssessment(next => {
    // A callback in another tab can clear storage while this tab is saving.
    setStored(current => !next && current?.completedAt ? current : next);
    if (next && durable) setIntro(false);
  }), [durable]);
  const bank = assessmentBank(draft?.version ?? ASSESSMENT_VERSION);
  const responses = useMemo(() => draft?.responses ?? {}, [draft]);
  const nextItemKey = useMemo(() => selectNextV2(bank, responses), [bank, responses]);
  const complete = nextItemKey === null;
  const runningSnapshot = useMemo(() => scoreAssessment(bank, responses), [bank, responses]);
  const canFinalize = complete && !!runningSnapshot.meta.evidence?.sufficient;

  const persist = (next: GuestAssessment, latest: GuestAssessment | null, request = false) => {
    const candidate = request ? { ...next, saveRequested: true } : next;
    if (next.expiresAt > Date.now() && !changedElsewhere(pending, latest) &&
        writeGuestAssessment(browserGuestStorage(), candidate)) {
      setStored(candidate);
      setPending(null);
      return true;
    }
    // Never carry a failed signup request into a later automatic retry.
    setPending({ draft: next, base: pending ? pending.base : latest ?? stored });
    if (latest) setStored(latest);
    return false;
  };
  const retryStorage = () => !!pending && persist(pending.draft, readGuestAssessment(browserGuestStorage()));
  const start = async () => {
    const latest = readGuestAssessment(browserGuestStorage());
    if (!pending && latest && (!draft || !sameGuestAnswers(draft, latest))) {
      setStored(latest);
    } else if (!draft || draft.completedAt || draft.expiresAt <= Date.now()) {
      persist(createGuestAssessment(), latest);
      trackAssessmentFunnel('started');
    }
    setIntro(false);
  };
  const answer = async (key: string, value: ResponseKey) => {
    if (!draft || draft.completedAt || !bank.some(i => i.itemKey === key) || !validResponse(draft.version, value)) return false;
    const latest = readGuestAssessment(browserGuestStorage());
    // Merge independent edits unless we have unsaved changes in this tab.
    if (!pending && latest && (latest.id !== draft.id || latest.completedAt)) { setStored(latest); return false; }
    const current = pending ? draft : latest ?? draft;
    persist({ ...current, responses: { ...current.responses, [key]: value } }, latest);
    return true;
  };
  const finalize = async () => {
    if (!draft || draft.completedAt || !canFinalize) return;
    const latest = readGuestAssessment(browserGuestStorage());
    if (!pending && latest && !sameGuestAnswers(draft, latest)) { setStored(latest); return; }
    persist({ ...draft, completedAt: Date.now() }, latest);
    trackAssessmentFunnel('completed', draft.version);
  };
  const requestSave = () => {
    if (!draft?.completedAt || !canFinalize || draft.expiresAt <= Date.now()) return false;
    const latest = readGuestAssessment(browserGuestStorage());
    if (!pending && latest && !sameGuestAnswers(draft, latest)) { setStored(latest); return false; }
    return persist(draft, latest, true);
  };
  const clearSaved = (id: string) => {
    const storage = browserGuestStorage();
    const latest = readGuestAssessment(storage);
    // A second tab may have edited the very same attempt during a slow claim.
    const expected = pending ? pending.base : draft;
    if (latest && expected && sameGuestAnswers(expected, latest)) clearGuestAssessment(storage, id);
  };
  return { draft, durable, storageConflict: changedElsewhere(pending, stored), retryStorage,
    bank, assessmentVersion: draft?.version ?? ASSESSMENT_VERSION, responses, nextItemKey,
    answeredCount: Object.keys(responses).length, complete, canFinalize, runningSnapshot,
    phase: intro || !draft ? 'intro' : draft.completedAt && canFinalize ? 'result' : 'in_progress',
    ...adaptiveConfig(draft && !draft.completedAt ? draft.version : ASSESSMENT_VERSION), saving: false,
    start, answer, finalize, requestSave, clearSaved, showIntro: () => setIntro(true), showResult: () => setIntro(false) };
}
