import { QUESTION_BANK_V4 as bank } from '@/lib/skill/questionBankV4';
import { selectNextV2 } from '@/lib/skill/adaptiveV2';
import { scoreAssessmentV2 } from '@/lib/skill/scoringV2';
import type { Responses } from '@/lib/skill/scoring';
import { COUNT_KEYS } from '@/lib/skill/model';
import crosswalk from '../../../docs/assessment-v4/V4-item-crosswalk.csv?raw';

export type Lane = 'P' | 'A' | 'B';
export type Visit = 1 | 2;
export type Call = 'S' | 'F' | 'X' | 'I' | 'V';
export type Mark = [game: number, rally: number, shot: number, call: Call, us: number, them: number];
export type State = '' | 'PLAY' | 'NONE' | 'OFF' | 'CUT';
export type Row = [state: State, events: Mark[]];
export type Answer = [index: number, count: number];
export type Report = { answers: Answer[]; stopped: boolean };
export type Missing = { missing: 'ABS' | 'OFF' | 'Missed' };
export type Sheet = {
  visit: Visit;
  lane: Lane;
  sealed: boolean;
  connected: boolean;
  saved: boolean;
  until: string | null;
  body: Report | Row[] | Missing | null;
};
export type Packet = {
  code: number;
  context: 'Club' | 'Open' | 'League';
  started: string;
  expires: string;
  focus: number[];
  repeat: 'Changed' | 'Stable' | 'Missed' | 'ABS' | 'OFF' | null;
  sheets: Sheet[];
};
export type Study = { used: number[]; packets: Packet[] };
export const packetName = (code: number) => 'P' + String(code).padStart(2, '0');
export const site = (code: number) => 'ABC'[Math.floor((code - 1) / 8)];
export const sheet = (p: Packet, v: Visit, l: Lane) => p.sheets.find((s) => s.visit === v && s.lane === l);
export const complete = (p: Packet, v: Visit) =>
  (['P', 'A', 'B'] as const).every((l) => sheet(p, v, l)?.sealed);
export const eventId = ([g, r, h]: Mark) => g * 1000000 + r * 1000 + h;
export const describeId = (m: Mark) => m.slice(0, 3).join('.');
export const calls: Record<Call | 'M', string> = {
  S: 'Success',
  F: 'Failure',
  X: 'Wrong cue',
  I: 'Incomplete three',
  V: 'Cannot judge',
  M: 'Missed',
};
export const emptyRows = (): Row[] => Array.from({ length: 4 }, () => ['', []]);

// The pinned crosswalk has one CSV record per line. Reuse the printed criteria.
const records = crosswalk
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) =>
    [...line.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)].map((m) =>
      m[1].replace(/^"|"$/g, '').replace(/""/g, '"')
    )
  );
export const items = bank.map((q, i) => {
  const fields = records[i];
  if (q.order !== i || q.itemKey !== fields[1] || q.text !== fields[13] || q.situation !== fields[12])
    throw new Error('The V4 pilot requires the frozen question bank.');
  return {
    ...q,
    code: fields[0],
    skill: fields[3],
    unit: fields[8],
    cue: fields[16],
    successRule: fields[17],
    edge: fields[18],
    scoreCue: /big point|close point|close score|game point/i.test(q.situation),
  };
});
export function rotation(code: number) {
  const n = code - 1;
  return [
    'SV0',
    'RT0',
    ['TD0', 'DK0', 'RS0', 'PO0'][n % 4],
    ['SV1', 'SV3', 'FH1', 'RT2', 'CT2', 'DR3', 'PO2', 'DK3'][n % 8],
  ].map((key) => items.findIndex((q) => q.code === key));
}
export function nextItem(answers: Answer[]) {
  const key = selectKey(answers);
  return items.find((q) => q.itemKey === key);
}
function responses(answers: Answer[]) {
  const out: Responses = {};
  for (const [i, n] of answers) out[items[i].itemKey] = n === -1 ? 'not_sure' : COUNT_KEYS[n];
  return out;
}
function selectKey(answers: Answer[]) {
  return selectNextV2(bank, responses(answers));
}
export function readReport(body: Sheet['body']) {
  const counts = new Map<number, number>();
  if (!body || Array.isArray(body) || 'missing' in body)
    return { counts, band: body ? 'Missed' : 'Pending', valid: false };
  const { answers, stopped } = body;
  // Reject a forged or out-of-version adaptive tail. The database checks the fixed prefix.
  const invalid = () => ({ counts: new Map<number, number>(), band: 'Check path', valid: false });
  for (let i = 0; i < answers.length; i++) {
    const [id, n] = answers[i];
    if (!items[id] || (i < 32 ? id !== i : selectKey(answers.slice(0, i)) !== items[id].itemKey))
      return invalid();
    counts.set(id, n);
  }
  if (stopped) {
    const shown = nextItem(answers);
    if (shown) counts.set(shown.order, -2);
    return { counts, band: 'Stopped', valid: false };
  }
  if (selectKey(answers) !== null) return invalid();
  const snapshot = scoreAssessmentV2(bank, responses(answers));
  return {
    counts,
    band: snapshot.meta.evidence?.sufficient ? snapshot.displayBand : 'No score',
    valid: true,
  };
}

// The study uses side-out games to 11, win by two. Coaches still judge
// who was serving and may explicitly exclude a non-qualifying candidate.
export function scoreMatches(index: number, us: number, them: number) {
  const q = items[index];
  if (!q.scoreCue) return true;
  const high = Math.max(us, them),
    gap = Math.abs(us - them);
  if (high >= 11 && gap >= 2) return false;
  const gamePoint = high >= 10 && gap >= 1;
  const close = Math.min(us, them) >= 8 && gap <= 2;
  if (q.code === 'SV3') return gamePoint && us > them;
  return close || (!/close/i.test(q.situation) && gamePoint);
}
