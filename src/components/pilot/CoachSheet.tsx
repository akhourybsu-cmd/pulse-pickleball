import { useState } from 'react';
import { ArrowRight, Check, ChevronLeft, Minus, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  calls,
  describeId,
  emptyRows,
  scoreMatches,
  eventId,
  items,
  type Call,
  type Mark,
  type Row,
} from '@/lib/pilot/model';

function Counter({
  label,
  value,
  set,
  min = 1,
  max = 999,
}: {
  label: string;
  value: number;
  set: (n: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <div className="min-w-0">
      <label className="block text-center text-xs font-semibold">
        {label}
        <input
          type="number"
          min={min}
          max={max}
          inputMode="numeric"
          value={value}
          className="my-1 h-11 w-full min-w-0 rounded-lg border bg-card text-center text-xl font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          onFocus={(e) => e.target.select()}
          onChange={(e) => set(Math.min(max, Math.max(min, Math.floor(Number(e.target.value)))))}
        />
      </label>
      <div className="flex rounded-lg border bg-muted/50">
        <Button
          className="flex-1 px-0"
          variant="ghost"
          aria-label={'Decrease ' + label}
          disabled={value <= min}
          onClick={() => set(value - 1)}
        >
          <Minus />
        </Button>
        <Button
          className="flex-1 px-0"
          variant="ghost"
          aria-label={'Increase ' + label}
          disabled={value >= max}
          onClick={() => set(value + 1)}
        >
          <Plus />
        </Button>
      </div>
    </div>
  );
}
function starter(index: number) {
  return { 1: 2, 5: 3 }[index % 16] ?? 1;
}
export function CoachSheet({
  focus,
  initial,
  onChange,
}: {
  focus: number[];
  initial: Row[] | null;
  onChange: (rows: Row[], seal: boolean) => void;
}) {
  const [rows, setRows] = useState(initial ?? emptyRows);
  const [slot, setSlot] = useState(0);
  const [review, setReview] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState('');
  const [game, setGame] = useState(1),
    [rally, setRally] = useState(1),
    [shot, setShot] = useState(starter(focus[0]));
  const [us, setUs] = useState(0),
    [them, setThem] = useState(0);
  const item = items[focus[slot]];
  const [state, events] = rows[slot];
  const validScore = scoreMatches(item.order, us, them);
  function select(i: number) {
    setSlot(i);
    setShot(starter(focus[i]));
    setNote('');
    setReview(false);
    window.scrollTo(0, 0);
  }
  function write(i: number, row: Row) {
    const updated = rows.map((r, j) => (i === j ? row : r));
    setRows(updated);
    onChange(updated, false);
  }
  function record(call: Call) {
    if (!validScore && call !== 'X' && call !== 'V') return;
    const mark: Mark = [game, rally, shot, call, item.scoreCue ? us : 0, item.scoreCue ? them : 0];
    if (events.some((e) => eventId(e) === eventId(mark))) {
      setNote('Already logged. Check the rally and shot or remove the original below.');
      return;
    }
    const next = [...events, mark].sort((a, b) => eventId(a) - eventId(b));
    write(slot, [state === 'CUT' ? 'CUT' : 'PLAY', next]);
    setNote(describeId(mark) + ' · ' + calls[call] + ' added');
  }
  const resetRally = (n: number) => {
    setRally(n);
    setShot(starter(focus[slot]));
    setNote('');
  };
  if (review)
    return (
      <div className="space-y-4">
        <Button variant="ghost" onClick={() => setReview(false)}>
          <ChevronLeft />
          Keep recording
        </Button>
        <h1 className="text-2xl font-bold">Review all four rows</h1>
        <p className="text-sm text-muted-foreground">
          None means the cue never came up. Cut means play ended early. Off means the entire block was
          ineligible.
        </p>
        {rows.map(([s, marks], i) => (
          <div key={i} className="rounded-xl border bg-card p-3">
            <div className="flex items-center justify-between gap-2">
              <strong>
                {items[focus[i]].code} · {marks.length} logged
              </strong>
              <Button variant="ghost" onClick={() => select(i)}>
                Edit
              </Button>
            </div>
            <select
              className="h-12 w-full rounded-lg border bg-background px-2"
              aria-label={items[focus[i]].code + ' status'}
              value={s}
              onChange={(e) => write(i, [e.target.value as Row[0], marks])}
            >
              <option value="" disabled>
                Choose outcome
              </option>
              {marks.length ? (
                <option value="PLAY">PLAY · Observed</option>
              ) : (
                <>
                  <option value="NONE">NONE · No cue</option>
                  <option value="OFF">OFF · Ineligible</option>
                </>
              )}
              <option value="CUT">CUT · Ended early</option>
            </select>
            {marks.length > 0 && (
              <p className="mt-2 text-xs leading-6">
                {marks.map((m) => describeId(m) + ' ' + m[3]).join('  ·  ')}
              </p>
            )}
          </div>
        ))}
        <label className="flex items-center gap-3 py-2">
          <input
            type="checkbox"
            className="size-5 shrink-0"
            checked={confirm}
            onChange={(e) => setConfirm(e.target.checked)}
          />
          These are my independent calls. Sealing locks the sheet.
        </label>
        <Button
          className="h-12 w-full"
          disabled={!confirm || rows.some(([s]) => !s)}
          onClick={() => onChange(rows, true)}
        >
          Seal observations
        </Button>
      </div>
    );
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-4 gap-1.5">
        {focus.map((k, i) => (
          <Button
            key={k}
            variant={slot === i ? 'default' : 'outline'}
            aria-pressed={slot === i}
            className="h-14 flex-col gap-0 px-1"
            onClick={() => select(i)}
          >
            <strong>{items[k].code}</strong>
            <span className="text-xs font-normal">{rows[i][1].length} / 10</span>
          </Button>
        ))}
      </div>
      <section className="space-y-1.5 rounded-2xl border bg-card p-3.5" key={item.code}>
        <h1 className="text-lg font-bold">
          {item.skill} · {item.unit === 'rally' ? 'Three chances' : 'Single chance'}
        </h1>
        <p className="text-sm">{item.cue}</p>
        <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">{item.successRule}</p>
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer py-1 font-semibold">Boundary &amp; counting rules</summary>
          <p>
            {item.edge} {item.observation!.note}
          </p>
          <p className="mt-2">
            Start each rally at shot 1 for the serve. Use the focal action or first chance of a sequence.
            Count every serve attempt. For a triple, mark incomplete if fewer than three chances occur, even
            after a miss.
          </p>
          <p className="mt-2">
            Deep serves use the last 5 ft. Other deep shots use 7 ft 4 in. Close means both sides at 8 or
            higher, within two. Big means close or game point. Do not infer intent or hidden landings.
          </p>
        </details>
      </section>
      <div className="grid grid-cols-3 gap-2">
        <Counter
          label="Game"
          value={game}
          max={3}
          set={(n) => {
            setGame(n);
            resetRally(1);
            setUs(0);
            setThem(0);
          }}
        />
        <Counter label="Rally" value={rally} set={resetRally} />
        <Counter
          label="Shot"
          value={shot}
          set={(n) => {
            setShot(n);
            setNote('');
          }}
        />
      </div>
      {item.scoreCue && (
        <div className="grid grid-cols-2 gap-3">
          <Counter label="Focal score before" value={us} set={setUs} min={0} max={99} />
          <Counter label="Other score before" value={them} set={setThem} min={0} max={99} />
        </div>
      )}
      {!validScore && (
        <p className="text-sm font-semibold" role="status">
          Set both pre-rally scores to match the cue, or mark Wrong cue or Cannot judge.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        {(['S', 'F', 'X', 'V', 'I'] as Call[])
          .filter((c) => c !== 'I' || item.unit === 'rally')
          .map((c) => (
            <Button
              key={c}
              disabled={events.length >= 10 || (!validScore && c !== 'X' && c !== 'V')}
              className={
                'px-1 ' +
                (c === 'S'
                  ? 'h-14 bg-emerald-700 text-base text-white'
                  : c === 'F'
                  ? 'h-14 bg-rose-700 text-base text-white'
                  : '')
              }
              variant={'SF'.includes(c) ? 'default' : 'outline'}
              onClick={() => record(c)}
            >
              {c === 'S' ? <Check /> : c === 'F' ? <X /> : null}
              {calls[c]}
            </Button>
          ))}
      </div>
      <div role="status" className="text-center text-sm font-semibold">
        {note || (events.length >= 10 ? 'Ten candidates reached' : 'One call per event ID')}
      </div>
      <div className="flex gap-2">
        <Button
          variant="default"
          className="flex-1 px-2"
          disabled={rally >= 999}
          onClick={() => resetRally(rally + 1)}
        >
          Next rally <ArrowRight />
        </Button>
        <Button
          variant="outline"
          className="flex-1 px-2"
          onClick={() => {
            setConfirm(false);
            setReview(true);
            window.scrollTo(0, 0);
          }}
        >
          Review &amp; seal
        </Button>
      </div>
      {events.length > 0 && (
        <section className="divide-y">
          <h2 className="py-2 text-sm font-semibold">Game · rally · shot</h2>
          {[...events].reverse().map((m) => (
            <div key={eventId(m)} className="flex items-center justify-between gap-1 text-sm">
              <span>
                {describeId(m)} · {calls[m[3]]}
                {item.scoreCue ? ' · ' + m[4] + '–' + m[5] : ''}
              </span>
              <Button
                variant="ghost"
                onClick={() => {
                  const remaining = events.filter((x) => x !== m);
                  write(slot, [remaining.length ? state : '', remaining]);
                  setGame(m[0]);
                  setRally(m[1]);
                  setShot(m[2]);
                  setNote('Removed ' + describeId(m));
                }}
              >
                Remove
              </Button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
