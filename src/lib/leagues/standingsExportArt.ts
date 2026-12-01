import { PULSE_WORDMARK } from '../pulseWordmark';

export const STANDINGS_IMAGE_FORMATS = {
  portrait: { width: 1080, height: 1350, maxRows: 20 },
  square: { width: 1080, height: 1080, maxRows: 15 },
} as const;

export const STANDINGS_IMAGE_MAX_COLUMNS = 6;

export type StandingsImageFormat = keyof typeof STANDINGS_IMAGE_FORMATS;

export interface StandingsImageColumn {
  id: string;
  label: string;
}

export interface StandingsImageRow {
  rank: number;
  name: string;
  values: Readonly<Record<string, string | number>>;
}

export interface StandingsImageOptions {
  format: StandingsImageFormat;
  leagueName: string;
  seasonName?: string;
  weekLabel?: string;
  title?: string;
  entrantLabel?: 'players' | 'teams';
  totalParticipants?: number;
  columns: readonly StandingsImageColumn[];
  rows: readonly StandingsImageRow[];
}

const PALETTE = {
  ink: '#171A20',
  slate: '#2A2E37',
  gold: '#F4BC53',
  goldLight: '#FFDE83',
  goldInk: '#69420D',
  cream: '#F4F1E9',
  creamMuted: '#D6D0C5',
  alternate: '#EBE7DD',
  leader: '#F9E8BC',
  rule: '#D8D0C2',
} as const;

const TYPE = 'Manrope, Arial, sans-serif';
const DISPLAY = 'Sora, Arial, sans-serif';
const GUTTER = 56;

const LAYOUT = {
  portrait: { top: 43, headlineSize: 90, wrappedSize: 68, bandHeight: 80 },
  square: { top: 35, headlineSize: 82, wrappedSize: 64, bandHeight: 73 },
} as const;

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const right = x + width;
  const bottom = y + height;
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(right, y, right, bottom, radius);
  ctx.arcTo(right, bottom, x, bottom, radius);
  ctx.arcTo(x, bottom, x, y, radius);
  ctx.arcTo(x, y, right, y, radius);
  ctx.closePath();
}

type TextStyle = {
  color: string;
  size: number;
  minSize?: number;
  weight?: number;
  align?: CanvasTextAlign;
  family?: string;
};

function drawText(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, maxWidth: number, style: TextStyle) {
  const { color, weight = 400, align = 'left', family = TYPE } = style;
  let size = style.size;
  let text = value.replace(/\s+/gu, ' ').trim();
  ctx.font = `${weight} ${size}px ${family}`;
  const measuredWidth = ctx.measureText(text).width;
  if (measuredWidth > maxWidth && style.minSize) {
    size = Math.max(style.minSize, Math.floor(size * maxWidth / measuredWidth));
    ctx.font = `${weight} ${size}px ${family}`;
  }
  if (ctx.measureText(text).width > maxWidth) {
    const characters = Array.from(text);
    let low = 0;
    let high = characters.length;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (ctx.measureText(`${characters.slice(0, middle).join('').trimEnd()}…`).width <= maxWidth) low = middle;
      else high = middle - 1;
    }
    text = `${characters.slice(0, low).join('').trimEnd()}…`;
  }
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function drawRule(ctx: CanvasRenderingContext2D, x: number, y: number, endX: number, endY: number, color: string, lineWidth = 1) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function drawCourt(ctx: CanvasRenderingContext2D, width: number) {
  ctx.save();
  ctx.translate(width - 45, 117);
  ctx.rotate(-0.26);
  const line = '#F4F1E92A';
  ctx.lineWidth = 2;
  ctx.strokeStyle = line;
  ctx.strokeRect(-360, -106, 418, 212);
  drawRule(ctx, -360, 0, 58, 0, line, 2);
  drawRule(ctx, -213, -106, -213, 106, line, 2);
  drawRule(ctx, -151, -106, -151, 106, '#F4BC5355', 3);
  drawRule(ctx, -89, -106, -89, 106, line, 2);
  ctx.restore();
}

/** Pick a balanced two-line break when shrinking the entire name would make the headline small. */
function drawLeagueName(ctx: CanvasRenderingContext2D, name: string, width: number, layout: typeof LAYOUT[StandingsImageFormat]) {
  const value = name.replace(/\s+/gu, ' ').trim() || 'League';
  const words = value.split(' ');
  ctx.font = `700 ${layout.headlineSize}px ${DISPLAY}`;
  const singleLineSize = Math.floor(layout.headlineSize * Math.min(1, width / ctx.measureText(value).width));

  let size = singleLineSize;
  let lines = [value];
  if (singleLineSize < layout.headlineSize - 13 && words.length > 1) {
    ctx.font = `700 ${layout.wrappedSize}px ${DISPLAY}`;
    let longest = Infinity;
    for (let index = 1; index < words.length; index++) {
      const first = words.slice(0, index).join(' ');
      const second = words.slice(index).join(' ');
      const widest = Math.max(ctx.measureText(first).width, ctx.measureText(second).width);
      if (widest < longest) {
        lines = [first, second];
        longest = widest;
      }
    }
    size = Math.floor(layout.wrappedSize * Math.min(1, width / longest));
  }

  size = Math.max(44, size);
  const lineHeight = Math.ceil(size * 1.04);
  lines.forEach((line, index) => {
    drawText(ctx, line, GUTTER, layout.top + lineHeight * (index + 0.5), width, {
      color: PALETTE.cream, size, minSize: size, weight: 700, family: DISPLAY,
    });
  });
  return layout.top + lines.length * lineHeight;
}

function drawWeekBand(ctx: CanvasRenderingContext2D, y: number, width: number, height: number, period: string, title: string, details: string) {
  const split = GUTTER + 614;
  const right = GUTTER + width;
  ctx.save();
  roundedRect(ctx, GUTTER, y, width, height, 14);
  ctx.clip();
  ctx.fillStyle = PALETTE.slate;
  ctx.fillRect(GUTTER, y, width, height);

  const gold = ctx.createLinearGradient(GUTTER, y, split, y + height);
  gold.addColorStop(0, PALETTE.goldLight);
  gold.addColorStop(0.7, PALETTE.gold);
  gold.addColorStop(1, '#DF912B');
  ctx.fillStyle = gold;
  ctx.beginPath();
  ctx.moveTo(GUTTER, y);
  ctx.lineTo(split, y);
  ctx.lineTo(split - 46, y + height);
  ctx.lineTo(GUTTER, y + height);
  ctx.closePath();
  ctx.fill();

  drawRule(ctx, split + 8, y, split - 38, y + height, '#F4BC5380', 3);
  drawRule(ctx, split + 18, y, split - 28, y + height, '#F4BC5345', 2);
  drawText(ctx, period, GUTTER + 26, y + height / 2, split - GUTTER - 80, {
    color: PALETTE.ink, size: 63, minSize: 31, weight: 700, family: DISPLAY,
  });
  drawText(ctx, title, right - 21, y + (details ? height * 0.35 : height / 2), 294, {
    color: PALETTE.cream, size: 25, minSize: 19, weight: 700, align: 'right', family: DISPLAY,
  });
  if (details) {
    drawText(ctx, details, right - 21, y + height * 0.7, 303, {
      color: PALETTE.creamMuted, size: 19, minSize: 16, align: 'right',
    });
  }
  ctx.restore();
}

function drawPoweredBy(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const [left, top, markWidth] = PULSE_WORDMARK.compactViewBox;
  const { letters, waveform } = PULSE_WORDMARK;
  const logoWidth = 180;
  const scale = logoWidth / markWidth;
  const logoTop = height - 82;
  const label = 'Powered by';
  ctx.font = `700 27px ${TYPE}`;
  const labelWidth = ctx.measureText(label).width;
  const x = (width - labelWidth - 14 - logoWidth) / 2;
  drawText(ctx, label, x, logoTop + (181 - top) * scale, labelWidth + 2, {
    color: PALETTE.creamMuted, size: 27, weight: 700,
  });

  ctx.save();
  ctx.translate(x + labelWidth + 14, logoTop);
  ctx.scale(scale, scale);
  ctx.translate(-left, -top);
  ctx.fillStyle = PALETTE.cream;
  ctx.save();
  ctx.translate(letters.x, letters.y);
  ctx.fill(new Path2D(letters.path));
  ctx.restore();

  ctx.lineWidth = waveform.strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = PALETTE.cream;
  ctx.stroke(new Path2D(waveform.leadIn));
  ctx.stroke(new Path2D(waveform.leadOut));
  ctx.strokeStyle = waveform.beatColor;
  ctx.stroke(new Path2D(waveform.beat));
  ctx.restore();
}

function drawColumnLabel(ctx: CanvasRenderingContext2D, label: string, x: number, y: number, maxWidth: number) {
  const style = { color: PALETTE.cream, size: 22, minSize: 18, weight: 700, align: 'center' as const };
  ctx.font = `700 22px ${TYPE}`;
  const words = label.trim().split(/\s+/u);
  if (words.length < 2 || ctx.measureText(label).width <= maxWidth) {
    drawText(ctx, label, x, y, maxWidth, style);
    return;
  }

  const split = Math.ceil(words.length / 2);
  drawText(ctx, words.slice(0, split).join(' '), x, y - 11, maxWidth, { ...style, size: 20 });
  drawText(ctx, words.slice(split).join(' '), x, y + 11, maxWidth, { ...style, size: 20 });
}

/** Draw the same branded composition into both the preview and the PNG export. */
export function renderLeagueStandingsImage(canvas: HTMLCanvasElement, options: StandingsImageOptions) {
  const { width, height, maxRows } = STANDINGS_IMAGE_FORMATS[options.format];
  const layout = LAYOUT[options.format];
  const rows = options.rows.slice(0, maxRows);
  const columns = options.columns.slice(0, STANDINGS_IMAGE_MAX_COLUMNS);
  const totalRows = Math.max(options.rows.length, options.totalParticipants ?? 0);
  const entrantLabel = options.entrantLabel ?? 'players';
  const entrantHeading = entrantLabel === 'teams' ? 'Team' : 'Player';
  const title = options.title?.trim() || 'Standings';
  const weekLabel = options.weekLabel?.trim().toUpperCase() || 'WEEKLY RESULTS';
  const unit = totalRows === 1 ? entrantHeading.toLowerCase() : entrantLabel;
  const count = totalRows > rows.length ? `Top ${rows.length} of ${totalRows}` : `${totalRows} ${unit}`;
  const details = [options.seasonName?.trim(), count].filter(Boolean).join(' · ');
  const right = width - GUTTER;

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas drawing is unavailable');

  const background = ctx.createLinearGradient(0, 0, width, height);
  background.addColorStop(0, PALETTE.ink);
  background.addColorStop(0.46, '#232832');
  background.addColorStop(1, PALETTE.ink);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  const spotlight = ctx.createRadialGradient(width - 45, 0, 0, width - 45, 0, 620);
  spotlight.addColorStop(0, '#CE8B3B68');
  spotlight.addColorStop(1, '#CE8B3B00');
  ctx.fillStyle = spotlight;
  ctx.fillRect(0, 0, width, 620);
  const trim = ctx.createLinearGradient(0, 0, width, 0);
  trim.addColorStop(0, PALETTE.goldLight);
  trim.addColorStop(0.5, PALETTE.gold);
  trim.addColorStop(1, '#AC6428');
  ctx.fillStyle = trim;
  ctx.fillRect(0, 0, width, 7);
  drawCourt(ctx, width);

  const tableWidth = right - GUTTER;
  const titleBottom = drawLeagueName(ctx, options.leagueName, tableWidth, layout);
  const bandY = titleBottom + 15;
  drawWeekBand(ctx, bandY, tableWidth, layout.bandHeight, weekLabel, title, details);

  const headerHeight = 48;
  const footerRuleY = height - 98;
  const tableTop = bandY + layout.bandHeight + 18;
  const rowSpace = footerRuleY - 19 - tableTop - headerHeight;
  const rowHeight = Math.min(rows.length <= 4 ? 190 : 115, Math.floor(rowSpace / Math.max(rows.length, 1)));
  const tableY = tableTop + (rows.length && rows.length <= 4 ? Math.floor((rowSpace - rowHeight * rows.length) * 0.22) : 0);
  const bodyY = tableY + headerHeight;
  const emptyHeight = 136;
  const tableHeight = headerHeight + (rows.length ? rowHeight * rows.length : emptyHeight);
  const rankX = GUTTER + 48;
  const nameX = GUTTER + 98;
  const columnRight = right - 18;
  const columnStart = Math.max(447, columnRight - columns.length * 146);
  const columnWidth = (columnRight - columnStart) / Math.max(columns.length, 1);
  const columnX = (index: number) => columnStart + (index + 0.5) * columnWidth;

  ctx.save();
  roundedRect(ctx, GUTTER, tableY, tableWidth, tableHeight, 23);
  ctx.clip();
  ctx.fillStyle = PALETTE.cream;
  ctx.fillRect(GUTTER, tableY, tableWidth, tableHeight);
  ctx.fillStyle = '#303540';
  ctx.fillRect(GUTTER, tableY, tableWidth, headerHeight);

  const headerY = tableY + headerHeight / 2 + 1;
  drawText(ctx, 'Rank', rankX, headerY, 76, { color: PALETTE.goldLight, size: 22, weight: 700, align: 'center' });
  drawText(ctx, entrantHeading, nameX, headerY, 150, { color: PALETTE.cream, size: 22, weight: 700 });
  columns.forEach((column, index) => drawColumnLabel(ctx, column.label, columnX(index), headerY, columnWidth - 12));

  if (!rows.length) {
    drawText(ctx, 'No standings for this week', width / 2, bodyY + emptyHeight / 2, tableWidth - 56, {
      color: PALETTE.ink, size: 32, minSize: 24, weight: 700, align: 'center',
    });
  }

  const valueSize = Math.min(46, Math.floor(rowHeight * 0.72));
  rows.forEach((row, index) => {
    const rowY = bodyY + index * rowHeight;
    const textY = rowY + rowHeight / 2 + 1;
    const leader = row.rank === 1;
    ctx.fillStyle = leader ? PALETTE.leader : index % 2 === 0 ? PALETTE.cream : PALETTE.alternate;
    ctx.fillRect(GUTTER, rowY, tableWidth, rowHeight);
    if (leader) {
      ctx.fillStyle = PALETTE.gold;
      ctx.fillRect(GUTTER, rowY, 6, rowHeight);
      const badgeHeight = Math.min(40, rowHeight - 6);
      roundedRect(ctx, rankX - 24, textY - badgeHeight / 2, 48, badgeHeight, 8);
      ctx.fill();
    }
    if (index > 0) drawRule(ctx, GUTTER + 20, rowY + 0.5, right - 20, rowY + 0.5, PALETTE.rule);

    drawText(ctx, String(row.rank), rankX, textY, 74, {
      color: leader ? PALETTE.goldInk : PALETTE.ink, size: Math.min(valueSize, 30), minSize: 20, weight: 700, align: 'center',
    });
    drawText(ctx, row.name, nameX, textY, columnStart - nameX - 16, {
      color: PALETTE.ink, size: valueSize, minSize: 24, weight: 700,
    });
    columns.forEach((column, columnIndex) => {
      const value = row.values[column.id];
      drawText(ctx, value == null || value === '' ? '—' : String(value), columnX(columnIndex), textY, columnWidth - 14, {
        color: PALETTE.ink, size: valueSize, minSize: 22, weight: 700, align: 'center',
      });
    });
  });
  ctx.restore();

  drawRule(ctx, GUTTER, footerRuleY, right, footerRuleY, '#F4F1E937');
  drawPoweredBy(ctx, width, height);

  return { shownRows: rows.length, totalRows };
}
