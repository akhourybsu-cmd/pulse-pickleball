import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { selectNextV2 } from '../../src/lib/skill/adaptiveV2';
import { selectNextItemKey } from '../../src/lib/skill/adaptive';
import { CURRENT_QUESTION_BANK as bank, assessmentBank } from '../../src/lib/skill/banks';
import { createGuestAssessment } from '../../src/lib/skill/guestAssessment';
import { COUNT_KEYS, RESPONSE_MASTERY, SUBSKILLS, validResponse, type ResponseKey } from '../../src/lib/skill/model';
import { scoreAssessment, type Responses } from '../../src/lib/skill/scoring';
import { computeAuthoritativeResult } from '../../supabase/functions/_shared/skill/complete';
import { computeGuestClaim } from '../../supabase/functions/_shared/skill/claim';

function run(answer: (key: string) => ResponseKey) {
  const responses: Responses = {};
  for (let n = 0; n <= 48; n++) {
    const next = selectNextV2(bank, responses);
    expect(selectNextItemKey(bank, responses)).toBe(next);
    if (!next) return responses;
    expect(responses[next]).toBeUndefined();
    responses[next] = answer(next);
  }
  throw Error('Question budget exceeded');
}
const complete = (responses: Responses) => computeAuthoritativeResult({
  assessmentVersion: 4, responses: Object.entries(responses).map(([item_key, response_key]) => ({ item_key, response_key })),
});

describe('exact counts for the doubles assessment', () => {
  it('pairs all 64 questions with the original court target and the correct counting unit', () => {
    expect(bank).toBe(assessmentBank(4));
    expect(new Set(bank.map(i => i.itemKey)).size).toBe(64);
    for (const skill of SUBSKILLS) expect(bank.filter(i => i.subskill === skill)).toHaveLength(4);
    for (const item of bank) {
      const original = assessmentBank(3).find(i => i.itemKey === item.itemKey.replace(/^v4_/, 'v3_'))!;
      expect(item.situation).toBeTruthy();
      expect(item.text).toMatch(/\?$/);
      expect(item.focus).toBeTruthy();
      expect(item.success).toBe(original.success);
      expect(item.anchorLevel).toBe(original.anchorLevel);
      expect(item.observation?.unit).toBe(original.observation?.unit);
      expect(item.text.includes('all three'), item.itemKey).toBe(item.observation?.contacts === 3);
      if (item.prerequisite) expect(bank.some(i => i.itemKey === item.prerequisite?.itemKey && i.order < item.order)).toBe(true);
    }
    for (const name of ['questionBankV4', 'model', 'banks', 'scoringV2', 'adaptiveV2']) {
      expect(readFileSync('supabase/functions/_shared/skill/' + name + '.ts', 'utf8')).toBe(readFileSync('src/lib/skill/' + name + '.ts', 'utf8'));
    }
  });

  it('records all 11 values exactly, with both endpoints reachable and the same result on every completion path', () => {
    let previous = 0;
    expect(COUNT_KEYS).toHaveLength(11);
    for (const [n, key] of COUNT_KEYS.entries()) {
      expect(RESPONSE_MASTERY[key]).toBe(n / 10);
      const responses = run(() => key);
      expect(Object.keys(responses).length).toBeGreaterThanOrEqual(37);
      const score = scoreAssessment(bank, responses);
      expect(score.meta.evidence).toMatchObject({ skillsCovered: 16, essentialSkillsCovered: 6, sufficient: true });
      expect(score.meta.evidence!.dimensions.every(d => d.successRate === n / 10)).toBe(true);
      expect(score.estimatedLevelRaw).toBeGreaterThanOrEqual(previous);
      if (!n) expect(score.estimatedLevelRaw).toBe(1.5);
      if (n === 10) {
        expect(score.estimatedLevelRaw).toBe(4.5);
        expect(score.subskills.every(s => s.evidenceCount >= 3)).toBe(true);
      }
      previous = score.estimatedLevelRaw;
      const result = complete(responses);
      expect(result.ok && result.snapshot).toEqual(score);
      const claim = computeGuestClaim({ attemptId: createGuestAssessment().id, assessmentVersion: 4, responses });
      expect(claim.ok && claim.snapshot).toEqual(score);
    }
  });

  it('does not give a level for unknown answers or a missing essential skill', () => {
    const empty = run(() => 'not_sure');
    expect(Object.keys(empty)).toHaveLength(16);
    const incomplete = run(key => key.includes('serve') ? 'not_sure' : 'count_7');
    for (const responses of [empty, incomplete]) {
      expect(complete(responses)).toMatchObject({ ok: false, code: 'insufficient_responses' });
      expect(scoreAssessment(bank, responses).meta.evidence?.sufficient).toBe(false);
    }
    expect(scoreAssessment(bank, empty).meta.scoredCount).toBe(0);
    const mixed = run(key => key.includes('backhand') ? 'not_sure' : 'count_7');
    expect(complete(mixed).ok).toBe(true);
    expect(scoreAssessment(bank, mixed).meta.evidence?.skillsCovered).toBe(15);
  });

  it('compares matching targets and treats a four-count difference as worth reviewing', () => {
    const responses: Responses = { v4_serve_1: 'count_3', v4_serve_3: 'count_6' };
    expect(scoreAssessment(bank, responses).contradictions).toHaveLength(0);
    responses.v4_serve_3 = 'count_7';
    expect(scoreAssessment(bank, responses).contradictions).toMatchObject([{ lowItemKey: 'v4_serve_1', highItemKey: 'v4_serve_3' }]);
    expect(scoreAssessment(bank, { v4_dinking_1: 'count_3', v4_dinking_3: 'count_9' }).contradictions).toHaveLength(0);
  });

  it('rejects malformed and cross-version counts', () => {
    for (const bad of ['count_-1', 'count_01', 'count_11', 'count_1.5', 'usually', '7', 'toString']) {
      expect(validResponse(4, bad)).toBe(false);
      expect(computeAuthoritativeResult({ assessmentVersion: 4, responses: [{ item_key: 'v4_serve_0', response_key: bad }] }))
        .toMatchObject({ ok: false, code: 'invalid_response' });
    }
    for (const version of [1, 2, 3]) expect(validResponse(version, 'count_8')).toBe(false);
    expect(complete({ v3_serve_0: 'count_7' })).toMatchObject({ ok: false, code: 'invalid_question_reference' });
  });
});
