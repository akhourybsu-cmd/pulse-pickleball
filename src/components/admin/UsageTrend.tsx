import { useId, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { metrics, type UsageMetric, type ActivityDay } from '@/lib/admin/usage';

const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const number = new Intl.NumberFormat('en-US');
const dayLabel = (day: ActivityDay) => date.format(new Date(day.day));

export function UsageTrend({ current, previous, metric }: {
  current: ActivityDay[]; previous: ActivityDay[]; metric: UsageMetric;
}) {
  const id = useId();
  const last = current.length - 1;
  const [index, setIndex] = useState(last);
  const peak = Math.max(1, ...[...current, ...previous].map(day => day[metric]));
  const scale = 10 ** Math.floor(Math.log10(peak));
  const max = Math.ceil(peak / scale) * scale;
  const x = (i: number) => i / last * 100;
  const y = (day: ActivityDay) => 100 - day[metric] / max * 100;
  const line = (days: ActivityDay[]) => days.map((d, i) => (i ? 'L' : 'M') + x(i) + ',' + y(d)).join(' ');
  const value = (day: ActivityDay) => dayLabel(day) + ' · ' + number.format(day[metric]);
  const selected = current[index];
  const comparison = previous[index];
  return <div className="min-w-0">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold">{metric === 'engaged' ? 'Engaged players' : metrics[metric]} by day</h3>
      <span className="flex gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="h-[3px] w-4 bg-amber-700 dark:bg-primary" />Selected</span>
        <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-current" />Previous</span>
      </span>
    </div>
    <div className="mt-5 flex gap-3 pb-1 pt-1 text-xs tabular-nums text-muted-foreground">
      <div aria-hidden className="-my-2 flex flex-col justify-between text-right">
        <span>{number.format(max)}</span>{max % 2 === 0 && <span>{number.format(max / 2)}</span>}<span>0</span>
      </div>
      <div className="relative mr-1 h-32 min-w-0 flex-1 touch-pan-y rounded-sm focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-4 sm:h-44">
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full overflow-visible">
          <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="hsl(var(--primary))" stopOpacity=".34" />
            <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity=".03" />
          </linearGradient></defs>
          <path d="M0 0H100 M0 50H100 M0 100H100" vectorEffect="non-scaling-stroke" className="stroke-border" />
          <path d={line(current) + ' L100,100 H0 Z'} fill={`url(#${id})`} />
          <path d={line(previous)} vectorEffect="non-scaling-stroke" fill="none" strokeDasharray="5 5" strokeWidth="2" className="stroke-muted-foreground" />
          <path d={line(current)} vectorEffect="non-scaling-stroke" fill="none" strokeLinejoin="round" strokeWidth="3" className="stroke-amber-700 dark:stroke-primary" />
        </svg>
        <span aria-hidden className="absolute inset-y-0 border-l border-foreground/40" style={{ left: x(index) + '%' }} />
        {[comparison, selected].map((day, i) => <span key={day.day} aria-hidden
          className={`absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card ${i ? 'bg-amber-700 dark:bg-primary' : 'bg-muted-foreground'}`}
          style={{ left: x(index) + '%', top: y(day) + '%' }} />)}
        <input type="range" min={0} max={last} step={1} value={index} aria-label="Explore daily activity"
          aria-valuetext={value(selected) + ', previous ' + value(comparison)}
          className="absolute inset-0 m-0 size-full cursor-crosshair opacity-0"
          onChange={event => setIndex(event.currentTarget.valueAsNumber)} />
      </div>
    </div>
    <div aria-hidden className="ml-8 mt-2 flex justify-between text-xs text-muted-foreground">
      <span>{dayLabel(current[0])}</span><span>{dayLabel(current[Math.floor(last / 2)])}</span><span>{dayLabel(current[last])}</span>
    </div>
    <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-muted/60 px-1">
      <Button size="icon" variant="ghost" aria-label="Previous day" className="size-11 shrink-0" disabled={!index}
        onClick={() => setIndex(index - 1)}><ChevronLeft className="size-4" /></Button>
      <output className="flex min-w-0 flex-wrap justify-center gap-x-3 gap-y-1 py-2 text-center text-xs tabular-nums">
        <span className="font-semibold">{value(selected)}</span>
        <span className="text-muted-foreground">vs {value(comparison)}</span>
      </output>
      <Button size="icon" variant="ghost" aria-label="Next day" className="size-11 shrink-0" disabled={index === last}
        onClick={() => setIndex(index + 1)}><ChevronRight className="size-4" /></Button>
    </div>
  </div>;
}
