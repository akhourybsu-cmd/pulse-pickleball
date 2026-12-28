import { CourtExample } from './CourtExample';
import { useId, useRef, useState, useEffect } from 'react';
import { ArrowRight, Check, ChevronDown, CircleHelp, Loader2, PlayCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { COUNT_KEYS, RESPONSE_MASTERY, SUBSKILL_LABELS, type AssessmentItem, type ResponseKey } from '@/lib/skill/model';
import { MEASURE_LABELS } from '@/lib/skill/questionBankV2';
import { OpportunityCounter } from './OpportunityCounter';
import { QuestionSkillHelp } from './SkillKnowledge';
import './skill-assessment.css';

export type QuestionProps = {
  desktopCourt?: { expanded: boolean; setExpanded: (visible: boolean) => void };
  item: AssessmentItem; initialValue?: ResponseKey; saving: boolean; editing?: boolean;
  onConfirm: (value: ResponseKey) => void;
};

export function CountQuestion({ item, initialValue, saving, editing, onConfirm, desktopCourt }: QuestionProps) {
  const [selected, setSelected] = useState(initialValue);
  const [counting, setCounting] = useState(false);
  const [tries, setTries] = useState<boolean[]>([]);
  const observed = tries.length === 10 ? COUNT_KEYS[tries.filter(Boolean).length] : undefined;
  const answer = counting ? observed : selected;
  const [mobileExample, setMobileExample] = useState(false);
  const example = desktopCourt?.expanded ?? mobileExample;
  const setExample = desktopCourt?.setExpanded ?? setMobileExample;
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const rally = item.observation?.unit === 'rally';
  const count = selected ? RESPONSE_MASTERY[selected] : null;
  const hits = count === null ? null : Math.round(count * 10);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  return <section className="skill-count-scene">
    <div className="skill-prompt">
      <div className="skill-question-tags"><span>{SUBSKILL_LABELS[item.subskill]}</span><span>{MEASURE_LABELS[item.dimension!]}</span></div>
      <p id={id + '-cue'}>{item.situation}</p>
      <h2 tabIndex={-1} ref={heading} aria-describedby={id + '-cue'} id={id + '-question'}>{item.text}</h2>
    </div>
    <div className="skill-example">
      <button type="button" aria-expanded={example} onClick={() => setExample(!example)} className="skill-example-toggle">
        <PlayCircle size={18} />{example ? 'Hide' : 'Show'} court example <ChevronDown size={16} />
      </button>
      {example && <div className="skill-example-content">
        <CourtExample item={item} />
        <p className="skill-criterion"><Check size={16} />{item.success}</p>
      </div>}
    </div>
    <div className="skill-answer">
      <fieldset aria-labelledby={id + '-question'} aria-describedby={id + '-note'} disabled={saving}>
        <legend className="sr-only">Successful {rally ? 'rallies' : 'chances'} out of ten</legend>
        <div className="skill-count-summary">
          <output aria-live="polite">{counting || !selected ? 'Out of 10 ' + (rally ? 'rallies' : 'chances') :
            hits === null ? 'Unscored' : hits === 0 ? '0 of 10 · None' : hits === 10 ? '10 of 10 · All' : hits + ' of 10'}</output>
          <button type="button" onClick={() => { if (counting && observed) setSelected(observed); setCounting(!counting); }}>{counting ? 'Pick a number' : 'Count on court'}</button>
        </div>
        {rally && <p className="skill-rally-rule">Count a rally once, only if you make all three. Use rallies with three playable balls.</p>}
        {counting ? <>
          <p id={id + '-note'} className="skill-count-note">Count the next 10 similar {rally ? 'rallies' : 'chances'} in play. Save the final count before leaving.</p>
          <OpportunityCounter tries={tries} change={setTries} />
        </> : <>
          <div className="skill-count-track" aria-hidden>{Array.from({ length: 10 }, (_, i) => <i key={i} data-hit={hits !== null && i < hits} />)}</div>
          <div className="skill-count-options">
            {COUNT_KEYS.map((key,n) => <button key={key} type="button"
              aria-pressed={selected === key} aria-label={n + ' of 10 ' + (rally ? 'rallies' : 'chances')}
              onClick={() => setSelected(key)}>{n}</button>)}
            <button type="button" className="skill-unsure" aria-pressed={selected === 'not_sure'} onClick={() => setSelected('not_sure')}>
              <CircleHelp size={15} aria-hidden />Unsure
            </button>
          </div>
          <p id={id + '-note'} className="skill-count-note">
            {selected === 'not_sure' ? 'Unsure stays out of your score.'
              : '0 for all misses. Unsure for too few tries.'}
          </p>
        </>}
      </fieldset>
      <Button type="button" className="skill-primary-button h-12 w-full gap-2 rounded-xl" disabled={!answer || saving} onClick={() => answer && onConfirm(answer)}>
        {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : <>{editing ? 'Save change' : 'Save & continue'} <ArrowRight size={18} /></>}
      </Button>
      <QuestionSkillHelp skill={item.subskill} />
    </div>
  </section>;
}
