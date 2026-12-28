import { Check, Undo2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

type Props = {
  tries: boolean[];
  change: (update: (previous: boolean[]) => boolean[]) => void;
  estimatedFrequency?: number | null;
};

/** One tap per observed situation, including a whole rally when specified. */
export function OpportunityCounter({ tries, change, estimatedFrequency }: Props) {
  const hits = tries.filter(Boolean).length;
  const done = tries.length === 10;
  const add = (hit: boolean) => change(previous => previous.length < 10 ? [...previous, hit] : previous);
  return <div className="skill-counter">
    <div role="status" aria-atomic="true">
      <p><b>{hits} of {tries.length}</b> successful · {done ? 'Set complete' : (10 - tries.length) + ' left'}</p>
      <div className="skill-tally-marks" aria-hidden>{Array.from({ length: 10 }, (_, i) =>
        <span key={i} data-hit={tries[i]}>{tries[i] ? <Check /> : tries[i] === false ? <X /> : i + 1}</span>)}</div>
      {done && estimatedFrequency !== undefined && <p className="skill-tally-result">{estimatedFrequency === null
        ? 'You chose Unsure. You now have a first count to compare next time.'
        : 'You estimated ' + Math.round(estimatedFrequency * 10) + ' of 10. You counted ' + hits + ' of 10.'} Repeat in other games to see if the pattern holds.</p>}
    </div>
    <div className="skill-tally-actions">
      <Button type="button" className="skill-primary-button" disabled={done} onClick={() => add(true)}>Made it</Button>
      <Button type="button" variant="outline" disabled={done} onClick={() => add(false)}>Missed</Button>
      <Button type="button" variant="ghost" className="gap-1" disabled={!tries.length} onClick={() => change(t => t.slice(0, -1))}><Undo2 size={16} /> Undo</Button>
    </div>
    {done && estimatedFrequency !== undefined && <Button type="button" variant="outline" className="min-h-11 w-full mt-2" onClick={() => change(() => [])}>Count another set</Button>}
  </div>;
}
