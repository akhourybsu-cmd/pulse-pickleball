import { describe, it, expect } from 'vitest';
import {
  items,
  scoreMatches,
  nextItem,
  rotation,
  readReport,
  type Answer,
  type Mark,
  type Packet,
  type Row,
  type Sheet,
  type Visit,
} from '@/lib/pilot/model';
import { analyzePacket, overview, agreement, pooledCsv } from '@/lib/pilot/analysis';
import { QUESTION_BANK_V4 } from '@/lib/skill/questionBankV4';

function run(n: number) {
  const a: Answer[] = [];
  for (let q = nextItem(a); q; q = nextItem(a)) a.push([q.order, n]);
  return { answers: a, stopped: false };
}
function makeRows(s: string[]): Row[] {
  return Array.from({ length: 4 }, (_, i) => {
    const marks = Array.from(s[i] ?? '')
      .map((c, j) => [1, j + 1, 1, c, 0, 0] as Mark)
      .filter((x) => String(x[3]) !== '-');
    return [marks.length ? 'PLAY' : 'NONE', marks];
  });
}
const eight = run(8);
function packet(code: number, a: string[], b: string[], a2: string[] = [], b2: string[] = []): Packet {
  const sheets: Sheet[] = [];
  for (const v of [1, 2] as Visit[])
    for (const lane of ['P', 'A', 'B'] as const) {
      const raw = lane === 'A' ? (v === 1 ? a : a2) : v === 1 ? b : b2;
      sheets.push({
        visit: v,
        lane,
        body: lane === 'P' ? eight : makeRows(raw),
        until: null,
        sealed: true,
        saved: true,
        connected: false,
      });
    }
  return { started: '', expires: '', repeat: 'Stable', context: 'Club', code, sheets, focus: rotation(code) };
}
describe('V4 field study', () => {
  it('keeps all 64 court rules tied to the original bank and four unique assignments per packet', () => {
    expect(items).toHaveLength(64);
    for (const [i, q] of items.entries()) {
      expect(q.text).toBe(QUESTION_BANK_V4[i].text);
      expect(q.unit).toBe(q.observation?.unit);
      for (const field of [q.cue, q.edge, q.successRule]) expect(field.length).toBeGreaterThan(6);
    }
    expect(items.filter((q) => q.unit === 'rally').map((q) => q.order)).toEqual([6, 18, 19, 26, 54, 57]);
    for (let code = 1; code <= 24; code++) {
      const ids = rotation(code);
      expect(new Set(ids).size).toBe(4);
      expect(ids).not.toContain(-1);
    }
  });
  it('keeps unsure, stop, genuine zero and an invalid path separate', () => {
    const unsure = readReport(run(-1));
    expect(unsure.band).toBe('No score');
    expect(unsure.counts.size).toBe(16);
    expect(readReport({ ...eight, stopped: true }).valid).toBe(false);
    expect(readReport(run(0)).counts.get(0)).toBe(0);
    expect(readReport({ answers: eight.answers.slice(0, 36), stopped: false }).band).toBe('Check path');
  });
  it('joins by full ID without shifting, preserves misses, excludes unrateable calls from kappa', () => {
    const p = analyzePacket(packet(1, ['SSSFFIV-X'], ['SSFSFI-VF']));
    const r = p.rows[0];
    expect(r.one.pairs.map((x) => x.a + x.b)).toEqual(['SS', 'SS', 'SF', 'FS', 'FF', 'II', 'VM', 'MV', 'XF']);
    expect(r.a.n).toBe(5);
    expect(r.error).toBeNull();
    expect(r.anyError).toBe(20);
    const match = agreement([r]);
    expect(match.qualification.counts).toEqual([5, 0, 1, 1]);
    expect(match.outcome.counts).toEqual([2, 1, 1, 1]);
    expect(match.outcome.kappa).toBeCloseTo(1 / 6);
    expect(match.review).toBe(false);
  });
  it('takes first ten A successes and B independently across visits, with Wilson limits and equal player weight', () => {
    const first = analyzePacket(
      packet(1, ['SSFFSS', 'FFFFFFFFFF'], ['SFFSSS'], ['SSFFFFSSSS'], ['SSSSSSSSSS'])
    );
    const other = analyzePacket(packet(2, ['SSSSSSSSSS'], ['FFFFFFFFFF']));
    expect(first.rows[0].a).toMatchObject({ n: 10, total: 16, k: 6, rate: 60 });
    expect(first.rows[0].a.lo).toBeCloseTo(31.27);
    expect(first.rows[0].a.hi).toBeCloseTo(83.18);
    expect(first.rows[0].bError).toBe(0);
    const report = overview([first, other]);
    expect(report.stats.bias.avg).toBe(15);
    expect(report.stats.mae.avg).toBe(35);
    expect(report.stats.paired).toBe(3);
    expect(report.stats.rmse).toBeCloseTo(Math.sqrt(1900));
    expect(report.stats.court.n).toBe(1);
    expect(report.sem).toBe(0);
    expect(report.review).toBe(false);
  });
  it('holds pending, sparse and one-category evidence, and excludes changed retakes', () => {
    const p = packet(1, ['SSSSSSSSSS'], ['SSSSSSSSSS']);
    p.repeat = 'Changed';
    let result = overview([analyzePacket(p)]);
    expect(result.match.outcome.kappa).toBeNull();
    expect(result.sem).toBeNull();
    expect(result.repeats.n).toBe(0);
    p.sheets[5].sealed = false;
    result = overview([analyzePacket(p)]);
    expect(result.stats.pending).toBe(4);
    expect(result.stats.paired).toBe(0);
    expect(result.stats.bias.avg).toBeNull();
    expect(result.match.total).toBe(0);
  });
  it('permits review only after both agreement checks meet the field thresholds', () => {
    const full = Array.from({ length: 12 }, (_, i) =>
      analyzePacket(packet(i + 1, ['SSSFFXXSSS'], ['SSSFFXXSSS']))
    );
    expect(overview(full).review).toBe(true);
    expect(overview(full.slice(1)).review).toBe(false);
  });
});

it('requires a qualifying score for explicit pressure cues only', () => {
  expect(scoreMatches(48, 9, 9)).toBe(false);
  expect(scoreMatches(48, 10, 7)).toBe(true);
  expect(scoreMatches(48, 9, 10)).toBe(false);
  expect(scoreMatches(48, 10, 10)).toBe(false);
  expect(scoreMatches(49, 10, 7)).toBe(false);
  expect(scoreMatches(54, 9, 8)).toBe(true);
  expect(scoreMatches(58, 10, 2)).toBe(true);
  expect(scoreMatches(58, 11, 9)).toBe(false);
  expect(scoreMatches(62, 0, 0)).toBe(true);
  expect(items.filter((i) => i.scoreCue).map((i) => i.order)).toEqual([
    48, 49, 50, 51, 53, 54, 55, 56, 57, 58, 59, 61, 63,
  ]);
});
it('records an interrupted baseline without entering a zero or making it unasked', () => {
  const p = packet(1, ['SSSSSSSSSS'], ['SSSSSSSSSS']);
  p.sheets[0].body = { answers: [[0, 0]], stopped: true };
  const r = overview([analyzePacket(p)]);
  expect(r.evidence[1]).toMatchObject({ lost: 1, asked: 0, unsure: 0, unasked: 0 });
  expect(r.evidence[2].unasked).toBe(1);
  expect(r.stats.paired).toBe(0);
});
it('exports only cohort means and spreads after five contributors and resolved visits', () => {
  const people = Array.from({ length: 5 }, (_, i) =>
    analyzePacket(packet(i + 1, ['SSSFFFFSSF'], ['SSSFFFFSSF']))
  );
  expect(pooledCsv(overview(people.slice(0, 4)))).toBeNull();
  const text = pooledCsv(overview(people));
  expect(text).toContain('Bias pp,HOLD,5,30');
  expect(text).not.toMatch(/P0|SV0|Club|Intermediate/);
  const pending = packet(6, [], []);
  pending.sheets[5].sealed = false;
  expect(pooledCsv(overview([...people, analyzePacket(pending)]))).toBeNull();
});
