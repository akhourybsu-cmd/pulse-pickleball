import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { nextItem, type Answer, type Report } from '@/lib/pilot/model';

export function PrivateForm({ onSend }: { onSend: (report: Report) => void }) {
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [pick, setPick] = useState<number | null>(null);
  const item = useMemo(() => nextItem(answers), [answers]);
  const [stopping, setStopping] = useState(false);
  useEffect(() => {
    if (!answers.length) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [answers]);
  function back() {
    setPick(answers.at(-1)?.[1] ?? null);
    setAnswers(answers.slice(0, -1));
  }
  if (!item || stopping)
    return (
      <div className="space-y-5 pt-6">
        <h1 className="text-2xl font-bold">{stopping ? 'Stop early?' : 'Ready to submit?'}</h1>
        <p>
          {answers.length} confirmed answers. {stopping ? 'This form will be marked incomplete. ' : ''}Only
          the coordinator sees your responses. Sending locks this form.
        </p>
        <Button className="w-full" onClick={() => onSend({ answers, stopped: stopping })}>
          {stopping ? 'Submit as stopped' : 'Seal my answers'}
        </Button>
        <Button variant="outline" className="w-full" onClick={() => (stopping ? setStopping(false) : back())}>
          Go back
        </Button>
        <Button
          variant="ghost"
          className="w-full"
          onClick={() => {
            setAnswers([]);
            setStopping(false);
            setPick(null);
          }}
        >
          Clear unsent answers
        </Button>
        <p className="text-sm">To withdraw, close this tab and ask the coordinator to erase your packet.</p>
      </div>
    );
  return (
    <div className="space-y-4">
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full bg-primary transition-all"
          style={{ width: ((answers.length + 1) * 100) / 48 + '%' }}
        />
      </div>
      <section
        key={item.code}
        aria-live="polite"
        className="space-y-2 motion-safe:animate-in motion-safe:fade-in"
      >
        <p className="text-sm font-semibold">
          {item.skill} · Question {answers.length + 1} of up to 48
        </p>
        <p className="text-base">{item.situation}</p>
        <h1 className="text-2xl font-bold leading-tight">{item.text}</h1>
        <p className="text-sm leading-5 text-muted-foreground">{item.observation!.note}</p>
      </section>
      <div className="grid grid-cols-4 gap-2">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, -1].map((n) => (
          <Button
            key={n}
            variant={pick === n ? 'default' : 'outline'}
            className={'h-14 px-1 ' + (n === -1 ? 'text-sm' : 'text-xl')}
            aria-pressed={pick === n}
            onClick={() => setPick(n)}
          >
            {n === -1 ? 'Unsure' : n}
          </Button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        Use recent doubles play. Zero means every attempt failed. Pick Unsure if you lack evidence.
      </p>
      <div className="flex gap-2">
        <Button variant="outline" disabled={!answers.length} onClick={back}>
          Back
        </Button>
        <Button
          disabled={pick === null}
          className="flex-1"
          onClick={() => {
            setAnswers([...answers, [item.order, pick!]]);
            setPick(null);
            window.scrollTo(0, 0);
          }}
        >
          Confirm answer
        </Button>
      </div>
      <Button variant="ghost" onClick={() => setStopping(true)}>
        Stop early
      </Button>
    </div>
  );
}
