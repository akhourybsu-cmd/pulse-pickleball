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
  ink: '#1B1D21',
  slate: '#282C31',
  gold: '#E7B958',
  goldInk: '#744F15',
  cream: '#F4F1E9',
  creamMuted: '#D6D0C5',
  alternate: '#EBE7DD',
  leader: '#F7E9C7',
  rule: '#D8D0C2',
} as const;

const TYPE = 'Arial, sans-serif';
const DISPLAY = 'Sora, Arial, sans-serif';
const GUTTER = 56;

const LAYOUT = {
  portrait: { headlineY: 161, headlineSize: 82, contextY: 228, tableY: 279, footerY: 1300 },
  square: { headlineY: 151, headlineSize: 76, contextY: 208, tableY: 253, footerY: 1034 },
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

function drawPulseMark(ctx: CanvasRenderingContext2D, x: number, y: number) {
  // The app favicon geometry, drawn directly so PNGs never need a remote image.
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(0.48, 0.48);
  roundedRect(ctx, 0, 0, 100, 100, 22);
  ctx.fillStyle = PALETTE.cream;
  ctx.fill();

  const pulse = ctx.createLinearGradient(12, 50, 88, 50);
  pulse.addColorStop(0, PALETTE.ink);
  pulse.addColorStop(0.28, PALETTE.ink);
  pulse.addColorStop(0.39, '#CC9332');
  pulse.addColorStop(0.63, '#CC9332');
  pulse.addColorStop(0.75, PALETTE.ink);
  pulse.addColorStop(1, PALETTE.ink);
  ctx.beginPath();
  ctx.moveTo(12, 50);
  ctx.lineTo(36, 50);
  ctx.lineTo(44, 28);
  ctx.lineTo(58, 72);
  ctx.lineTo(66, 50);
  ctx.lineTo(88, 50);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = pulse;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.restore();
}

function drawCourt(ctx: CanvasRenderingContext2D, width: number) {
  ctx.save();
  ctx.translate(width - 54, 151);
  ctx.rotate(-0.22);
  const line = '#F4F1E91F';
  ctx.lineWidth = 2;
  ctx.strokeStyle = line;
  ctx.strokeRect(-283, -77, 335, 154);
  drawRule(ctx, -283, 0, 52, 0, line, 2);
  drawRule(ctx, -169, -77, -169, 77, line, 2);
  drawRule(ctx, -76, -77, -76, 77, '#E7B9583D', 2);
  drawRule(ctx, 17, -77, 17, 77, line, 2);
  ctx.restore();
}

function drawColumnLabel(ctx: CanvasRenderingContext2D, label: string, x: number, y: number, maxWidth: number) {
  const style = { color: PALETTE.ink, size: 22, minSize: 18, weight: 700, align: 'center' as const };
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
  const weekLabel = options.weekLabel?.trim();
  const context = [options.leagueName.trim(), options.seasonName?.trim()].filter(Boolean).join('  ·  ');
  const right = width - GUTTER;

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas drawing is unavailable');

  const background = ctx.createLinearGradient(0, 0, width, height);
  background.addColorStop(0, PALETTE.ink);
  background.addColorStop(0.55, PALETTE.slate);
  background.addColorStop(1, PALETTE.ink);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(0, 0, width, 7);
  drawCourt(ctx, width);

  drawPulseMark(ctx, GUTTER, 53);
  drawText(ctx, 'PULSE PICKLEBALL', GUTTER + 63, 78, 290, {
    color: PALETTE.cream, size: 23, weight: 700, family: DISPLAY,
  });

  if (weekLabel && !title.toLowerCase().includes(weekLabel.toLowerCase())) {
    const badge = weekLabel.toUpperCase();
    ctx.font = `700 23px ${TYPE}`;
    const badgeWidth = Math.min(268, Math.max(116, ctx.measureText(badge).width + 38));
    roundedRect(ctx, right - badgeWidth, 54, badgeWidth, 47, 12);
    ctx.fillStyle = PALETTE.ink;
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawText(ctx, badge, right - badgeWidth / 2, 79, badgeWidth - 28, {
      color: PALETTE.gold, size: 23, minSize: 18, weight: 700, align: 'center',
    });
  }

  drawText(ctx, title, GUTTER, layout.headlineY, right - GUTTER, {
    color: PALETTE.cream, size: layout.headlineSize, minSize: 54, weight: 700, family: DISPLAY,
  });
  drawText(ctx, context, GUTTER, layout.contextY, right - GUTTER, {
    color: PALETTE.gold, size: 30, minSize: 22, weight: 700,
  });

  const headerHeight = 56;
  const footerRuleY = layout.footerY - 32;
  const tableWidth = right - GUTTER;
  const rowSpace = footerRuleY - 22 - layout.tableY - headerHeight;
  const rowHeight = Math.min(rows.length <= 4 ? 196 : 113, Math.floor(rowSpace / Math.max(rows.length, 1)));
  const tableY = layout.tableY + (rows.length && rows.length <= 4 ? Math.floor((rowSpace - rowHeight * rows.length) * 0.28) : 0);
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
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(GUTTER, tableY, tableWidth, headerHeight);

  const headerY = tableY + headerHeight / 2 + 1;
  drawText(ctx, 'Rank', rankX, headerY, 76, { color: PALETTE.ink, size: 22, weight: 700, align: 'center' });
  drawText(ctx, entrantHeading, nameX, headerY, 150, { color: PALETTE.ink, size: 22, weight: 700 });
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
      ctx.fillStyle = '#CC9332';
      ctx.fillRect(GUTTER, rowY, 5, rowHeight);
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
  const unit = totalRows === 1 ? entrantHeading.toLowerCase() : entrantLabel;
  const countLabel = totalRows > rows.length ? `Showing ${rows.length} of ${totalRows} ${unit}` : `${totalRows} ${unit}`;
  drawText(ctx, countLabel, GUTTER, layout.footerY, 585, { color: PALETTE.creamMuted, size: 24, weight: 700 });
  drawText(ctx, 'pulsepb.com', right, layout.footerY, 290, { color: PALETTE.gold, size: 24, weight: 700, align: 'right' });

  return { shownRows: rows.length, totalRows };
}
