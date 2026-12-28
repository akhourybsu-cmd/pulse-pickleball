import { DIMENSIONS, ESSENTIAL_SUBSKILLS, validResponse, type AssessmentItem } from './model.ts';
import { scoreAssessmentV2 } from './scoringV2.ts';
import type { Responses } from './scoring.ts';

const ADAPTIVE_CONFIG_V2 = { minItems: 32, maxItems: 44, essentialEvidenceTarget: 2 };

// A ceiling of 44 left four skills without a hard situation, even with
// perfect answers. V4 can ask one challenge per skill after the two basics.
const ADAPTIVE_CONFIG_V4 = { ...ADAPTIVE_CONFIG_V2, minItems: 37, maxItems: 48 };
export const adaptiveConfig = (version: number) => version === 4 ? ADAPTIVE_CONFIG_V4 : ADAPTIVE_CONFIG_V2;

export function selectNextV2(bank: readonly AssessmentItem[], responses: Responses, config = adaptiveConfig(bank[0]?.version)): string | null {
  const items = bank.filter(i => i.active);
  const answered = items.filter(i => validResponse(i.version, responses[i.itemKey]));
  if (answered.length >= config.maxItems) return null;
  const unasked = items.filter(i => !answered.includes(i));
  const foundation = unasked.find(i => i.phase === 'foundation');
  if (foundation) return foundation.itemKey;
  const snapshot = scoreAssessmentV2(bank, responses);
  // No game evidence in any foundation: offer review/practice guidance now
  // rather than asking another 28 increasingly difficult unknown situations.
  if (snapshot.meta.scoredCount === 0) return null;
  // V3 and later always probe the common decision gaps, using the normal prerequisite
  // chain. These replace redundant probes within the question limit.
  const version = items[0]?.version;
  if (version === 4) {
    // Ask a second concrete question for every skill before probing harder
    // shots. A single easy answer caps that skill at its foundation anchor.
    const second = unasked.find(i => i.itemKey.endsWith('_1'));
    if (second) return second.itemKey;
  }
  if (version >= 3) {
    for (const probe of ['return_2', 'counters_2', 'drive_3']) {
      const key = `v${version}_${probe}`;
      const item = unasked.find(i => i.itemKey === key);
      if (!item) continue;
      const prerequisite = item.prerequisite?.itemKey;
      if (prerequisite && !Object.prototype.hasOwnProperty.call(responses, prerequisite)) return prerequisite;
      return item.itemKey;
    }
  }
  const measures = snapshot.meta.evidence!.dimensions;
  // Every completed flow probes all four dimensions. Unknown evidence may still
  // end at the cap; completion validation then offers answer review, not a rating.
  const challenged = new Set(answered.filter(i => i.anchorLevel >= 4 && responses[i.itemKey] !== 'not_sure').map(i => i.subskill));
  const needsProbe = (i: AssessmentItem) => i.anchorLevel >= 4 &&
    (version < 4 || !challenged.has(i.subskill)) &&
    snapshot.subskills.some(s => s.subskill === i.subskill && s.evidenceCount >= 2 && s.rawLevel >= 3.8);
  const needsChallenge = unasked.some(needsProbe);
  if (answered.length >= config.minItems && snapshot.meta.evidence!.sufficient && measures.every(d => d.scored >= 2) && !needsChallenge) return null;
  const candidates = unasked.filter(i => !i.prerequisite?.itemKey || Object.prototype.hasOwnProperty.call(responses, i.prerequisite.itemKey));
  const score = (i: AssessmentItem) => {
    const skill = snapshot.subskills.find(s => s.subskill === i.subskill)!;
    const measure = measures.find(d => d.dimension === i.dimension)!;
    const essential = ESSENTIAL_SUBSKILLS.includes(i.subskill);
    const dimensionGap = DIMENSIONS.some(d => measures.find(m => m.dimension === d)!.scored < 2);
    return (essential && skill.evidenceCount < 2 ? 80 : 0)
      + (skill.evidenceCount < 2 ? 20 : 0)
      + (version === 4 && needsProbe(i) ? 18 : 0)
      + (dimensionGap && measure.scored < 2 ? 35 : 0)
      + (snapshot.contradictions.some(c => c.group === i.subskill) ? 12 : 0)
      + (skill.rawLevel >= 3.8 && i.dimension === 'pressure' ? 10 : 0)
      + 8 - Math.abs(i.anchorLevel - (skill.rawLevel + 0.5)) * 4;
  };
  candidates.sort((a, b) => score(b) - score(a) || a.order - b.order);
  return candidates[0]?.itemKey ?? null;
}
