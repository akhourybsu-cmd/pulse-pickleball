import { useBackAction } from '@/hooks/useBackAction';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronRight, CircleCheck, ListChecks, ListRestart, Pencil, SearchCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AssessmentQuestion } from './AssessmentQuestion';
import { ASSESSMENT_VERSION, ESSENTIAL_SUBSKILLS, SUBSKILL_LABELS, RESPONSE_MASTERY, RESPONSE_LABELS, clamp } from '@/lib/skill/model';
import type { useSkillAssessment } from '@/hooks/useSkillAssessment';
import { PulseTrace } from './PulseTrace';
import './assessment-brand.css';
import './skill-assessment.css';

export type AssessmentWizardState = Pick<ReturnType<typeof useSkillAssessment>,
  'bank' | 'responses' | 'nextItemKey' | 'answeredCount' | 'complete' | 'canFinalize' |
  'maxItems' | 'assessmentVersion' | 'saving' | 'answer' | 'finalize' | 'runningSnapshot'>;

export function AssessmentWizard({ a, onExit, storageNotice }: {
  a: AssessmentWizardState; onExit: () => void; storageNotice?: ReactNode;
}) {
  const [reviewing, setReviewing] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  const [showDesktopCourt, setShowDesktopCourt] = useState(true);
  // The player shell can be much narrower than the browser window.
  useEffect(() => {
    const node = top.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setWide(entry.contentRect.width >= 800));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const desktopCourt = wide ? { expanded: showDesktopCourt, setExpanded: setShowDesktopCourt } : undefined;
  const focusAfterEdit = useRef<string | null>(null);
  const cancel = () => {
    if (a.saving) return;
    setEditingKey(null);
    setReviewing(!!editingKey);
  };
  useBackAction(a.saving || editingKey || reviewing ? cancel : undefined);
  const itemKey = editingKey ?? a.nextItemKey;
  const pending = a.complete ? undefined : a.bank.find(i => i.itemKey === a.nextItemKey);
  const item = editingKey ? a.bank.find(i => i.itemKey === editingKey) : pending;
  const answered = a.answeredCount;
  const pct = a.complete ? 100 : Math.round(clamp(answered / a.maxItems * 100, 0, 99));
  const savedAnswers = storageNotice ? `${answered} answered in this tab` : `${answered} saved ${answered === 1 ? 'answer' : 'answers'}`;
  const reviewList = a.bank.filter(i => a.responses[i.itemKey] !== undefined);
  const snapshot = a.runningSnapshot;
  const missing = snapshot?.subskills.filter(s => ESSENTIAL_SUBSKILLS.includes(s.subskill) && s.insufficientEvidence) ?? [];
  const compare = new Set(snapshot?.contradictions.flatMap(c => [c.lowItemKey, c.highItemKey]));
  const flagged = reviewList.filter(i => a.responses[i.itemKey] === 'not_sure' || compare.has(i.itemKey));
  const filtered = flaggedOnly && flagged.length > 0;
  const finishing = !editingKey && !reviewing && a.complete;
  const split = !reviewing && !finishing && item?.version === 4 && desktopCourt?.expanded;
  const foundation = a.assessmentVersion >= 2 && item?.phase === 'foundation';
  const phase = reviewing ? 'Review' : editingKey ? 'Edit answer' : finishing ? 'Summary' : foundation ? 'Basics' : 'Follow-ups';
  useEffect(() => {
    const node = top.current;
    if (!node) return;
    const previous = reviewing && focusAfterEdit.current
      ? node.querySelector<HTMLButtonElement>(`[data-answer="${focusAfterEdit.current}"]`) : null;
    if (previous) {
      previous.focus({ preventScroll: true });
      previous.scrollIntoView({ block: 'center' });
    } else {
      if (node.getBoundingClientRect().top < 0) node.scrollIntoView({block: 'start'});
      if (reviewing || finishing || !editingKey) node.querySelector('h2')?.focus({ preventScroll: true });
    }
    if (reviewing) focusAfterEdit.current = null;
  }, [itemKey, editingKey, reviewing, finishing]);

  return <div className="skill-studio skill-wizard" ref={top} data-split={!!split}>
    <div className="skill-wizard-progress">
      <div><strong>{phase}</strong><span>{answered} {storageNotice ? 'answered' : 'saved'}{!reviewing && !editingKey && !finishing && <> · up to {a.maxItems}</>}</span></div>
      {answered > 0 && <button type="button" disabled={a.saving} className="skill-review-trigger"
        onClick={() => { if (editingKey || reviewing) cancel(); else { setFlaggedOnly(false); setReviewing(true); } }}>
        {!editingKey && !reviewing && <ListChecks size={16} />}{editingKey ? 'Cancel edit' : reviewing ? 'Done' : 'Review'}
      </button>}
      <button type="button" disabled={a.saving} onClick={onExit}>Exit</button>
    </div>
    <div className="skill-progress-track h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-valuetext={savedAnswers} aria-label={`Assessment progress, maximum ${a.maxItems}`}>
      <div className="h-full motion-safe:transition-[width]" style={{ width: `${pct}%` }} />
    </div>
    {storageNotice}
    {a.assessmentVersion < ASSESSMENT_VERSION && <p className="my-3 rounded-xl bg-muted p-3 text-xs text-muted-foreground">You’re finishing an earlier assessment with its original questions and scoring. Your next assessment will use the updated format.</p>}
    {reviewing ? <div className="skill-review">
      <h2 tabIndex={-1}>Review your answers</h2>
      <p>Select an answer to edit it. Changes may add a follow-up.</p>
      {flagged.length > 0 && <button className="skill-review-filter" aria-pressed={filtered} onClick={() => setFlaggedOnly(!filtered)}>
        <SearchCheck size={16} />{filtered ? 'Show all answers' : `Check flagged answers (${flagged.length})`}
      </button>}
      {(filtered ? flagged : reviewList).map(i => {
        const response = a.responses[i.itemKey];
        const value = RESPONSE_MASTERY[response];
        return <button type="button" key={i.itemKey} data-answer={i.itemKey} disabled={a.saving} onClick={() => {
          focusAfterEdit.current = i.itemKey;
          setEditingKey(i.itemKey); setReviewing(false);
        }}>
          <span><strong>{i.focus ?? SUBSKILL_LABELS[i.subskill]}</strong>
            {i.version >= 4 ? i.text : i.situation ?? i.text}
            {compare.has(i.itemKey) && <small>You gave this target a higher count under pressure. Check both answers.</small>}
          </span>
          <b data-unsure={value === null}>{i.version === 1 ? RESPONSE_LABELS[response] : value === null ? 'Unsure' : `${Math.round(value * 10)}/10`}</b><Pencil size={14} aria-hidden />
        </button>;
      })}
      <Button onClick={cancel} className="skill-primary-button mt-4 min-h-12 w-full">Back to assessment</Button>
    </div> : editingKey && item ? <AssessmentQuestion key={item.itemKey} item={item} initialValue={a.responses[item.itemKey]}
      saving={a.saving} desktopCourt={desktopCourt} editing onConfirm={async value => {
        if (await a.answer(item.itemKey, value)) { setEditingKey(null); setReviewing(true); }
      }} /> : finishing && <section className="skill-finish">
        <div className="skill-finish-mark" aria-hidden>
          <PulseTrace />
          {a.canFinalize ? <CircleCheck /> : <ListRestart />}
        </div>
        <h2 tabIndex={-1}>{a.canFinalize ? 'Ready for your results' : 'We need more game experience'}</h2>
        <p>{snapshot?.meta.scoredCount ?? 0} scored · {snapshot?.meta.notSureCount ?? 0} unsure</p>
        {!a.canFinalize && <p>{missing.length
          ? 'We need two scored answers in each of these skills to estimate your level. ' + missing.map(s => SUBSKILL_LABELS[s.subskill]).join(', ') + '.'
          : 'We need at least 20 scored answers and a mix of situations across your skills.'} Review what you know or come back after more games.</p>}
        {compare.size > 0 && <p>You reported more success under pressure for the same target. If that sounds right, keep your answers.</p>}
        {a.canFinalize && <Button disabled={a.saving} onClick={a.finalize} className="skill-primary-button h-12 w-full rounded-xl">See my results <ChevronRight className="ml-2 h-4 w-4" /></Button>}
        <Button variant="outline" disabled={a.saving} className="min-h-11 w-full rounded-xl" onClick={() => { setFlaggedOnly(!!flagged.length); setReviewing(true); }}>
          <ListChecks size={16} /> {flagged.length ? `Review flagged answers (${flagged.length})` : 'Review all answers'}
        </Button>
      </section>}
    {/* Keep the unsaved choice or live tally intact while reviewing other answers. */}
    {pending && <div hidden={reviewing || !!editingKey}>
      <AssessmentQuestion key={pending.itemKey} item={pending} initialValue={a.responses[pending.itemKey]}
        saving={a.saving} desktopCourt={desktopCourt} onConfirm={value => a.answer(pending.itemKey, value)} />
    </div>}
  </div>;
}
