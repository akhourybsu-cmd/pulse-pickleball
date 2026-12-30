import {
  type Call,
  type Mark,
  type Packet,
  type Sheet,
  type Visit,
  eventId,
  items,
  readReport,
  sheet,
  site,
} from './model';

type Decision = Call | 'M';
type Pair = { a: Decision; b: Decision; rawA?: Mark; rawB?: Mark; visit: Visit };
const eligible = (d: Decision) => d === 'S' || d === 'F';
const classifiable = (d: Decision) => d !== 'M' && d !== 'V';
const values = (xs: (number | null)[]): number[] => xs.filter((x): x is number => x != null);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const perPlayer = <T extends { code: number }>(rows: T[], f: (r: T) => number | null) => {
  const groups = new Map<number, number[]>();
  for (const row of rows) {
    const val = f(row);
    if (val == null) continue;
    if (!groups.has(row.code)) groups.set(row.code, []);
    groups.get(row.code)!.push(val);
  }
  return [...groups.values()].map((group) => mean(group)!);
};
// Two-sided .975 Student quantiles for the workbook's 24-player ceiling.
const t95 = [
  0, 12.7062, 4.30265, 3.18245, 2.77645, 2.57058, 2.44691, 2.36462, 2.306, 2.26216, 2.22814, 2.20099, 2.17881,
  2.16037, 2.14479, 2.13145, 2.11991, 2.10982, 2.10092, 2.09302, 2.08596, 2.07961, 2.07387, 2.06866,
];
function summary(xs: number[]) {
  const n = xs.length,
    avg = mean(xs);
  const sd = n >= 2 ? Math.sqrt(xs.reduce((a, b) => a + (b - avg!) ** 2, 0) / (n - 1)) : null;
  const width = sd == null ? null : (sd * t95[n - 1]) / Math.sqrt(n);
  return { n, avg, sd, low: width == null ? null : avg! - width, high: width == null ? null : avg! + width };
}
function rate(calls: Decision[], limit = 10) {
  const usable = calls.filter(eligible),
    n = Math.min(limit, usable.length);
  const k = usable.slice(0, n).filter((c) => c === 'S').length;
  if (!n) return { total: 0, n, k, rate: null, lo: null, hi: null };
  const p = k / n,
    z = 1.96,
    d = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / d,
    delta = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return {
    total: usable.length,
    n,
    k,
    rate: p * 100,
    lo: Math.max(0, mid - delta) * 100,
    hi: Math.min(1, mid + delta) * 100,
  };
}
function source(s: Sheet | undefined, i: number) {
  if (!s?.sealed || !s.body) return { state: 'Pending', events: [] as Mark[] };
  if (Array.isArray(s.body)) return { state: s.body[i][0], events: s.body[i][1] };
  return { state: 'missing' in s.body ? s.body.missing : 'Pending', events: [] as Mark[] };
}
function align(p: Packet, v: Visit, i: number) {
  const a = source(sheet(p, v, 'A'), i),
    b = source(sheet(p, v, 'B'), i);
  const pending = [a.state, b.state].includes('Pending');
  const ids = [...new Set([...a.events, ...b.events].map(eventId))].sort((x, y) => x - y);
  const pairs: Pair[] = pending
    ? []
    : ids.slice(0, 10).map((id) => {
        const rawA = a.events.find((m) => eventId(m) === id),
          rawB = b.events.find((m) => eventId(m) === id);
        return { visit: v, a: rawA?.[3] ?? 'M', b: rawB?.[3] ?? 'M', rawA, rawB };
      });
  return { a, b, pending, pairs, overflow: Math.max(0, ids.length - 10), rate: rate(pairs.map((e) => e.a)) };
}
export function analyzePacket(p: Packet) {
  const first = readReport(sheet(p, 1, 'P')?.body ?? null);
  const second = readReport(sheet(p, 2, 'P')?.body ?? null);
  const stable = p.repeat === 'Stable' && second.valid;
  const selfRepeat = items.map((_, i) => {
    const x = first.counts.get(i) ?? -1,
      y = second.counts.get(i) ?? -1;
    return stable && first.valid && x >= 0 && y >= 0 ? 10 * (y - x) : null;
  });
  const routine = first.counts.get(16) ?? -1,
    pressure = first.counts.get(48) ?? -1;
  const rows = p.focus.map((index, i) => {
    const one = align(p, 1, i),
      two = align(p, 2, i);
    const pending = one.pending || two.pending;
    const pairs = pending ? [] : [...one.pairs, ...two.pairs];
    const a = rate(pairs.map((e) => e.a)),
      b = rate(pairs.map((e) => e.b));
    const x = first.counts.get(index);
    const self = x == null || x < 0 ? null : x * 10;
    const delta = (result: typeof a, min: number) =>
      first.valid && self != null && result.n >= min ? self - result.rate! : null;
    const error = delta(a, 10);
    const courtRepeat = stable && one.rate.n >= 5 && two.rate.n >= 5 ? two.rate.rate! - one.rate.rate! : null;
    const status = pending
      ? 'Pending'
      : !first.valid
      ? first.band
      : x === undefined
      ? 'Unasked'
      : x === -1
      ? 'Unsure'
      : !a.n
      ? 'No evidence'
      : a.n < 10
      ? 'Short'
      : 'Pair';
    return {
      code: p.code,
      site: site(p.code),
      context: p.context,
      band: first.band,
      index,
      item: items[index],
      one,
      two,
      pending,
      pairs,
      a,
      b,
      x,
      self,
      error,
      absolute: error == null ? null : Math.abs(error),
      bError: delta(b, 10),
      anyError: delta(a, 1),
      courtRepeat,
      status,
    };
  });
  return {
    p,
    first,
    second,
    rows,
    selfRepeat,
    pressureReview: routine >= 0 && pressure - routine >= 4,
    invalid: [first.band, second.band].includes('Check path'),
  };
}
export type Analysis = ReturnType<typeof analyzePacket>;
export type Comparison = Analysis['rows'][number];
function table(rows: Comparison[], outcome: boolean) {
  const counts = [0, 0, 0, 0];
  const people = new Set<number>();
  const ok = outcome ? eligible : classifiable;
  const yes = outcome ? (x: Decision) => x === 'S' : eligible;
  for (const row of rows)
    for (const { a, b } of row.pairs) {
      if (!ok(a) || !ok(b)) continue;
      people.add(row.code);
      counts[(yes(a) ? 0 : 2) + (yes(b) ? 0 : 1)]++;
    }
  const [a, b, c, d] = counts,
    n = a + b + c + d;
  const chance = (a + b) * (a + c) + (c + d) * (b + d);
  const exact = n ? (a + d) / n : null;
  const kappa = n * n === chance ? null : ((a + d) * n - chance) / (n * n - chance);
  const agreement = (v: number) => (2 * v + b + c ? (2 * v) / (2 * v + b + c) : null);
  return {
    counts,
    n,
    people: people.size,
    exact,
    kappa,
    positive: agreement(a),
    negative: agreement(d),
    review: n >= 60 && people.size >= 12 && exact! >= 0.85 && kappa != null && kappa >= 0.6,
  };
}
export function agreement(rows: Comparison[]) {
  const qualification = table(rows, false),
    outcome = table(rows, true);
  const pairs = rows.flatMap((r) => r.pairs);
  const marks = pairs.flatMap((e) => [e.a, e.b]);
  const coverage = pairs.length ? qualification.n / pairs.length : null;
  const count = (c: Decision) => marks.filter((x) => x === c).length;
  return {
    qualification,
    outcome,
    total: pairs.length,
    coverage,
    incomplete: count('I'),
    wrong: count('X'),
    missed: count('M'),
    hidden: count('V'),
    review: qualification.review && outcome.review && coverage != null && coverage >= 0.8,
  };
}
export function summarize(rows: Comparison[]) {
  const stat = (f: (r: Comparison) => number | null) => summary(perPlayer(rows, f));
  const bias = stat((r) => r.error),
    mae = stat((r) => r.absolute);
  const mse = stat((r) => (r.error == null ? null : r.error ** 2)).avg;
  return {
    bias,
    mae,
    rmse: mse == null ? null : Math.sqrt(mse),
    reported: stat((r) => (r.error == null ? null : r.self)),
    observed: stat((r) => (r.error == null ? null : r.a.rate)),
    observerB: stat((r) => r.bError),
    partial: stat((r) => r.anyError),
    court: stat((r) => r.courtRepeat),
    below: bias.sd == null ? null : bias.avg! - 1.96 * bias.sd,
    above: bias.sd == null ? null : bias.avg! + 1.96 * bias.sd,
    paired: rows.filter((r) => r.error != null).length,
    short: rows.filter((r) => r.a.n > 0 && r.a.n < 10).length,
    none: rows.filter((r) => !r.pending && !r.a.n).length,
    pending: rows.filter((r) => r.pending).length,
    full: rows.filter((r) => r.a.n === 10).length,
    unknown: rows.filter((r) => r.x === -1).length,
    lost: rows.filter((r) => r.x === -2).length,
    unasked: rows.filter((r) => r.x === undefined && !['Pending', 'Missed', 'Check path'].includes(r.band))
      .length,
  };
}
export function overview(people: Analysis[]) {
  const rows = people.flatMap((p) => p.rows),
    stats = summarize(rows),
    match = agreement(rows);
  const repeats = summary(values(people.map((p) => mean(values(p.selfRepeat)))));
  const flags = people.filter((p) => p.invalid).length;
  const review = match.review && !stats.pending && !flags;
  const evidence = items.map((item, i) => {
    const counts = values(people.map((p) => p.first.counts.get(i) ?? null));
    const lost = counts.filter((n) => n === -2).length;
    const unsure = counts.filter((n) => n === -1).length;
    const assigned = rows.filter((r) => r.index === i);
    return {
      item,
      asked: counts.length - lost,
      lost,
      unsure,
      unasked: people.filter(
        (p) => !['Pending', 'Missed', 'Check path'].includes(p.first.band) && !p.first.counts.has(i)
      ).length,
      repeat: summary(values(people.map((p) => p.selfRepeat[i]))),
      stats: summarize(assigned),
      assigned: assigned.length,
    };
  });
  return {
    rows,
    enrolled: people.length,
    returned: people.filter(
      ({ p, rows }) =>
        p.repeat &&
        !['ABS', 'OFF'].includes(p.repeat) &&
        rows.some(
          (r) =>
            !r.two.pending && [r.two.a.state, r.two.b.state].some((x) => ['PLAY', 'CUT', 'NONE'].includes(x))
        )
    ).length,
    stats,
    match,
    repeats,
    review,
    flags,
    evidence,
    sem: repeats.sd == null ? null : repeats.sd / Math.SQRT2,
    mdc: repeats.sd == null ? null : 1.96 * repeats.sd,
    courtSem: stats.court.sd == null ? null : stats.court.sd / Math.SQRT2,
  };
}
export type Overview = ReturnType<typeof overview>;

// Only a fixed set of cohort-level estimates leaves this screen. Do not
// export codes, dates, bands, strata or small and complementary groups.
export function pooledCsv(r: Overview) {
  if (r.stats.bias.n < 5 || r.stats.pending || r.flags) return null;
  const label = r.review ? 'REVIEW ONLY' : 'HOLD';
  const s = r.stats;
  const rows = [
    ['PULSE V4 pilot', 'Interpretation', 'Players', 'Mean', 'SD', 'Low 95%', 'High 95%'],
    ...(
      [
        ['Self percent', s.reported],
        ['Observed A percent', s.observed],
        ['Bias pp', s.bias],
        ['MAE pp', s.mae],
      ] as const
    ).map(([name, x]) => [name, label, x.n, x.avg, x.sd, x.low, x.high]),
    ['RMSE pp', label, s.bias.n, s.rmse, null, null, null],
  ];
  return rows
    .map((row) =>
      row
        .map((value) => (value == null ? '' : typeof value === 'number' ? Number(value.toFixed(3)) : value))
        .join(',')
    )
    .join('\r\n');
}
