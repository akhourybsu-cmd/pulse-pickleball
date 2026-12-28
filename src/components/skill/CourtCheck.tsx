import { useState } from 'react';
import { OpportunityCounter } from './OpportunityCounter';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RESPONSE_MASTERY, SUBSKILL_LABELS, validResponse, type AssessmentItem, type Subskill } from '@/lib/skill/model';
import type { Responses } from '@/lib/skill/scoring';
import { QUESTION_BANK_V4 } from '@/lib/skill/questionBankV4';

export function CourtCheck({ readAnswers, focus }: {
  readAnswers: () => Promise<Responses>; focus?: Subskill;
}) {
  const [answers, setAnswers] = useState<Responses>();
  const [status, setStatus] = useState<'idle' | 'loading' | 'failed'>('idle');
  const load = async () => {
    if (answers || status === 'loading') return;
    setStatus('loading');
    try {
      const rows = await readAnswers();
      const supported = QUESTION_BANK_V4.filter(i => i.active && validResponse(4, rows[i.itemKey]));
      if (!supported.length) throw new Error('No comparable answers');
      setAnswers(Object.fromEntries(supported.map(i => [i.itemKey, rows[i.itemKey]])));
      setStatus('idle');
    } catch {
      setStatus('failed');
    }
  };
  return <details className="skill-wide skill-report-method skill-court-check" onToggle={e => {
    if (e.currentTarget.open && status === 'idle') void load();
  }}>
    <summary><div><strong>Check your estimate on court</strong><span>Count 10 real chances and compare with your answers</span></div><ChevronDown size={18} aria-hidden /></summary>
    {status === 'loading' && <p role="status">Loading your answers…</p>}
    {status === 'failed' && <div role="alert">Couldn’t load your answers. <Button variant="outline" onClick={load}>Try again</Button></div>}
    {answers && <CourtTally answers={answers} focus={focus} />}
  </details>;
}

function CourtTally({ answers, focus }: { answers: Responses; focus?: Subskill }) {
  const questions = QUESTION_BANK_V4.filter(i => answers[i.itemKey]);
  const [selected, setSelected] = useState(() =>
    questions.find(i => i.subskill === focus && answers[i.itemKey] !== 'not_sure') ?? questions[0]);
  const [sets, setSets] = useState<Record<string, boolean[]>>({});
  const key = selected.itemKey;
  const tries = sets[key] ?? [];
  const estimate = RESPONSE_MASTERY[answers[key]];
  const change = (update: (previous: boolean[]) => boolean[]) =>
    setSets(all => ({ ...all, [key]: update(all[key] ?? []) }));
  const label = (i: AssessmentItem) => SUBSKILL_LABELS[i.subskill] + ' · ' + i.focus;
  return <div className="skill-tally">
    <div>
      <label>Choose a situation
        <select value={key} onChange={e => setSelected(questions.find(i => i.itemKey === e.target.value)!)}>
          {questions.map(i => <option key={i.itemKey} value={i.itemKey}>{label(i)}</option>)}
        </select>
      </label>
      <p className="skill-help">{selected.situation}</p>
      <p className="font-semibold">{selected.text}</p>
      <p className="skill-help">Ask a partner to count the next 10 similar {selected.observation?.unit === 'rally' ? 'rallies. Mark a hit only if all three shots succeed.' : 'chances in games. Count the action even if you lose the point.'}</p>
    </div>
    <div>
      <OpportunityCounter tries={tries} change={change} estimatedFrequency={estimate} />
      <p className="skill-help">Private practice only. Counts clear when you reload or leave this report. Your score stays the same.</p>
    </div>
  </div>;
}
