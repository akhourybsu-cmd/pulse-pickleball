import { SUBSKILL_LABELS } from './model';
import type { ScoringSnapshot } from './scoring';
import assessmentPublic from './assessmentPublic.json';
import { shareFile, publicAppUrl } from '@/lib/share';

export { downloadFile as downloadAssessmentCard } from '@/lib/share';

export type AssessmentCardFormat = 'square' | 'portrait';
export const ASSESSMENT_CARD_SIZE = { square: { width: 1080, height: 1080 }, portrait: { width: 1080, height: 1350 } };
export const ASSESSMENT_CARD_EXPORT_SCALE = 2;
export const ASSESSMENT_LINK = publicAppUrl(assessmentPublic.path);

export function assessmentCaption(snapshot: ScoringSnapshot) {
  return `My PULSE self-assessed level is ${snapshot.estimatedLevelDisplay.toFixed(1)} · ${snapshot.displayBand}. It’s a provisional snapshot of my doubles game. Find yours at ${ASSESSMENT_LINK}`;
}

/** Explicit allowlist: an exported card never contains answers or private diagnostics. */
export function assessmentShareSummary(snapshot: ScoringSnapshot, completedAt?: string | null) {
  const date = completedAt ? new Date(completedAt) : null;
  return {
    level: snapshot.estimatedLevelDisplay.toFixed(1),
    band: snapshot.displayBand,
    date: date && Number.isFinite(date.getTime()) ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null,
    strengths: snapshot.strengths.filter(strength => snapshot.subskills.some(skill => skill.subskill === strength.subskill && !skill.insufficientEvidence)).slice(0, 3).map(strength => SUBSKILL_LABELS[strength.subskill]),
  };
}

export function assessmentCardName(name: string) {
  const printable = Array.from(name).filter(character => character.codePointAt(0)! >= 32 && character.codePointAt(0) !== 127).join('');
  return Array.from(printable.trim()).slice(0, 40).join('');
}

/** The preview SVG is also the export source: no remote images, fonts or uploads. */
export async function renderAssessmentCard(svg: SVGSVGElement, format: AssessmentCardFormat): Promise<File> {
  const { width, height } = ASSESSMENT_CARD_SIZE[format];
  const source = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => { image.onload = null; image.onerror = null; reject(new Error('Card image preparation timed out')); }, 10_000);
      image.onload = () => { clearTimeout(timeout); resolve(); };
      image.onerror = () => { clearTimeout(timeout); reject(new Error('Card image could not load')); };
      image.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width * ASSESSMENT_CARD_EXPORT_SCALE;
    canvas.height = height * ASSESSMENT_CARD_EXPORT_SCALE;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image export is unavailable');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Card export timed out')), 10_000);
      canvas.toBlob(value => {
        clearTimeout(timeout);
        if (value) resolve(value);
        else reject(new Error('Card image could not be created'));
      }, 'image/png');
    });
    return new File([blob], `pulse-self-assessment-${format}.png`, { type: 'image/png' });
  } finally { URL.revokeObjectURL(url); }
}

/** Called with a prepared file directly from the click, retaining native user activation. */
export async function shareAssessmentCard(file: File, caption: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  return shareFile(file, { title: 'My PULSE self-assessment', text: caption });
}
