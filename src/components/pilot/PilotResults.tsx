import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { items, describeId, packetName, type Packet } from '@/lib/pilot/model';
import {
  analyzePacket,
  pooledCsv,
  overview,
  agreement,
  summarize,
  type Analysis,
  type Comparison,
  type Overview,
} from '@/lib/pilot/analysis';

const panel = 'min-w-0 space-y-3 rounded-2xl border bg-card p-4 sm:p-5';
const muted = 'text-sm leading-6 text-muted-foreground';
const select = 'min-h-11 w-full rounded-xl border bg-background px-3 text-base';
const num = (n: number | null | undefined, digits = 1) => (n == null ? '—' : n.toFixed(digits));
const pct = (n: number | null | undefined) => (n == null ? '—' : num(n) + '%');
const proportion = (n: number | null) => pct(n == null ? null : n * 100);
const answer = (n: number | undefined) =>
  n === undefined ? 'N' : n === -1 ? 'U' : n === -2 ? 'M' : String(n);
const interval = (s: { low: number | null; high: number | null }) =>
  s.low == null ? '—' : num(s.low) + ' to ' + num(s.high);
const sections = ['Overview', 'Players', 'Items', 'Groups'] as const;
function Table({ headers, rows, caption }: { headers: string[]; rows: ReactNode[][]; caption: string }) {
  return (
    <div
      className="max-w-full overflow-x-auto rounded-xl border"
      tabIndex={0}
      role="region"
      aria-label={caption}
    >
      <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted">
          <tr>
            {headers.map((h, i) => (
              <th
                scope="col"
                className={'p-3 ' + (i === 0 ? 'sticky left-0 bg-muted text-left' : '')}
                key={h}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row, i) => (
            <tr key={i} className="hover:bg-muted/40">
              <th
                scope="row"
                className="sticky left-0 max-w-36 whitespace-normal bg-card px-3 py-3 text-left font-semibold"
              >
                {row[0]}
              </th>
              {row.slice(1).map((c, j) => (
                <td className="px-3 py-3" key={j}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Agreement({ match }: { match: Overview['match'] }) {
  return (
    <section className={panel}>
      <h3 className="text-lg font-bold">Do coaches agree?</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {[match.qualification, match.outcome].map((t, i) => (
          <article key={i} className="space-y-2 rounded-xl bg-muted/50 p-3 text-sm">
            <h4 className="font-semibold">{i ? 'Success on shared chances' : 'Did the chance qualify?'}</h4>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <strong className="text-2xl">{proportion(t.exact)}</strong>
              <span>
                κ {num(t.kappa, 2)} · {t.n} calls · {t.people} {t.people === 1 ? 'player' : 'players'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {t.counts.map((c, j) => (
                <div
                  key={j}
                  className={
                    'rounded-lg px-2 py-2 ' + (j === 0 || j === 3 ? 'bg-emerald-500/10' : 'bg-amber-500/10')
                  }
                >
                  <span className="text-xs">{['Both yes', 'A only', 'B only', 'Both no'][j]}</span> <b>{c}</b>
                </div>
              ))}
            </div>
            <p>
              Positive {proportion(t.positive)} · Negative {proportion(t.negative)}
            </p>
          </article>
        ))}
      </div>
      <p className="text-sm">
        {match.total} matched candidate slots · {proportion(match.coverage)} classifiable · {match.missed}{' '}
        missed calls · {match.hidden} obscured · {match.incomplete} incomplete triples · {match.wrong} wrong
        cues
      </p>
      <details className={muted}>
        <summary className="cursor-pointer py-1 font-semibold text-foreground">
          Counting and review rules
        </summary>
        <p>
          Compare eligibility first (S/F vs X/I), then successes (S vs F) only where both found an eligible
          chance. M and V cannot establish joint eligibility. A missing κ means chance correction is
          undefined. All aligned candidates count toward agreement. Exclusions count per coach.
        </p>
        <p>
          Each table needs 60 decisions, 12 players, 85% exact agreement and Cohen’s κ ≥0.60. Require 80%
          classifiable, all visits resolved and no invalid paths. Check drift, rare outcomes and missingness
          before interpretation. These are pilot conventions.
        </p>
      </details>
    </section>
  );
}
function Totals({ report: r }: { report: Overview }) {
  const s = r.stats;
  const routine = r.rows.filter((row) => row.index === 0 || row.index === 1);
  const measures = [
    ['Signed error', s.bias],
    ['Absolute error', s.mae],
    ['Self %', s.reported],
    ['Observed A %', s.observed],
    ['Observer B error', s.observerB],
    ['Any n error', s.partial],
    ['Self repeat Δ', r.repeats],
    ['Court repeat Δ', s.court],
  ] as const;
  return (
    <>
      <section className={panel}>
        <h3 className="text-lg font-bold">Evidence coverage</h3>
        {(
          [
            ['Paired', s.paired],
            ['Ten usable A calls', s.full],
            ['Only 1–9 calls', s.short],
            ['No usable calls', s.none],
            ['Pending visits', s.pending],
          ] as const
        ).map(([name, count]) => (
          <div key={name}>
            <div className="flex justify-between text-sm">
              <span>{name}</span>
              <b>
                {count} / {r.rows.length}
              </b>
            </div>
            <div className="mt-1 h-2 rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: (100 * count) / (r.rows.length || 1) + '%' }}
              />
            </div>
          </div>
        ))}
        <p className={muted}>
          Paired is a subset of full rows. {s.unknown} Unsure · {s.unasked} unasked · {s.lost} unconfirmed ·{' '}
          {r.flags} invalid paths. Short rows remain available for sensitivity checks.
        </p>
        <div className="rounded-xl bg-muted/50 p-3 text-sm leading-6">
          <h4 className="font-semibold">Feasibility targets</h4>
          <p>
            Returned for play · {r.returned} of {r.enrolled} active packets · target 80%
          </p>
          <p>
            Routine serve &amp; return pairs · {routine.filter((row) => row.error != null).length} of{' '}
            {routine.length} assigned · target 70%
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Review only at closeout. Withdrawn packets are excluded. Count lost packets and refusals
            separately.
          </p>
        </div>
      </section>
      <section className={panel}>
        <h3 className="text-lg font-bold">Error &amp; repeatability</h3>
        <p className={muted}>
          Signed error is self minus A, in percentage points (pp). Positive means overprediction. Each player
          gets one vote. The primary comparison uses the first ten eligible A calls across both visits.
        </p>
        <Table
          caption="Player-level estimates"
          headers={['Measure', 'Players', 'Mean', 'SD', '95% interval']}
          rows={measures.map(([l, x]) => [l, x.n, num(x.avg), num(x.sd), interval(x)])}
        />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {[
            ['RMSE', num(s.rmse)],
            ['Bias limits', s.below == null ? '—' : num(s.below) + ' to ' + num(s.above)],
            ['Self SEM', num(r.sem)],
            ['Self MDC95', num(r.mdc)],
            ['Court SEM', num(r.courtSem)],
          ].map(([label, n]) => (
            <div key={label} className="rounded-xl bg-muted/60 p-3">
              <p className="text-xs font-semibold">{label} · pp</p>
              <p className="mt-1 text-lg font-bold">{n}</p>
            </div>
          ))}
        </div>
        <details className={muted}>
          <summary className="cursor-pointer py-1 font-semibold text-foreground">
            How to interpret the numbers
          </summary>
          <p>
            Estimates use within-player means. RMSE is the root of the mean player squared error. The
            exploratory t intervals ignore shared clubs. Limits of agreement show mean bias ± 1.96 SD. Dashes
            mean insufficient evidence. Coach B and any-n comparisons can include different chances.
          </p>
          <p>
            Stable retakes use second minus first on shared numeric answers. Court repeats need at least five
            A calls per visit. SEM = SD of player differences / √2. MDC95 = 1.96 × SD of differences. These
            require comparable, independent errors and describe frequencies only.
          </p>
        </details>
      </section>
    </>
  );
}
function Ledger({ r }: { r: Comparison }) {
  return (
    <details className="border-t py-3">
      <summary className="cursor-pointer text-sm font-semibold">
        {r.item.code} · {r.item.skill} · {r.status}
      </summary>
      <p className={'my-2 ' + muted}>
        {r.item.situation} {r.item.text}
      </p>
      <p className="text-sm">{r.item.successRule}</p>
      <p className="my-2 text-sm">
        A Wilson 95% limits {pct(r.a.lo)} – {pct(r.a.hi)} · Court Δ {num(r.courtRepeat)} pp
      </p>
      {[r.one, r.two].map((v, i) => (
        <div className="my-4 space-y-2" key={i}>
          <p className="text-sm font-semibold">
            Visit {i + 1} · A {v.a.state} · B {v.b.state}
          </p>
          {v.pairs.length > 0 && (
            <Table
              caption={'Matched visit ' + (i + 1)}
              headers={['Game.rally.shot', 'A', 'B', 'A score', 'B score']}
              rows={v.pairs.map((e) => [
                describeId((e.rawA ?? e.rawB)!),
                e.a,
                e.b,
                ...[e.rawA, e.rawB].map((m) => (m && r.item.scoreCue ? m[4] + '–' + m[5] : '—')),
              ])}
            />
          )}
          {!!v.overflow && (
            <p className={muted}>{v.overflow} later candidates outside the ten-event limit.</p>
          )}
          <p className="break-words text-xs leading-5">
            Original A · {v.a.events.map((e) => describeId(e) + ' ' + e[3]).join(' · ') || '—'}
            <br />
            Original B · {v.b.events.map((e) => describeId(e) + ' ' + e[3]).join(' · ') || '—'}
          </p>
        </div>
      ))}
    </details>
  );
}
function Individual({ people, open }: { people: Analysis[]; open: (n: number) => void }) {
  const [code, setCode] = useState(people[0].p.code);
  const data = people.find((d) => d.p.code === code) ?? people[0];
  const rate = (a: Comparison['a']) => (a.n ? a.k + '/' + a.n + ' · ' + pct(a.rate) : '—');
  const rows = data.rows;
  return (
    <>
      <section className={panel}>
        <h3 className="text-lg font-bold">Player comparisons</h3>
        <Table
          caption="By player"
          headers={[
            'Packet',
            'Baseline band',
            'Pairs',
            'Bias',
            'MAE',
            'B bias',
            'Any n',
            'Repeat n',
            'Self Δ',
            'Court Δ',
          ]}
          rows={people.map((d) => {
            const s = summarize(d.rows);
            const deltas = d.selfRepeat.filter((x) => x != null);
            return [
              <button
                className="flex min-h-10 items-center gap-1 underline"
                onClick={() => setCode(d.p.code)}
              >
                {packetName(d.p.code)}
                <ChevronRight className="size-4" />
              </button>,
              d.first.band,
              s.paired,
              num(s.bias.avg),
              num(s.mae.avg),
              num(s.observerB.avg),
              num(s.partial.avg),
              deltas.length,
              deltas.length ? num(deltas.reduce((a, b) => a! + b!, 0)! / deltas.length) : '—',
              num(s.court.avg),
            ];
          })}
        />
        <select
          className={select}
          aria-label="Selected packet"
          value={data.p.code}
          onChange={(e) => setCode(Number(e.target.value))}
        >
          {people.map((d) => (
            <option key={d.p.code} value={d.p.code}>
              {packetName(d.p.code)} · {d.p.context}
            </option>
          ))}
        </select>
        <p className="text-sm">
          Baseline · {data.first.band} / Repeat · {data.second.band} / {data.p.repeat ?? 'Return pending'}
        </p>
        {data.pressureReview && (
          <p role="status" className="rounded-xl bg-amber-500/10 p-3 text-sm">
            Review SV3 vs SV1. Game-point deep serve is at least four higher than routine. Keep the original
            answers.
          </p>
        )}
        <Table
          caption="Assigned situations"
          headers={[
            'Code',
            'Self /10',
            'A first 10',
            'A total',
            'B first 10',
            'B total',
            'Error',
            'Absolute',
            'B error',
            'Any n',
            'Status',
          ]}
          rows={rows.map((r) => [
            r.item.code,
            answer(r.x),
            rate(r.a),
            r.pending ? '—' : r.a.total,
            rate(r.b),
            r.pending ? '—' : r.b.total,
            num(r.error),
            num(r.absolute),
            num(r.bError),
            num(r.anyError),
            r.status,
          ])}
        />
        <p className={muted}>
          U = unsure. N = unasked. M on a form means shown but unconfirmed. Expand an item to check both
          original logs. S / F are success and failure. X is a wrong cue, I incomplete, V unclear and M
          missed.
        </p>
        {rows.map((r) => (
          <Ledger key={r.index} r={r} />
        ))}
        <details>
          <summary className="cursor-pointer py-2 font-medium">All 64 private responses</summary>
          <Table
            caption="Private response grid"
            headers={['Item', 'Baseline', 'Repeat', 'Stable Δ · pp']}
            rows={items.map((q) => [
              q.code,
              answer(data.first.counts.get(q.order)),
              answer(data.second.counts.get(q.order)),
              num(data.selfRepeat[q.order]),
            ])}
          />
        </details>
        <Button variant="outline" onClick={() => open(data.p.code)}>
          Manage {packetName(data.p.code)}
        </Button>
      </section>
    </>
  );
}
const groups = {
  Skill: (r: Comparison) => r.item.skill,
  Anchor: (r: Comparison) => r.item.anchorLevel.toFixed(1),
  Dimension: (r: Comparison) => r.item.dimension!,
  Unit: (r: Comparison) => r.item.unit,
  Band: (r: Comparison) => r.band,
  Site: (r: Comparison) => r.site,
  Context: (r: Comparison) => r.context,
};
function Groups({ rows }: { rows: Comparison[] }) {
  const [by, setBy] = useState<keyof typeof groups>('Skill');
  const labels = [...new Set(rows.map(groups[by]))].sort();
  return (
    <section className={panel}>
      <h3 className="text-lg font-bold">Compare groups</h3>
      <select
        className={select}
        aria-label="Group results by"
        value={by}
        onChange={(e) => setBy(e.target.value as keyof typeof groups)}
      >
        {Object.keys(groups).map((g) => (
          <option key={g}>{g}</option>
        ))}
      </select>
      <Table
        caption="Within-group estimates"
        headers={[
          'Group',
          'Players',
          'Pairs',
          'Assigned',
          'Short',
          'No A',
          'Pending',
          'U',
          'N',
          'Self %',
          'A %',
          'Bias',
          'Bias 95%',
          'MAE',
          'MAE 95%',
          'Eligible κ',
          'Outcome κ',
        ]}
        rows={labels.map((l) => {
          const grouped = rows.filter((r) => groups[by](r) === l);
          const s = summarize(grouped),
            a = agreement(grouped);
          return [
            l,
            s.bias.n,
            s.paired,
            grouped.length,
            s.short,
            s.none,
            s.pending,
            s.unknown,
            s.unasked,
            num(s.reported.avg),
            num(s.observed.avg),
            num(s.bias.avg),
            interval(s.bias),
            num(s.mae.avg),
            interval(s.mae),
            num(a.qualification.kappa, 2),
            num(a.outcome.kappa, 2),
          ];
        })}
      />
      <p className={muted}>
        Groups can overlap. U means unsure, N means unasked. Treat sparse cells as unresolved. Never release
        groups with fewer than five players or complementary cells that could reveal them.
      </p>
    </section>
  );
}
// Replaying a full adaptive tail for every visit is expensive on phones.
// Yield between packets, reuse unchanged query objects and never render an
// old snapshot after a withdrawal. No storage outside the current page.
const checked = new WeakMap<Packet, Analysis>();
function useCheckedPackets(people: Packet[]) {
  const [batch, setBatch] = useState<{ source: Packet[]; rows: Analysis[] } | null>(null);
  useEffect(() => {
    if (!people.length) return;
    const rows: Analysis[] = [];
    let timer: number;
    function step() {
      const p = people[rows.length];
      const result = checked.get(p) ?? analyzePacket(p);
      checked.set(p, result);
      rows.push(result);
      setBatch({ source: people, rows: rows.slice() });
      if (rows.length < people.length) timer = window.setTimeout(step, 0);
    }
    timer = window.setTimeout(step, 0);
    return () => window.clearTimeout(timer);
  }, [people]);
  return batch?.source === people ? batch.rows : null;
}

export function PilotResults({ people, open }: { people: Packet[]; open: (code: number) => void }) {
  const [section, setSection] = useState<(typeof sections)[number]>('Overview');
  const analyses = useCheckedPackets(people);
  const r = useMemo(
    () => (analyses && analyses.length === people.length ? overview(analyses) : null),
    [analyses, people.length]
  );
  if (!people.length)
    return (
      <section className={panel}>
        <h2 className="text-lg font-bold">No observations yet</h2>
        <p className={muted}>
          Open a packet and collect a private baseline. Both coach sheets and both visit dispositions are
          required for comparisons.
        </p>
        <Button onClick={() => open(0)}>Choose a packet</Button>
      </section>
    );
  if (!analyses || !r)
    return (
      <p role="status" className={muted}>
        Checking V4 responses · {analyses?.length ?? 0} / {people.length}
      </p>
    );
  return (
    <>
      <section className="space-y-2 rounded-2xl bg-[var(--pulse-ink)] p-5 text-white">
        <h2 className="flex items-center gap-2 font-bold text-amber-300">
          <AlertTriangle className="size-5" />
          {r.review ? 'Review only' : 'Hold · diagnostic only'}
        </h2>
        <p className="text-sm">
          {r.review
            ? 'Review drift and uncertainty before interpretation.'
            : 'Resolve open visits and check observer agreement first.'}{' '}
          This pilot cannot establish scoring accuracy. Use a preregistered evaluation with new players and
          clubs.
        </p>
        <p className="text-sm text-white/80">
          {r.stats.paired} {r.stats.paired === 1 ? 'pair' : 'pairs'} · {r.stats.bias.n} contributing{' '}
          {r.stats.bias.n === 1 ? 'player' : 'players'} · {analyses.filter((p) => p.pressureReview).length}{' '}
          pressure reviews
        </p>
      </section>
      <div className="flex flex-wrap gap-1">
        {sections.map((s) => (
          <Button
            key={s}
            variant={section === s ? 'default' : 'ghost'}
            className="px-2 text-xs sm:px-4 sm:text-sm"
            aria-pressed={section === s}
            onClick={() => setSection(s)}
          >
            {s}
          </Button>
        ))}
      </div>
      {section === 'Overview' && (
        <>
          <Agreement match={r.match} />
          <Totals report={r} />
          <section className={panel}>
            <h3 className="text-lg font-bold">Keep a pooled summary</h3>
            <p className={muted}>
              Download an aggregate CSV before the first packet expires. Requires five contributing players
              and all visits resolved. Replace any previous copy after a withdrawal. No individual or subgroup
              rows are included.
            </p>
            <Button
              variant="outline"
              disabled={!pooledCsv(r)}
              onClick={() => {
                const csv = pooledCsv(r);
                if (!csv) return;
                const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
                const a = document.createElement('a');
                a.href = url;
                a.download = 'PULSE-V4-pilot-summary.csv';
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
            >
              Download pooled CSV
            </Button>
          </section>
        </>
      )}
      {section === 'Players' && <Individual people={analyses} open={open} />}
      {section === 'Items' && (
        <section className={panel}>
          <h3 className="text-lg font-bold">All 64 situations</h3>
          <p className={muted}>
            Unsure share uses numeric and Unsure answers. Never asked is separate. Assignments describe court
            exposure. Scroll for error estimates and repeatability.
          </p>
          <Table
            caption="Item evidence"
            headers={[
              'Code',
              'Skill',
              'Anchor',
              'Answered',
              'Unsure',
              'U %',
              'Unasked',
              'Unconfirmed',
              'Assigned',
              'Pairs',
              'Short',
              'No A',
              'Pending',
              'Self %',
              'A %',
              'Bias',
              '95% interval',
              'MAE',
              'Repeat n',
              'Self Δ',
            ]}
            rows={r.evidence.map((e) => [
              e.item.code,
              e.item.skill,
              e.item.anchorLevel,
              e.asked,
              e.unsure,
              proportion(e.asked ? e.unsure / e.asked : null),
              e.unasked,
              e.lost,
              e.assigned,
              e.stats.paired,
              e.stats.short,
              e.stats.none,
              e.stats.pending,
              num(e.stats.reported.avg),
              num(e.stats.observed.avg),
              num(e.stats.bias.avg),
              interval(e.stats.bias),
              num(e.stats.mae.avg),
              e.repeat.n,
              num(e.repeat.avg),
            ])}
          />
        </section>
      )}
      {section === 'Groups' && <Groups rows={r.rows} />}
    </>
  );
}
