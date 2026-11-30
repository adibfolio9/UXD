import { jsPDF } from 'jspdf';
import {
  DiagnosticStatus,
  DimensionScoreItem,
  MetricPresence,
  ReadinessGapStatus,
  ResumeAuditRecord,
  StrengthRating,
  TierFitLevel,
} from '../types/resumeAudit';

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN_X = 36;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 523.28 pt
const FOOTER_Y = 812;
const SAFE_BOTTOM_Y = 788;

type Rgb = [number, number, number];

const COLORS = {
  ink: [29, 29, 31] as Rgb,
  slate: [71, 85, 105] as Rgb,
  muted: [110, 110, 115] as Rgb,
  hairline: [226, 232, 240] as Rgb,
  hairlineStrong: [203, 213, 225] as Rgb,
  cardBg: [248, 250, 252] as Rgb,
  rowAlt: [248, 250, 252] as Rgb,
  trackBg: [226, 232, 240] as Rgb,
  white: [255, 255, 255] as Rgb,
  blue: [0, 113, 227] as Rgb,
  blueDark: [0, 91, 187] as Rgb,
  blueBg: [239, 246, 255] as Rgb,
  blueBorder: [191, 219, 254] as Rgb,
  green: [21, 128, 61] as Rgb,
  greenBg: [236, 253, 245] as Rgb,
  greenBorder: [167, 243, 208] as Rgb,
  amber: [180, 83, 9] as Rgb,
  amberBg: [255, 251, 235] as Rgb,
  amberBorder: [253, 230, 138] as Rgb,
  rose: [190, 18, 60] as Rgb,
  roseBg: [255, 241, 242] as Rgb,
  roseBorder: [254, 205, 211] as Rgb,
};

interface PdfVisualAssets {
  fontFamily: string;
  regularB64: string | null;
  boldB64: string | null;
  italicB64: string | null;
  logoPngDataUrl: string | null;
}

let cachedAssetsPromise: Promise<PdfVisualAssets> | null = null;

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function loadRoundedLogoDataUrl(url: string): Promise<string | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Logo load error'));
      img.src = url;
    });

    const size = 192;
    const radius = 32;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.beginPath();
    ctx.moveTo(radius, 0);
    ctx.lineTo(size - radius, 0);
    ctx.quadraticCurveTo(size, 0, size, radius);
    ctx.lineTo(size, size - radius);
    ctx.quadraticCurveTo(size, size, size - radius, size);
    ctx.lineTo(radius, size);
    ctx.quadraticCurveTo(0, size, 0, size - radius);
    ctx.lineTo(0, radius);
    ctx.quadraticCurveTo(0, 0, radius, 0);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(img, 0, 0, size, size);

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

async function fetchFontBase64(url: string): Promise<string | null> {
  if (typeof fetch !== 'function' || typeof window === 'undefined') return null;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const buf = await resp.arrayBuffer();
    return arrayBufferToBase64(buf);
  } catch {
    return null;
  }
}

export async function preloadPdfAssets(): Promise<PdfVisualAssets> {
  if (!cachedAssetsPromise) {
    cachedAssetsPromise = (async () => {
      const [regularB64, boldB64, italicB64, logoPngDataUrl] = await Promise.all([
        fetchFontBase64('/fonts/LiberationSans-Regular.ttf'),
        fetchFontBase64('/fonts/LiberationSans-Bold.ttf'),
        fetchFontBase64('/fonts/LiberationSans-Italic.ttf'),
        loadRoundedLogoDataUrl('/assets/aistudio/image_9e6b3606.png'),
      ]);
      const hasEmbeddedFont = Boolean(regularB64 && boldB64);
      return {
        fontFamily: hasEmbeddedFont ? 'UXDVaultSans' : 'helvetica',
        regularB64,
        boldB64,
        italicB64,
        logoPngDataUrl,
      };
    })();
  }
  return cachedAssetsPromise;
}

let activeFontFamily = 'helvetica';
let hasUnicodeFont = false;

function cleanText(raw: unknown): string {
  const s = String(raw ?? '')
    .replace(/[\u00A0]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
  if (!s) return 'Not Mentioned';
  if (hasUnicodeFont) {
    return s.replace(/[\u{1F000}-\u{1FFFF}]/gu, '').trim() || 'Not Mentioned';
  }
  return (
    s
      .replace(/[\u2018\u2019\u201A]/g, "'")
      .replace(/[\u201C\u201D\u201E]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\u2026/g, '...')
      .replace(/\u2192/g, '->')
      .replace(/\u2190/g, '<-')
      .replace(/[\u2022\u25CF\u25AA]/g, '-')
      .replace(/[^\x20-\x7E\n]/g, ' ')
      .trim() || 'Not Mentioned'
  );
}

function bulletChar(): string {
  return hasUnicodeFont ? '•' : '-';
}

function dotSep(): string {
  return hasUnicodeFont ? '·' : '|';
}

function arrowGlyph(): string {
  return hasUnicodeFont ? '→' : '->';
}

function setFont(doc: jsPDF, style: 'normal' | 'bold' | 'italic', size: number, color: Rgb) {
  doc.setFont(activeFontFamily, style);
  doc.setFontSize(size);
  doc.setTextColor(color[0], color[1], color[2]);
}

function fillRect(doc: jsPDF, x: number, y: number, w: number, h: number, bg: Rgb, radius = 6) {
  doc.setFillColor(bg[0], bg[1], bg[2]);
  doc.roundedRect(x, y, w, h, radius, radius, 'F');
}

function drawCard(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  bg: Rgb = COLORS.white,
  border: Rgb = COLORS.hairline,
  radius = 6
) {
  doc.setFillColor(bg[0], bg[1], bg[2]);
  doc.setDrawColor(border[0], border[1], border[2]);
  doc.setLineWidth(0.65);
  doc.roundedRect(x, y, w, h, radius, radius, 'FD');
}

function wrapLines(doc: jsPDF, text: string, maxW: number, maxLines?: number): string[] {
  const lines = doc.splitTextToSize(cleanText(text), Math.max(36, maxW)) as string[];
  if (!maxLines || lines.length <= maxLines) return lines;
  const sliced = lines.slice(0, maxLines);
  const last = sliced[maxLines - 1] ?? '';
  sliced[maxLines - 1] = last.length > 4 ? `${last.slice(0, last.length - 3)}...` : '...';
  return sliced;
}

function formatDateLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function drawVectorCheckIcon(doc: jsPDF, cx: number, cy: number, color: Rgb) {
  doc.setDrawColor(color[0], color[1], color[2]);
  doc.setLineWidth(1.1);
  doc.circle(cx, cy, 4.8, 'S');
  doc.line(cx - 2.1, cy + 0.1, cx - 0.5, cy + 1.8);
  doc.line(cx - 0.5, cy + 1.8, cx + 2.5, cy - 1.7);
}

function drawVectorAlertIcon(doc: jsPDF, cx: number, cy: number, color: Rgb) {
  doc.setDrawColor(color[0], color[1], color[2]);
  doc.setLineWidth(1.2);
  doc.triangle(cx, cy - 5, cx - 5.2, cy + 4.2, cx + 5.2, cy + 4.2, 'S');
  doc.setLineWidth(1.1);
  doc.line(cx, cy - 1.6, cx, cy + 1.3);
  doc.setFillColor(color[0], color[1], color[2]);
  doc.circle(cx, cy + 2.8, 0.7, 'F');
}

function drawFooter(doc: jsPDF, candidateName: string, reportId: string, pageNum: number) {
  doc.setDrawColor(COLORS.hairline[0], COLORS.hairline[1], COLORS.hairline[2]);
  doc.setLineWidth(0.7);
  doc.line(MARGIN_X, FOOTER_Y - 12, PAGE_W - MARGIN_X, FOOTER_Y - 12);

  setFont(doc, 'bold', 7.6, COLORS.ink);
  doc.text('UXD VAULT', MARGIN_X, FOOTER_Y);
  const brandW = doc.getTextWidth('UXD VAULT ');
  setFont(doc, 'normal', 7.6, COLORS.muted);
  doc.text('|  AI RESUME AUDIT & CAREER INTELLIGENCE', MARGIN_X + brandW + 2, FOOTER_Y);

  const rightText = `${cleanText(candidateName)}  |  ${cleanText(reportId)}  |  PAGE ${pageNum} OF 11`;
  doc.text(rightText, PAGE_W - MARGIN_X, FOOTER_Y, { align: 'right' });
}

function drawSubPageHeader(doc: jsPDF, pageNum: number, title: string, subtitle?: string): number {
  setFont(doc, 'bold', 8, COLORS.muted);
  doc.text('UXD VAULT  |  RESUME AUDIT REPORT', MARGIN_X, 29);

  setFont(doc, 'bold', 8, COLORS.muted);
  doc.text(`PAGE ${pageNum} OF 11`, PAGE_W - MARGIN_X, 29, { align: 'right' });

  doc.setDrawColor(COLORS.hairline[0], COLORS.hairline[1], COLORS.hairline[2]);
  doc.setLineWidth(0.65);
  doc.line(MARGIN_X, 37, PAGE_W - MARGIN_X, 37);

  // Solid Royal Blue numbered square badge matching UI PageCardHeader
  const badgeSize = 24;
  fillRect(doc, MARGIN_X, 48, badgeSize, badgeSize, COLORS.blue, 5);
  setFont(doc, 'bold', 9.5, COLORS.white);
  doc.text(String(pageNum).padStart(2, '0'), MARGIN_X + badgeSize / 2, 63.5, { align: 'center' });

  setFont(doc, 'bold', 13.5, COLORS.ink);
  const titleStr = wrapLines(doc, title, CONTENT_W - badgeSize - 12, 1)[0] ?? cleanText(title);
  doc.text(titleStr, MARGIN_X + badgeSize + 10, 61);

  let nextY = 78;
  if (subtitle) {
    setFont(doc, 'normal', 8.3, COLORS.muted);
    const subLines = wrapLines(doc, subtitle, CONTENT_W - badgeSize - 12, 2);
    doc.text(subLines, MARGIN_X + badgeSize + 10, 73);
    nextY = Math.max(78, 73 + subLines.length * 10.6 + 4);
  }

  doc.setDrawColor(COLORS.hairline[0], COLORS.hairline[1], COLORS.hairline[2]);
  doc.setLineWidth(0.7);
  doc.line(MARGIN_X, nextY, PAGE_W - MARGIN_X, nextY);

  return nextY + 13;
}

function drawUiBulletCard(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  items: string[],
  bg: Rgb,
  border: Rgb,
  titleColor: Rgb,
  maxItems = 5,
  maxLinesPerItem = 3
) {
  drawCard(doc, x, y, w, h, bg, border, 6);
  setFont(doc, 'bold', 8.1, titleColor);
  doc.text(wrapLines(doc, cleanText(title).toUpperCase(), w - 24, 1)[0] ?? '', x + 12, y + 17);

  const cleanList = (items.length > 0 ? items : ['Not Mentioned in resume']).slice(0, maxItems);
  let cy = y + 32;
  for (const item of cleanList) {
    setFont(doc, 'normal', 8.1, COLORS.ink);
    const lines = wrapLines(doc, `${bulletChar()} ${item}`, w - 24, maxLinesPerItem);
    if (cy + lines.length * 10.8 > y + h - 6) break;
    doc.text(lines, x + 12, cy);
    cy += lines.length * 10.8 + 4.5;
  }
}

function strengthColor(rating: StrengthRating): Rgb {
  if (rating === 'STRONG') return COLORS.green;
  if (rating === 'MODERATE') return COLORS.blue;
  if (rating === 'LIMITED') return COLORS.amber;
  return COLORS.rose;
}

function diagnosticColor(status: DiagnosticStatus): Rgb {
  if (status === 'GOOD') return COLORS.green;
  if (status === 'NEEDS WORK') return COLORS.amber;
  return COLORS.rose;
}

function metricLabelAndColor(status: MetricPresence): { label: string; color: Rgb } {
  if (status === 'Found in Resume') return { label: 'FOUND IN RESUME', color: COLORS.green };
  if (status === 'Qualitatively Described') return { label: 'QUALITATIVE', color: COLORS.amber };
  return { label: 'NOT MENTIONED', color: COLORS.rose };
}

function fitColor(fit: TierFitLevel): Rgb {
  if (fit === 'VERY STRONG' || fit === 'STRONG') return COLORS.green;
  if (fit === 'MODERATE') return COLORS.blue;
  return COLORS.amber;
}

function gapColor(gap: ReadinessGapStatus): Rgb {
  if (gap === 'Ready') return COLORS.green;
  if (gap === 'Minor') return COLORS.amber;
  return COLORS.rose;
}

function renderPage1Overview(
  doc: jsPDF,
  audit: ResumeAuditRecord,
  logoPngDataUrl: string | null
) {
  const { report, dimensions } = audit;
  const candidate = cleanText(audit.candidateName);
  const dateLabel = formatDateLabel(audit.createdAt);

  const logoSize = 46;
  const logoX = PAGE_W - MARGIN_X - logoSize;
  const logoY = 22;

  const confW = 144;
  const confH = 46;
  const confX = logoX - 9 - confW;
  const confY = 22;
  const leftMaxW = confX - MARGIN_X - 14;

  // Top-left Executive Identity
  setFont(doc, 'bold', 19, COLORS.ink);
  const titleLine = wrapLines(doc, candidate, leftMaxW, 1)[0] ?? candidate;
  doc.text(titleLine, MARGIN_X, 38);

  setFont(doc, 'bold', 8.8, COLORS.blue);
  const subtitlePrefix = `RESUME AUDIT REPORT  ${dotSep()}  UXD VAULT`;
  doc.text(subtitlePrefix, MARGIN_X, 53);

  setFont(doc, 'normal', 8, COLORS.muted);
  const roleSuffix = audit.isTargetRoleAiInferred
    ? `${audit.resolvedTargetRole} (AI-recommended positioning)`
    : audit.resolvedTargetRole;
  const metaText = `${cleanText(audit.reportId)}  ${dotSep()}  Generated ${dateLabel}  ${dotSep()}  Target: ${cleanText(roleSuffix)}`;
  const metaLine = wrapLines(doc, metaText, CONTENT_W, 1)[0] ?? metaText;
  doc.text(metaLine, MARGIN_X, 76);

  // Top-right Confidential Card + Official UXD Vault Logo
  drawCard(doc, confX, confY, confW, confH, COLORS.roseBg, COLORS.roseBorder, 6);
  setFont(doc, 'bold', 7.8, COLORS.rose);
  doc.text('CONFIDENTIAL', confX + confW / 2, confY + 15.5, { align: 'center' });
  setFont(doc, 'bold', 6, COLORS.rose);
  doc.text('STRICTLY PRIVATE & PROPRIETARY', confX + confW / 2, confY + 26.5, { align: 'center' });
  setFont(doc, 'normal', 6, COLORS.muted);
  doc.text('FOR CANDIDATE USE ONLY', confX + confW / 2, confY + 37, { align: 'center' });

  if (logoPngDataUrl) {
    doc.addImage(logoPngDataUrl, 'PNG', logoX, logoY, logoSize, logoSize);
  } else {
    fillRect(doc, logoX, logoY, logoSize, logoSize, COLORS.ink, 7);
    setFont(doc, 'bold', 8, [234, 179, 8]);
    doc.text('UXD', logoX + logoSize / 2, logoY + 20, { align: 'center' });
    doc.text('VAULT', logoX + logoSize / 2, logoY + 31, { align: 'center' });
  }

  // Crisp Executive Header Divider
  doc.setDrawColor(COLORS.ink[0], COLORS.ink[1], COLORS.ink[2]);
  doc.setLineWidth(1.4);
  doc.line(MARGIN_X, 86, PAGE_W - MARGIN_X, 86);

  // 4 Bordered SaaS KPI Cards (mirrors UI Page 01 KPI grid)
  const posDim = dimensions.find((d) => d.key === 'positioning');
  const impDim = dimensions.find((d) => d.key === 'impactMetrics');
  const kpiGap = 8;
  const kpiW = (CONTENT_W - kpiGap * 3) / 4;
  const kpiY = 98;
  const kpiH = 62;

  const tierColor =
    audit.overallScore >= audit.thresholds.highlyCompetitiveMin
      ? COLORS.green
      : audit.overallScore >= audit.thresholds.competitiveMin
        ? COLORS.blue
        : audit.overallScore >= audit.thresholds.developingMin
          ? COLORS.amber
          : COLORS.rose;

  const kpis = [
    {
      label: 'OVERALL SCORE',
      big: `${audit.overallScore}`,
      suffix: '/100',
      sub: 'Weighted 7-dimension score',
      color: COLORS.blue,
    },
    {
      label: 'READINESS TIER',
      big: audit.readinessTier,
      suffix: '',
      sub: 'Based on 100-pt rubric',
      color: tierColor,
    },
    {
      label: 'POSITIONING SCORE',
      big: `${posDim?.score ?? 0}`,
      suffix: `/${posDim?.maxScore ?? 15}`,
      sub: 'Role & market clarity',
      color: COLORS.ink,
    },
    {
      label: 'IMPACT & METRICS',
      big: `${impDim?.score ?? 0}`,
      suffix: `/${impDim?.maxScore ?? 20}`,
      sub: 'Verified work outcomes',
      color: COLORS.ink,
    },
  ];

  kpis.forEach((k, idx) => {
    const kx = MARGIN_X + idx * (kpiW + kpiGap);
    drawCard(doc, kx, kpiY, kpiW, kpiH, COLORS.cardBg, COLORS.hairline, 6);

    setFont(doc, 'bold', 6.8, COLORS.muted);
    doc.text(k.label, kx + 11, kpiY + 15);

    if (k.suffix) {
      setFont(doc, 'bold', 17.5, k.color);
      doc.text(k.big, kx + 11, kpiY + 37);
      const bw = doc.getTextWidth(k.big);
      setFont(doc, 'normal', 9, COLORS.muted);
      doc.text(k.suffix, kx + 12 + bw, kpiY + 37);
    } else {
      setFont(doc, 'bold', 9.2, k.color);
      const tierLines = wrapLines(doc, k.big, kpiW - 22, 2);
      setFont(doc, 'bold', tierLines.length > 1 ? 8.5 : 9.6, k.color);
      doc.text(tierLines, kx + 11, kpiY + 33);
    }

    setFont(doc, 'normal', 6.9, COLORS.muted);
    doc.text(wrapLines(doc, k.sub, kpiW - 20, 1)[0] ?? '', kx + 11, kpiY + 53);
  });

  // SEVEN-DIMENSION SCORING BREAKDOWN with UI Progress Bars
  let y = 174;
  const rowH = 29;
  const headerH = 24;
  const tableH = headerH + dimensions.length * rowH;

  drawCard(doc, MARGIN_X, y, CONTENT_W, tableH, COLORS.white, COLORS.hairline, 6);
  fillRect(doc, MARGIN_X + 0.5, y + 0.5, CONTENT_W - 1, headerH, COLORS.cardBg, 5);
  doc.setDrawColor(COLORS.hairline[0], COLORS.hairline[1], COLORS.hairline[2]);
  doc.setLineWidth(0.6);
  doc.line(MARGIN_X, y + headerH, PAGE_W - MARGIN_X, y + headerH);

  setFont(doc, 'bold', 7.8, COLORS.ink);
  doc.text('SEVEN-DIMENSION SCORING BREAKDOWN', MARGIN_X + 12, y + 15.5);
  setFont(doc, 'normal', 7.2, COLORS.muted);
  doc.text('Evaluates resume quality & presentation', PAGE_W - MARGIN_X - 12, y + 15.5, {
    align: 'right',
  });

  dimensions.forEach((dim: DimensionScoreItem, idx) => {
    const ry = y + headerH + idx * rowH;
    if (idx > 0) {
      doc.setDrawColor(COLORS.hairline[0], COLORS.hairline[1], COLORS.hairline[2]);
      doc.setLineWidth(0.45);
      doc.line(MARGIN_X, ry, PAGE_W - MARGIN_X, ry);
    }

    const leftTextW = CONTENT_W - 175;
    setFont(doc, 'bold', 8, COLORS.ink);
    doc.text(wrapLines(doc, dim.label, leftTextW, 1)[0] ?? '', MARGIN_X + 12, ry + 11.5);

    setFont(doc, 'normal', 7.3, COLORS.muted);
    doc.text(wrapLines(doc, dim.summaryLine, leftTextW, 1)[0] ?? '', MARGIN_X + 12, ry + 22.5);

    // UI Horizontal Progress Bar + Tabular Score
    const pct = dim.maxScore > 0 ? Math.max(0, Math.min(1, dim.score / dim.maxScore)) : 0;
    const barColor =
      pct >= 0.8
        ? COLORS.green
        : pct >= 0.6
          ? COLORS.blue
          : pct >= 0.4
            ? COLORS.amber
            : COLORS.rose;

    const barW = 94;
    const barH = 5.5;
    const barX = PAGE_W - MARGIN_X - 58 - barW;
    const barY = ry + 11.5;

    fillRect(doc, barX, barY, barW, barH, COLORS.trackBg, 2.75);
    fillRect(doc, barX, barY, Math.max(5, barW * pct), barH, barColor, 2.75);

    setFont(doc, 'bold', 8.2, COLORS.ink);
    doc.text(`${dim.score} / ${dim.maxScore}`, PAGE_W - MARGIN_X - 12, ry + 16.5, {
      align: 'right',
    });
  });

  y += tableH + 14;

  // Top Strengths & Top Areas to Improve side-by-side bordered semantic cards
  const halfW = (CONTENT_W - 12) / 2;
  const listH = 180;
  drawUiBulletCard(
    doc,
    MARGIN_X,
    y,
    halfW,
    listH,
    'TOP STRENGTHS',
    report.page1Overview.topStrengths,
    COLORS.greenBg,
    COLORS.greenBorder,
    COLORS.green,
    4,
    3
  );
  drawUiBulletCard(
    doc,
    MARGIN_X + halfW + 12,
    y,
    halfW,
    listH,
    'TOP AREAS TO IMPROVE',
    report.page1Overview.topAreasToImprove,
    COLORS.amberBg,
    COLORS.amberBorder,
    COLORS.amber,
    4,
    3
  );

  y += listH + 14;

  // Key Takeaway Callout
  if (y + 52 <= SAFE_BOTTOM_Y) {
    setFont(doc, 'normal', 8.4, COLORS.ink);
    const takeawayLines = wrapLines(doc, report.page1Overview.keyTakeaway, CONTENT_W - 26, 6);
    const takeawayH = Math.min(Math.max(66, 36 + takeawayLines.length * 11.5), SAFE_BOTTOM_Y - y);
    drawCard(doc, MARGIN_X, y, CONTENT_W, takeawayH, COLORS.blueBg, COLORS.blueBorder, 6);
    setFont(doc, 'bold', 8.2, COLORS.blue);
    doc.text('KEY TAKEAWAY', MARGIN_X + 13, y + 18);
    setFont(doc, 'normal', 8.4, COLORS.ink);
    doc.text(takeawayLines, MARGIN_X + 13, y + 33);
  }

  drawFooter(doc, candidate, audit.reportId, 1);
}

function renderPage2RecruiterView(doc: jsPDF, audit: ResumeAuditRecord) {
  const { page2RecruiterView } = audit.report;
  let y = drawSubPageHeader(
    doc,
    2,
    'HOW A RECRUITER MAY SEE THIS PROFILE',
    'How hiring managers and technical recruiters interpret this profile during initial resume screening.'
  );

  const colGap = 10;
  const colW = (CONTENT_W - colGap * 2) / 3;
  const cardsH = 266;
  drawUiBulletCard(
    doc,
    MARGIN_X,
    y,
    colW,
    cardsH,
    '1. WHAT IS CLEAR',
    page2RecruiterView.whatIsClear,
    COLORS.greenBg,
    COLORS.greenBorder,
    COLORS.green,
    5,
    4
  );
  drawUiBulletCard(
    doc,
    MARGIN_X + colW + colGap,
    y,
    colW,
    cardsH,
    '2. NEEDS EXPLANATION',
    page2RecruiterView.needsExplanation,
    COLORS.amberBg,
    COLORS.amberBorder,
    COLORS.amber,
    5,
    4
  );
  drawUiBulletCard(
    doc,
    MARGIN_X + (colW + colGap) * 2,
    y,
    colW,
    cardsH,
    '3. WHAT IS MISSING',
    page2RecruiterView.whatIsMissing,
    COLORS.roseBg,
    COLORS.roseBorder,
    COLORS.rose,
    5,
    4
  );

  y += cardsH + 16;

  // FIRST IMPRESSION container with 3 white hairline-bordered sub-cards (matches UI)
  const fi = page2RecruiterView.firstImpression;
  const subGap = 10;
  const subW = (CONTENT_W - 24 - subGap * 2) / 3;
  setFont(doc, 'normal', 8, COLORS.ink);
  const fiItems = [
    { label: 'PROFILE', lines: wrapLines(doc, fi.profile, subW - 20, 6) },
    { label: 'STRENGTH', lines: wrapLines(doc, fi.strength, subW - 20, 6) },
    { label: 'MAIN QUESTION', lines: wrapLines(doc, fi.mainQuestion, subW - 20, 6) },
  ];
  const maxLines = Math.max(...fiItems.map((i) => i.lines.length), 2);
  const subCardH = Math.max(82, 28 + maxLines * 10.8 + 10);
  const fiContainerH = 34 + subCardH + 12;

  drawCard(doc, MARGIN_X, y, CONTENT_W, fiContainerH, COLORS.cardBg, COLORS.hairline, 6);
  setFont(doc, 'bold', 8.2, COLORS.blue);
  doc.text('FIRST IMPRESSION', MARGIN_X + 12, y + 19);

  fiItems.forEach((item, idx) => {
    const sx = MARGIN_X + 12 + idx * (subW + subGap);
    const sy = y + 28;
    drawCard(doc, sx, sy, subW, subCardH, COLORS.white, COLORS.hairline, 5);
    setFont(doc, 'bold', 7.3, COLORS.muted);
    doc.text(item.label, sx + 10, sy + 16);
    setFont(doc, 'normal', 8, COLORS.ink);
    doc.text(item.lines, sx + 10, sy + 30);
  });

  y += fiContainerH + 14;

  // RECRUITER PERSPECTIVE blue callout
  if (y + 52 <= SAFE_BOTTOM_Y) {
    setFont(doc, 'normal', 8.4, COLORS.ink);
    const recLines = wrapLines(doc, page2RecruiterView.recruiterPerspective, CONTENT_W - 26, 6);
    const recH = Math.min(Math.max(72, 36 + recLines.length * 11.5), SAFE_BOTTOM_Y - y);
    drawCard(doc, MARGIN_X, y, CONTENT_W, recH, COLORS.blueBg, COLORS.blueBorder, 6);
    setFont(doc, 'bold', 8.2, COLORS.blue);
    doc.text('RECRUITER PERSPECTIVE', MARGIN_X + 13, y + 18);
    setFont(doc, 'normal', 8.4, COLORS.ink);
    doc.text(recLines, MARGIN_X + 13, y + 33);
  }

  drawFooter(doc, audit.candidateName, audit.reportId, 2);
}

function renderPage3Positioning(doc: jsPDF, audit: ResumeAuditRecord) {
  const { page3Positioning } = audit.report;
  let y = drawSubPageHeader(
    doc,
    3,
    'PROFESSIONAL POSITIONING',
    'Current vs recommended positioning, verified skill groupings, and grounded headline options.'
  );

  // Side-by-side Current vs Recommended Positioning cards (matches UI)
  const halfW = (CONTENT_W - 12) / 2;
  setFont(doc, 'normal', 8.2, COLORS.ink);
  const curLines = wrapLines(doc, page3Positioning.currentPositioning, halfW - 24, 5);
  setFont(doc, 'bold', 8.2, COLORS.ink);
  const recLines = wrapLines(doc, page3Positioning.recommendedPositioning, halfW - 24, 4);
  const pillarsText =
    page3Positioning.bannerHighlightSkills.length > 0
      ? `Focus pillars: ${page3Positioning.bannerHighlightSkills.join(` ${dotSep()} `)}`
      : '';
  setFont(doc, 'normal', 7.6, COLORS.blue);
  const pillarLines = pillarsText ? wrapLines(doc, pillarsText, halfW - 24, 2) : [];

  const curNeeded = 32 + curLines.length * 11 + 10;
  const recNeeded =
    32 + recLines.length * 11 + (pillarLines.length > 0 ? 6 + pillarLines.length * 10 : 0) + 10;
  const topSplitH = Math.max(92, curNeeded, recNeeded);

  drawCard(doc, MARGIN_X, y, halfW, topSplitH, COLORS.cardBg, COLORS.hairline, 6);
  setFont(doc, 'bold', 7.8, COLORS.muted);
  doc.text('CURRENT POSITIONING', MARGIN_X + 12, y + 18);
  setFont(doc, 'normal', 8.2, COLORS.ink);
  doc.text(curLines, MARGIN_X + 12, y + 32);

  drawCard(doc, MARGIN_X + halfW + 12, y, halfW, topSplitH, COLORS.blueBg, COLORS.blueBorder, 6);
  setFont(doc, 'bold', 7.8, COLORS.blue);
  doc.text('RECOMMENDED POSITIONING', MARGIN_X + halfW + 24, y + 18);
  setFont(doc, 'bold', 8.2, COLORS.ink);
  doc.text(recLines, MARGIN_X + halfW + 24, y + 32);
  if (pillarLines.length > 0) {
    setFont(doc, 'normal', 7.6, COLORS.blue);
    doc.text(pillarLines, MARGIN_X + halfW + 24, y + 34 + recLines.length * 11 + 4);
  }

  y += topSplitH + 12;

  // POSITIONING GAP amber callout
  setFont(doc, 'normal', 8.2, COLORS.ink);
  const gapLines = wrapLines(doc, page3Positioning.positioningGap, CONTENT_W - 26, 3);
  const gapH = Math.max(48, 28 + gapLines.length * 11);
  drawCard(doc, MARGIN_X, y, CONTENT_W, gapH, COLORS.amberBg, COLORS.amberBorder, 6);
  setFont(doc, 'bold', 7.8, COLORS.amber);
  doc.text('POSITIONING GAP', MARGIN_X + 13, y + 17);
  setFont(doc, 'normal', 8.2, COLORS.ink);
  doc.text(gapLines, MARGIN_X + 13, y + 31);

  y += gapH + 12;

  // 2x2 Skill Categories Grid (Core Skills, Tools, Soft Skills, Industry Keywords)
  const skillCards = [
    { title: 'CORE SKILLS', list: page3Positioning.skillCategories.coreSkills },
    { title: 'TOOLS', list: page3Positioning.skillCategories.tools },
    { title: 'SOFT SKILLS', list: page3Positioning.skillCategories.softSkills },
    { title: 'INDUSTRY KEYWORDS', list: page3Positioning.skillCategories.industryKeywords },
  ];

  for (let row = 0; row < 2; row += 1) {
    const leftItem = skillCards[row * 2];
    const rightItem = skillCards[row * 2 + 1];
    setFont(doc, 'normal', 8, COLORS.ink);
    const lText = leftItem.list.length > 0 ? leftItem.list.join(` ${dotSep()} `) : 'Not Mentioned';
    const rText = rightItem.list.length > 0 ? rightItem.list.join(` ${dotSep()} `) : 'Not Mentioned';
    const lLines = wrapLines(doc, lText, halfW - 24, 3);
    const rLines = wrapLines(doc, rText, halfW - 24, 3);
    const rowCardH = Math.max(58, 30 + Math.max(lLines.length, rLines.length) * 10.8 + 8);

    drawCard(doc, MARGIN_X, y, halfW, rowCardH, COLORS.cardBg, COLORS.hairline, 6);
    setFont(doc, 'bold', 7.8, COLORS.blue);
    doc.text(leftItem.title, MARGIN_X + 12, y + 17);
    setFont(doc, 'normal', 8, COLORS.ink);
    doc.text(lLines, MARGIN_X + 12, y + 31);

    drawCard(doc, MARGIN_X + halfW + 12, y, halfW, rowCardH, COLORS.cardBg, COLORS.hairline, 6);
    setFont(doc, 'bold', 7.8, COLORS.blue);
    doc.text(rightItem.title, MARGIN_X + halfW + 24, y + 17);
    setFont(doc, 'normal', 8, COLORS.ink);
    doc.text(rLines, MARGIN_X + halfW + 24, y + 31);

    y += rowCardH + 10;
  }

  // Target Role Banner Pill Showcase
  const rawBanner = cleanText(
    page3Positioning.recommendedRoleBanner || audit.resolvedTargetRole
  ).toUpperCase();
  setFont(doc, 'bold', 8.8, COLORS.white);
  const bannerFitted = wrapLines(doc, rawBanner, CONTENT_W - 60, 1)[0] ?? rawBanner;
  const pillW = Math.min(CONTENT_W - 24, Math.max(180, doc.getTextWidth(bannerFitted) + 40));
  const pillX = MARGIN_X + (CONTENT_W - pillW) / 2;
  drawCard(doc, MARGIN_X, y, CONTENT_W, 44, COLORS.cardBg, COLORS.hairline, 6);
  fillRect(doc, pillX, y + 9, pillW, 26, COLORS.blue, 5);
  setFont(doc, 'bold', 8.8, COLORS.white);
  doc.text(bannerFitted, PAGE_W / 2, y + 25.5, { align: 'center' });

  y += 56;

  // Recommended Professional Headlines (Side-by-side Option 01 / Option 02 cards)
  setFont(doc, 'bold', 8.2, COLORS.ink);
  doc.text('RECOMMENDED PROFESSIONAL HEADLINES (BASED ON ACTUAL EXPERIENCE)', MARGIN_X, y);
  y += 10;

  const hls = page3Positioning.recommendedHeadlines.slice(0, 2);
  setFont(doc, 'normal', 8.2, COLORS.ink);
  const hlWrapped = hls.map((hl) => wrapLines(doc, hl, halfW - 24, 3));
  const hlCardH = Math.max(
    54,
    30 + Math.max(...hlWrapped.map((l) => l.length), 1) * 11 + 8
  );

  if (y + hlCardH <= SAFE_BOTTOM_Y) {
    hls.forEach((_, idx) => {
      const hx = MARGIN_X + idx * (halfW + 12);
      drawCard(doc, hx, y, halfW, hlCardH, COLORS.blueBg, COLORS.blueBorder, 6);
      setFont(doc, 'bold', 7.6, COLORS.blue);
      doc.text(`OPTION 0${idx + 1}`, hx + 12, y + 17);
      setFont(doc, 'normal', 8.2, COLORS.ink);
      doc.text(hlWrapped[idx], hx + 12, y + 31);
    });
    y += hlCardH + 10;
  }

  if (page3Positioning.positioningImprovementAdvice && y + 18 <= SAFE_BOTTOM_Y) {
    setFont(doc, 'normal', 7.9, COLORS.muted);
    doc.text(
      wrapLines(doc, page3Positioning.positioningImprovementAdvice, CONTENT_W, 2),
      MARGIN_X,
      y + 4
    );
  }

  drawFooter(doc, audit.candidateName, audit.reportId, 3);
}

function renderPage4ExperienceImpact(doc: jsPDF, audit: ResumeAuditRecord) {
  const { page4ExperienceImpact } = audit.report;
  let y = drawSubPageHeader(
    doc,
    4,
    'EXPERIENCE & IMPACT',
    'Evidence ratings across every role and measurable impact signals without fabricated metrics.'
  );

  // Bordered Experience & Impact Table
  const colPositions = {
    role: MARGIN_X + 10,
    resp: MARGIN_X + 206,
    own: MARGIN_X + 290,
    scale: MARGIN_X + 358,
    res: MARGIN_X + 416,
    met: MARGIN_X + 472,
  };

  const rows = page4ExperienceImpact.experienceTable.slice(0, 4);
  const rowMetas = rows.map((r) => {
    setFont(doc, 'bold', 8, COLORS.ink);
    const roleLines = wrapLines(doc, r.roleCompany, 188, 1);
    setFont(doc, 'normal', 7.1, COLORS.muted);
    const noteLines = r.evidenceNote ? wrapLines(doc, r.evidenceNote, 188, 2) : [];
    const h = noteLines.length > 0 ? 20 + noteLines.length * 9.8 + 7 : 26;
    return { r, roleLines, noteLines, h };
  });

  const headerH = 24;
  const bodyH = rowMetas.reduce((s, m) => s + m.h, 0);
  const tableH = headerH + bodyH;

  drawCard(doc, MARGIN_X, y, CONTENT_W, tableH, COLORS.white, COLORS.hairline, 6);
  fillRect(doc, MARGIN_X + 0.5, y + 0.5, CONTENT_W - 1, headerH, COLORS.cardBg, 5);
  doc.setDrawColor(COLORS.hairline[0], COLORS.hairline[1], COLORS.hairline[2]);
  doc.setLineWidth(0.6);
  doc.line(MARGIN_X, y + headerH, PAGE_W - MARGIN_X, y + headerH);

  setFont(doc, 'bold', 7.2, COLORS.muted);
  doc.text('ROLE / COMPANY', colPositions.role, y + 15);
  doc.text('RESPONSIBILITY', colPositions.resp, y + 15);
  doc.text('OWNERSHIP', colPositions.own, y + 15);
  doc.text('SCALE', colPositions.scale, y + 15);
  doc.text('RESULT', colPositions.res, y + 15);
  doc.text('METRIC', colPositions.met, y + 15);

  let ry = y + headerH;
  rowMetas.forEach((m, idx) => {
    if (idx > 0) {
      doc.setDrawColor(COLORS.hairline[0], COLORS.hairline[1], COLORS.hairline[2]);
      doc.setLineWidth(0.45);
      doc.line(MARGIN_X, ry, PAGE_W - MARGIN_X, ry);
    }
    setFont(doc, 'bold', 8, COLORS.ink);
    doc.text(m.roleLines[0] ?? '', colPositions.role, ry + 13.5);
    if (m.noteLines.length > 0) {
      setFont(doc, 'normal', 7.1, COLORS.muted);
      doc.text(m.noteLines, colPositions.role, ry + 24.5);
    }

    setFont(doc, 'bold', 7.5, strengthColor(m.r.responsibility));
    doc.text(m.r.responsibility, colPositions.resp, ry + 13.5);
    setFont(doc, 'bold', 7.5, strengthColor(m.r.ownership));
    doc.text(m.r.ownership, colPositions.own, ry + 13.5);
    setFont(doc, 'bold', 7.5, strengthColor(m.r.scale));
    doc.text(m.r.scale, colPositions.scale, ry + 13.5);
    setFont(doc, 'bold', 7.5, strengthColor(m.r.result));
    doc.text(m.r.result, colPositions.res, ry + 13.5);
    setFont(doc, 'bold', 7.5, strengthColor(m.r.metric));
    doc.text(m.r.metric, colPositions.met, ry + 13.5);

    ry += m.h;
  });

  y += tableH + 14;

  // Side-by-side semantic cards
  const halfW = (CONTENT_W - 12) / 2;
  const cardH = 152;
  drawUiBulletCard(
    doc,
    MARGIN_X,
    y,
    halfW,
    cardH,
    'WHAT THE EXPERIENCE SHOWS',
    page4ExperienceImpact.whatExperienceShows,
    COLORS.greenBg,
    COLORS.greenBorder,
    COLORS.green,
    4,
    3
  );
  drawUiBulletCard(
    doc,
    MARGIN_X + halfW + 12,
    y,
    halfW,
    cardH,
    'WHAT IS NOT CLEAR',
    page4ExperienceImpact.whatIsNotClear,
    COLORS.amberBg,
    COLORS.amberBorder,
    COLORS.amber,
    4,
    3
  );

  y += cardH + 16;

  // IMPACT CHECK (Verified Resume Evidence Only) — 2x2 executive cards matching UI
  setFont(doc, 'bold', 8.2, COLORS.blue);
  doc.text('IMPACT CHECK (VERIFIED RESUME EVIDENCE ONLY)', MARGIN_X, y);
  y += 10;

  const chkList = page4ExperienceImpact.impactCheck.slice(0, 4);
  for (let row = 0; row < 2; row += 1) {
    const pair = [chkList[row * 2], chkList[row * 2 + 1]].filter(Boolean);
    if (pair.length === 0) break;

    setFont(doc, 'normal', 7.9, COLORS.muted);
    const wrappedPair = pair.map((c) => wrapLines(doc, c.detail || c.indicator, halfW - 24, 3));
    const gridRowH = Math.max(
      56,
      28 + Math.max(...wrappedPair.map((l) => l.length), 1) * 10.6 + 8
    );
    if (y + gridRowH > SAFE_BOTTOM_Y) break;

    pair.forEach((chk, colIdx) => {
      const cx = MARGIN_X + colIdx * (halfW + 12);
      drawCard(doc, cx, y, halfW, gridRowH, COLORS.cardBg, COLORS.hairline, 6);
      setFont(doc, 'bold', 8, COLORS.ink);
      doc.text(cleanText(chk.area), cx + 12, y + 17);

      const badge = metricLabelAndColor(chk.status);
      setFont(doc, 'bold', 7.1, badge.color);
      doc.text(badge.label, cx + halfW - 12, y + 17, { align: 'right' });

      setFont(doc, 'normal', 7.9, COLORS.muted);
      doc.text(wrappedPair[colIdx], cx + 12, y + 31);
    });

    y += gridRowH + 10;
  }

  drawFooter(doc, audit.candidateName, audit.reportId, 4);
}

function renderPage5BulletAudit(doc: jsPDF, audit: ResumeAuditRecord) {
  const { page5BulletAudit } = audit.report;
  let y = drawSubPageHeader(
    doc,
    5,
    'BULLET QUALITY AUDIT',
    'Rewriting weak resume bullets using Action + Context + Responsibility + Outcome (placeholders mark missing facts).'
  );

  const examples = page5BulletAudit.examples.slice(0, 3);
  if (examples.length === 0) {
    drawCard(doc, MARGIN_X, y, CONTENT_W, 96, COLORS.amberBg, COLORS.amberBorder, 6);
    setFont(doc, 'bold', 8.6, COLORS.amber);
    doc.text('INSUFFICIENT SOURCE BULLETS', MARGIN_X + 14, y + 20);
    setFont(doc, 'normal', 8.3, COLORS.ink);
    doc.text(
      wrapLines(
        doc,
        page5BulletAudit.insufficientBulletsNote ||
          'Not enough bullet entries found in the resume to run a 3-example rewrite comparison.',
        CONTENT_W - 28,
        4
      ),
      MARGIN_X + 14,
      y + 38
    );
    drawFooter(doc, audit.candidateName, audit.reportId, 5);
    return;
  }

  const quadGap = 8;
  const quadW = (CONTENT_W - 24 - quadGap) / 2;

  examples.forEach((ex, idx) => {
    setFont(doc, 'normal', 7.9, COLORS.ink);
    const curLines = wrapLines(doc, ex.currentBullet, quadW - 20, 4);
    const probLines = wrapLines(doc, ex.problem, quadW - 20, 4);
    const betLines = wrapLines(doc, ex.betterVersion, quadW - 20, 4);
    const whyLines = wrapLines(doc, ex.whyItIsBetter, quadW - 20, 4);

    const topRowH = Math.max(46, 22 + Math.max(curLines.length, probLines.length) * 10.4 + 8);
    const botRowH = Math.max(46, 22 + Math.max(betLines.length, whyLines.length) * 10.4 + 8);
    const outerH = 28 + topRowH + quadGap + botRowH + 10;

    if (y + outerH > SAFE_BOTTOM_Y - 14) return;

    drawCard(doc, MARGIN_X, y, CONTENT_W, outerH, COLORS.cardBg, COLORS.hairline, 6);
    setFont(doc, 'bold', 7.8, COLORS.blue);
    doc.text(`EXAMPLE 0${idx + 1}`, MARGIN_X + 12, y + 17);

    const qx1 = MARGIN_X + 12;
    const qx2 = qx1 + quadW + quadGap;
    const qy1 = y + 24;
    const qy2 = qy1 + topRowH + quadGap;

    // Top-left: CURRENT BULLET
    drawCard(doc, qx1, qy1, quadW, topRowH, COLORS.roseBg, COLORS.roseBorder, 5);
    setFont(doc, 'bold', 7.2, COLORS.rose);
    doc.text('CURRENT BULLET', qx1 + 10, qy1 + 14);
    setFont(doc, 'normal', 7.9, COLORS.ink);
    doc.text(curLines, qx1 + 10, qy1 + 26);

    // Top-right: PROBLEM
    drawCard(doc, qx2, qy1, quadW, topRowH, COLORS.amberBg, COLORS.amberBorder, 5);
    setFont(doc, 'bold', 7.2, COLORS.amber);
    doc.text('PROBLEM', qx2 + 10, qy1 + 14);
    setFont(doc, 'normal', 7.9, COLORS.ink);
    doc.text(probLines, qx2 + 10, qy1 + 26);

    // Bottom-left: BETTER VERSION
    drawCard(doc, qx1, qy2, quadW, botRowH, COLORS.greenBg, COLORS.greenBorder, 5);
    setFont(doc, 'bold', 7.2, COLORS.green);
    doc.text('BETTER VERSION', qx1 + 10, qy2 + 14);
    setFont(doc, 'bold', 7.9, COLORS.ink);
    doc.text(betLines, qx1 + 10, qy2 + 26);

    // Bottom-right: WHY IT IS BETTER
    drawCard(doc, qx2, qy2, quadW, botRowH, COLORS.blueBg, COLORS.blueBorder, 5);
    setFont(doc, 'bold', 7.2, COLORS.blue);
    doc.text('WHY IT IS BETTER', qx2 + 10, qy2 + 14);
    setFont(doc, 'normal', 7.9, COLORS.ink);
    doc.text(whyLines, qx2 + 10, qy2 + 26);

    y += outerH + 10;
  });

  if (page5BulletAudit.insufficientBulletsNote && y + 20 < SAFE_BOTTOM_Y) {
    setFont(doc, 'italic', 7.8, COLORS.muted);
    doc.text(
      wrapLines(doc, page5BulletAudit.insufficientBulletsNote, CONTENT_W, 2),
      MARGIN_X,
      y + 4
    );
  }

  drawFooter(doc, audit.candidateName, audit.reportId, 5);
}

function renderPage6ResultsBehindWork(doc: jsPDF, audit: ResumeAuditRecord) {
  const { page6ResultsBehindWork } = audit.report;
  let y = drawSubPageHeader(
    doc,
    6,
    'FIND THE RESULTS BEHIND YOUR WORK',
    'Profession-adapted outcome signals and legitimate internal sources to uncover verifiable metrics.'
  );

  const halfW = (CONTENT_W - 12) / 2;
  const gridH = 122;
  drawUiBulletCard(
    doc,
    MARGIN_X,
    y,
    halfW,
    gridH,
    '1. UX / CRAFT RESULTS',
    page6ResultsBehindWork.uxResults,
    COLORS.cardBg,
    COLORS.hairline,
    COLORS.blue,
    4,
    2
  );
  drawUiBulletCard(
    doc,
    MARGIN_X + halfW + 12,
    y,
    halfW,
    gridH,
    '2. PRODUCT RESULTS',
    page6ResultsBehindWork.productResults,
    COLORS.cardBg,
    COLORS.hairline,
    COLORS.blue,
    4,
    2
  );

  y += gridH + 12;

  drawUiBulletCard(
    doc,
    MARGIN_X,
    y,
    halfW,
    gridH,
    '3. BUSINESS RESULTS',
    page6ResultsBehindWork.businessResults,
    COLORS.cardBg,
    COLORS.hairline,
    COLORS.blue,
    4,
    2
  );
  drawUiBulletCard(
    doc,
    MARGIN_X + halfW + 12,
    y,
    halfW,
    gridH,
    '4. SCALE INDICATORS',
    page6ResultsBehindWork.scaleIndicators,
    COLORS.cardBg,
    COLORS.hairline,
    COLORS.blue,
    4,
    2
  );

  y += gridH + 18;

  // WHERE TO FIND THIS INFORMATION — 2-column card grid matching UI
  setFont(doc, 'bold', 8.2, COLORS.ink);
  doc.text('WHERE TO FIND THIS INFORMATION', MARGIN_X, y);
  y += 10;

  const sources = page6ResultsBehindWork.whereToFindInfo.slice(0, 4);
  for (let row = 0; row < Math.ceil(sources.length / 2); row += 1) {
    const pair = [sources[row * 2], sources[row * 2 + 1]].filter(Boolean);
    setFont(doc, 'normal', 7.9, COLORS.muted);
    const wrappedPair = pair.map((s) => wrapLines(doc, s.guidance, halfW - 24, 3));
    const srcRowH = Math.max(
      56,
      28 + Math.max(...wrappedPair.map((l) => l.length), 1) * 10.6 + 8
    );
    if (y + srcRowH > SAFE_BOTTOM_Y - 70) break;

    pair.forEach((src, colIdx) => {
      const sx = MARGIN_X + colIdx * (halfW + 12);
      drawCard(doc, sx, y, halfW, srcRowH, COLORS.white, COLORS.hairline, 6);
      setFont(doc, 'bold', 8, COLORS.blue);
      doc.text(wrapLines(doc, src.source, halfW - 24, 1)[0] ?? '', sx + 12, y + 17);
      setFont(doc, 'normal', 7.9, COLORS.muted);
      doc.text(wrappedPair[colIdx], sx + 12, y + 31);
    });

    y += srcRowH + 10;
  }

  y += 4;

  // NEVER MAKE UP A NUMBER Alert Banner with Vector Warning Icon
  if (y + 52 <= SAFE_BOTTOM_Y) {
    setFont(doc, 'normal', 8.3, COLORS.ink);
    const remLines = wrapLines(doc, page6ResultsBehindWork.reminderNote, CONTENT_W - 50, 3);
    const banH = Math.min(Math.max(58, 34 + remLines.length * 11.5), SAFE_BOTTOM_Y - y);
    drawCard(doc, MARGIN_X, y, CONTENT_W, banH, COLORS.roseBg, COLORS.roseBorder, 6);
    drawVectorAlertIcon(doc, MARGIN_X + 20, y + 20, COLORS.rose);
    setFont(doc, 'bold', 8.6, COLORS.rose);
    doc.text('NEVER MAKE UP A NUMBER', MARGIN_X + 34, y + 20);
    setFont(doc, 'normal', 8.3, COLORS.ink);
    doc.text(remLines, MARGIN_X + 34, y + 35);
  }

  drawFooter(doc, audit.candidateName, audit.reportId, 6);
}

function renderPage7AtsKeywords(doc: jsPDF, audit: ResumeAuditRecord) {
  const { page7AtsKeywords } = audit.report;
  let y = drawSubPageHeader(
    doc,
    7,
    'ATS & KEYWORD READINESS',
    'Structure, heading readability, date consistency, and missing keyword gaps.'
  );

  // Bordered 7-Row ATS Checklist matching UI
  const checks = page7AtsKeywords.checks.slice(0, 7);
  const chkMetas = checks.map((chk) => {
    setFont(doc, 'normal', 7.8, COLORS.muted);
    const detLines = wrapLines(doc, chk.detail, CONTENT_W - 234, 2);
    const h = Math.max(22, detLines.length * 10.2 + 9);
    return { chk, detLines, h };
  });

  const tableH = chkMetas.reduce((s, m) => s + m.h, 0);
  drawCard(doc, MARGIN_X, y, CONTENT_W, tableH, COLORS.white, COLORS.hairline, 6);

  let cy = y;
  chkMetas.forEach((m, idx) => {
    if (idx > 0) {
      doc.setDrawColor(COLORS.hairline[0], COLORS.hairline[1], COLORS.hairline[2]);
      doc.setLineWidth(0.45);
      doc.line(MARGIN_X, cy, PAGE_W - MARGIN_X, cy);
    }
    setFont(doc, 'bold', 7.9, COLORS.ink);
    doc.text(wrapLines(doc, m.chk.criterion, 138, 1)[0] ?? '', MARGIN_X + 12, cy + 13.5);

    setFont(doc, 'normal', 7.8, COLORS.muted);
    doc.text(m.detLines, MARGIN_X + 156, cy + 13.5);

    setFont(doc, 'bold', 7.4, diagnosticColor(m.chk.status));
    doc.text(m.chk.status, PAGE_W - MARGIN_X - 12, cy + 13.5, { align: 'right' });

    cy += m.h;
  });

  y += tableH + 14;

  // 2-Column Missing Keywords (Rose) vs Found Keywords (Emerald) matching UI
  const halfW = (CONTENT_W - 12) / 2;
  const splitH = 120;
  drawUiBulletCard(
    doc,
    MARGIN_X,
    y,
    halfW,
    splitH,
    'MISSING KEYWORDS – CRITICAL ATS GAPS',
    page7AtsKeywords.missingKeywordsCritical.length > 0
      ? page7AtsKeywords.missingKeywordsCritical
      : ['None flagged'],
    COLORS.roseBg,
    COLORS.roseBorder,
    COLORS.rose,
    5,
    2
  );
  drawUiBulletCard(
    doc,
    MARGIN_X + halfW + 12,
    y,
    halfW,
    splitH,
    'FOUND KEYWORDS ALREADY IN RESUME',
    page7AtsKeywords.foundKeywords,
    COLORS.greenBg,
    COLORS.greenBorder,
    COLORS.green,
    5,
    2
  );

  y += splitH + 14;

  // MUST-HAVE KEYWORDS CHECK — 4-column grid of crisp white keyword tiles matching UI
  const kwList = page7AtsKeywords.mustHaveKeywords.slice(0, 12);
  const kwCols = 4;
  const kwGap = 8;
  const kwRows = Math.max(1, Math.ceil(kwList.length / kwCols));
  const kwTileW = (CONTENT_W - 24 - kwGap * (kwCols - 1)) / kwCols;
  const kwTileH = 22;
  const kwBoxH = 30 + kwRows * kwTileH + Math.max(0, kwRows - 1) * 6 + 10;

  if (y + kwBoxH <= SAFE_BOTTOM_Y - 58) {
    drawCard(doc, MARGIN_X, y, CONTENT_W, kwBoxH, COLORS.cardBg, COLORS.hairline, 6);
    setFont(doc, 'bold', 7.9, COLORS.blue);
    doc.text('MUST-HAVE KEYWORDS CHECK', MARGIN_X + 12, y + 17);

    kwList.forEach((kw, idx) => {
      const col = idx % kwCols;
      const row = Math.floor(idx / kwCols);
      const tx = MARGIN_X + 12 + col * (kwTileW + kwGap);
      const ty = y + 26 + row * (kwTileH + 6);

      drawCard(doc, tx, ty, kwTileW, kwTileH, COLORS.white, COLORS.hairline, 4);
      setFont(doc, 'normal', 7.4, COLORS.ink);
      doc.text(wrapLines(doc, kw.keyword, kwTileW - 44, 1)[0] ?? '', tx + 7, ty + 13.5);

      const isFound = kw.status === 'Found';
      setFont(doc, 'bold', 6.9, isFound ? COLORS.green : COLORS.rose);
      doc.text(kw.status, tx + kwTileW - 7, ty + 13.5, { align: 'right' });
    });

    y += kwBoxH + 12;
  }

  // Keyword Integration Rule & Example
  if (y + 44 <= SAFE_BOTTOM_Y) {
    setFont(doc, 'normal', 8.2, COLORS.ink);
    const ruleLines = wrapLines(doc, page7AtsKeywords.integrationRuleAndExample, CONTENT_W - 26, 4);
    const rH = Math.min(Math.max(52, 34 + ruleLines.length * 11.2), SAFE_BOTTOM_Y - y);
    drawCard(doc, MARGIN_X, y, CONTENT_W, rH, COLORS.blueBg, COLORS.blueBorder, 6);
    setFont(doc, 'bold', 8, COLORS.blue);
    doc.text('KEYWORD INTEGRATION RULE & EXAMPLE', MARGIN_X + 13, y + 18);
    setFont(doc, 'normal', 8.2, COLORS.ink);
    doc.text(ruleLines, MARGIN_X + 13, y + 32);
  }

  drawFooter(doc, audit.candidateName, audit.reportId, 7);
}

function renderPage8WritingQuality(doc: jsPDF, audit: ResumeAuditRecord) {
  const { page8WritingQuality } = audit.report;
  let y = drawSubPageHeader(
    doc,
    8,
    'WRITING & CONTENT QUALITY',
    'Grammar, spelling audit, action verb strength, specificity, tone, and consistency.'
  );

  // Bordered 7-Row Writing Checks Table matching UI
  const checks = page8WritingQuality.checks.slice(0, 7);
  const chkMetas = checks.map((chk) => {
    setFont(doc, 'normal', 7.7, COLORS.muted);
    const detLines = wrapLines(doc, chk.detail, CONTENT_W - 234, 2);
    const h = Math.max(21, detLines.length * 10 + 9);
    return { chk, detLines, h };
  });

  const tableH = chkMetas.reduce((s, m) => s + m.h, 0);
  drawCard(doc, MARGIN_X, y, CONTENT_W, tableH, COLORS.white, COLORS.hairline, 6);

  let cy = y;
  chkMetas.forEach((m, idx) => {
    if (idx > 0) {
      doc.setDrawColor(COLORS.hairline[0], COLORS.hairline[1], COLORS.hairline[2]);
      doc.setLineWidth(0.45);
      doc.line(MARGIN_X, cy, PAGE_W - MARGIN_X, cy);
    }
    setFont(doc, 'bold', 7.8, COLORS.ink);
    doc.text(wrapLines(doc, m.chk.dimension, 138, 1)[0] ?? '', MARGIN_X + 12, cy + 13);

    setFont(doc, 'normal', 7.7, COLORS.muted);
    doc.text(m.detLines, MARGIN_X + 156, cy + 13);

    setFont(doc, 'bold', 7.3, diagnosticColor(m.chk.status));
    doc.text(m.chk.status, PAGE_W - MARGIN_X - 12, cy + 13, { align: 'right' });

    cy += m.h;
  });

  y += tableH + 12;

  // SPELLING & TERMINOLOGY VERIFICATION card (strictly wrapped + check icon)
  const sp = page8WritingQuality.spellingAudit;
  const spBg = sp.cleanLexiconPass ? COLORS.greenBg : COLORS.amberBg;
  const spBorder = sp.cleanLexiconPass ? COLORS.greenBorder : COLORS.amberBorder;
  const spAccent = sp.cleanLexiconPass ? COLORS.green : COLORS.amber;

  const spCombined = `${sp.lexiconSummary}  ${dotSep()}  ${sp.taxonomySummary}  ${dotSep()}  ${sp.typoRiskText}`;
  setFont(doc, 'normal', 7.8, COLORS.ink);
  const spBodyLines = wrapLines(doc, spCombined, CONTENT_W - 26, 3);

  let spBottomLines: string[] = [];
  if (sp.defectsFound.length > 0) {
    const defText = sp.defectsFound
      .slice(0, 3)
      .map((d) => `"${d.original}" ${arrowGlyph()} "${d.correction}"`)
      .join(`   ${dotSep()}   `);
    setFont(doc, 'bold', 7.5, COLORS.rose);
    spBottomLines = wrapLines(doc, `Corrections: ${defText}`, CONTENT_W - 26, 2);
  }

  const spH =
    32 +
    spBodyLines.length * 10.6 +
    (spBottomLines.length > 0 ? 6 + spBottomLines.length * 10.5 : 0) +
    8;
  drawCard(doc, MARGIN_X, y, CONTENT_W, spH, spBg, spBorder, 6);

  drawVectorCheckIcon(doc, MARGIN_X + 18, y + 15.5, spAccent);
  setFont(doc, 'bold', 8, COLORS.ink);
  doc.text('SPELLING & TERMINOLOGY VERIFICATION', MARGIN_X + 29, y + 18);
  setFont(doc, 'bold', 7.4, spAccent);
  doc.text(cleanText(sp.statusLabel), PAGE_W - MARGIN_X - 12, y + 18, { align: 'right' });

  setFont(doc, 'normal', 7.8, COLORS.ink);
  doc.text(spBodyLines, MARGIN_X + 13, y + 32);

  if (spBottomLines.length > 0) {
    setFont(doc, 'bold', 7.5, COLORS.rose);
    doc.text(spBottomLines, MARGIN_X + 13, y + 34 + spBodyLines.length * 10.6 + 4);
  }

  y += spH + 12;

  // Side-by-side matched-height Action Verb Upgrades + Before & After Examples (matches UI!)
  const halfW = (CONTENT_W - 12) / 2;
  const colInnerW = halfW - 24;

  const verbs = page8WritingQuality.actionVerbUpgrades.slice(0, 4);
  const verbEntries = verbs.map((v) => {
    setFont(doc, 'normal', 7.7, COLORS.rose);
    const wLines = wrapLines(doc, cleanText(v.weakVerb), colInnerW, 2);
    setFont(doc, 'bold', 7.7, COLORS.green);
    const sLines = wrapLines(doc, `${arrowGlyph()} ${cleanText(v.strongerAlternatives)}`, colInnerW, 3);
    const h = wLines.length * 10 + sLines.length * 10 + 9;
    return { wLines, sLines, h };
  });

  const examples = page8WritingQuality.beforeAfterExamples.slice(0, 2);
  const exEntries = examples.map((ex) => {
    setFont(doc, 'normal', 7.7, COLORS.muted);
    const bLines = wrapLines(doc, `Before: ${ex.before}`, colInnerW, 4);
    setFont(doc, 'normal', 7.7, COLORS.ink);
    const aLines = wrapLines(doc, `After: ${ex.after}`, colInnerW, 4);
    const h = bLines.length * 10.2 + aLines.length * 10.2 + 12;
    return { bLines, aLines, h };
  });

  const leftNeed = 32 + verbEntries.reduce((s, e) => s + e.h, 0) + 6;
  const rightNeed = 32 + exEntries.reduce((s, e) => s + e.h, 0) + 6;
  const splitCardH = Math.min(
    Math.max(120, leftNeed, rightNeed),
    Math.max(110, SAFE_BOTTOM_Y - y - 62)
  );

  // Left card: ACTION VERB UPGRADES
  drawCard(doc, MARGIN_X, y, halfW, splitCardH, COLORS.cardBg, COLORS.hairline, 6);
  setFont(doc, 'bold', 7.9, COLORS.blue);
  doc.text('ACTION VERB UPGRADES', MARGIN_X + 12, y + 17);

  let vy = y + 31;
  verbEntries.forEach((ve) => {
    if (vy + ve.h > y + splitCardH - 4) return;
    setFont(doc, 'normal', 7.7, COLORS.rose);
    doc.text(ve.wLines, MARGIN_X + 12, vy);
    // Subtle strikethrough on first weak line matching UI
    const strikeW = Math.min(colInnerW, doc.getTextWidth(ve.wLines[0] ?? ''));
    if (strikeW > 0) {
      doc.setDrawColor(COLORS.rose[0], COLORS.rose[1], COLORS.rose[2]);
      doc.setLineWidth(0.5);
      doc.line(MARGIN_X + 12, vy - 2.6, MARGIN_X + 12 + strikeW, vy - 2.6);
    }
    vy += ve.wLines.length * 10 + 1;
    setFont(doc, 'bold', 7.7, COLORS.green);
    doc.text(ve.sLines, MARGIN_X + 12, vy);
    vy += ve.sLines.length * 10 + 7;
  });

  // Right card: BEFORE & AFTER EXAMPLES
  const rx = MARGIN_X + halfW + 12;
  drawCard(doc, rx, y, halfW, splitCardH, COLORS.cardBg, COLORS.hairline, 6);
  setFont(doc, 'bold', 7.9, COLORS.ink);
  doc.text('BEFORE & AFTER EXAMPLES', rx + 12, y + 17);

  let ey = y + 31;
  exEntries.forEach((ee) => {
    if (ey + ee.h > y + splitCardH - 4) return;
    setFont(doc, 'normal', 7.7, COLORS.muted);
    doc.text(ee.bLines, rx + 12, ey);
    ey += ee.bLines.length * 10.2 + 3;
    setFont(doc, 'normal', 7.7, COLORS.ink);
    doc.text(ee.aLines, rx + 12, ey);
    ey += ee.aLines.length * 10.2 + 9;
  });

  y += splitCardH + 12;

  // CORE WRITING RULE
  if (y + 38 <= SAFE_BOTTOM_Y) {
    setFont(doc, 'normal', 8.2, COLORS.ink);
    const rLines = wrapLines(doc, page8WritingQuality.writingRule, CONTENT_W - 26, 3);
    const wH = Math.min(Math.max(46, 30 + rLines.length * 11), SAFE_BOTTOM_Y - y);
    drawCard(doc, MARGIN_X, y, CONTENT_W, wH, COLORS.blueBg, COLORS.blueBorder, 6);
    setFont(doc, 'bold', 7.9, COLORS.blue);
    doc.text('CORE WRITING RULE', MARGIN_X + 13, y + 17);
    setFont(doc, 'normal', 8.2, COLORS.ink);
    doc.text(rLines, MARGIN_X + 13, y + 31);
  }

  drawFooter(doc, audit.candidateName, audit.reportId, 8);
}

function renderPage9CareerMap(doc: jsPDF, audit: ResumeAuditRecord) {
  const { page9CareerMap } = audit.report;
  let y = drawSubPageHeader(
    doc,
    9,
    'CAREER OPPORTUNITY MAP',
    'Personalized market tiers and target role pathways grounded strictly in your verified skills.'
  );

  // Amber Note Banner matching UI
  setFont(doc, 'normal', 7.8, COLORS.amber);
  const discLines = wrapLines(doc, `Note: ${page9CareerMap.disclaimer}`, CONTENT_W - 24, 2);
  const discH = Math.max(26, 14 + discLines.length * 10);
  drawCard(doc, MARGIN_X, y, CONTENT_W, discH, COLORS.amberBg, COLORS.amberBorder, 6);
  doc.text(discLines, MARGIN_X + 12, y + 16);
  y += discH + 12;

  // 2-Column Candidate Skillset Cards matching UI
  const halfW = (CONTENT_W - 12) / 2;
  const pSkills =
    page9CareerMap.candidateSkillset.primarySkills.join(` ${dotSep()} `) || 'Not Mentioned';
  const dTools =
    page9CareerMap.candidateSkillset.domainTools.join(` ${dotSep()} `) || 'Not Mentioned';

  setFont(doc, 'normal', 8, COLORS.ink);
  const pLines = wrapLines(doc, pSkills, halfW - 24, 3);
  const dLines = wrapLines(doc, dTools, halfW - 24, 3);
  const skillCardH = Math.max(58, 30 + Math.max(pLines.length, dLines.length) * 10.8 + 8);

  drawCard(doc, MARGIN_X, y, halfW, skillCardH, COLORS.cardBg, COLORS.hairline, 6);
  setFont(doc, 'bold', 7.7, COLORS.blue);
  doc.text(
    wrapLines(doc, cleanText(page9CareerMap.candidateSkillset.primarySkillsLabel).toUpperCase(), halfW - 24, 1)[0] ?? '',
    MARGIN_X + 12,
    y + 17
  );
  setFont(doc, 'normal', 8, COLORS.ink);
  doc.text(pLines, MARGIN_X + 12, y + 31);

  drawCard(doc, MARGIN_X + halfW + 12, y, halfW, skillCardH, COLORS.cardBg, COLORS.hairline, 6);
  setFont(doc, 'bold', 7.7, COLORS.ink);
  doc.text(
    wrapLines(doc, cleanText(page9CareerMap.candidateSkillset.domainToolsLabel).toUpperCase(), halfW - 24, 1)[0] ?? '',
    MARGIN_X + halfW + 24,
    y + 17
  );
  setFont(doc, 'normal', 8, COLORS.ink);
  doc.text(dLines, MARGIN_X + halfW + 24, y + 31);

  y += skillCardH + 14;

  // Bordered 4-Column Company Tiers & Fit Table (Tier & Company Type | Current Fit | Main Requirement | Rationale)
  const tiers = page9CareerMap.companyTiers.slice(0, 4);
  const tierMetas = tiers.map((t) => {
    setFont(doc, 'normal', 7.5, COLORS.muted);
    const ctLines = wrapLines(doc, t.companyType, 132, 2);
    setFont(doc, 'normal', 7.7, COLORS.ink);
    const reqLines = wrapLines(doc, t.mainRequirement, 148, 3);
    setFont(doc, 'normal', 7.6, COLORS.muted);
    const ratLines = wrapLines(doc, t.reason, CONTENT_W - 392, 3);
    const maxL = Math.max(1 + ctLines.length, reqLines.length, ratLines.length);
    const h = Math.max(32, 12 + maxL * 10.2 + 8);
    return { t, ctLines, reqLines, ratLines, h };
  });

  const thH = 24;
  const tbodyH = tierMetas.reduce((s, m) => s + m.h, 0);
  drawCard(doc, MARGIN_X, y, CONTENT_W, thH + tbodyH, COLORS.white, COLORS.hairline, 6);
  fillRect(doc, MARGIN_X + 0.5, y + 0.5, CONTENT_W - 1, thH, COLORS.cardBg, 5);
  doc.setDrawColor(COLORS.hairline[0], COLORS.hairline[1], COLORS.hairline[2]);
  doc.setLineWidth(0.6);
  doc.line(MARGIN_X, y + thH, PAGE_W - MARGIN_X, y + thH);

  setFont(doc, 'bold', 7.2, COLORS.muted);
  doc.text('TIER & COMPANY TYPE', MARGIN_X + 10, y + 15);
  doc.text('CURRENT FIT', MARGIN_X + 150, y + 15);
  doc.text('MAIN REQUIREMENT', MARGIN_X + 226, y + 15);
  doc.text('RATIONALE', MARGIN_X + 382, y + 15);

  let ty = y + thH;
  tierMetas.forEach((m, idx) => {
    if (idx > 0) {
      doc.setDrawColor(COLORS.hairline[0], COLORS.hairline[1], COLORS.hairline[2]);
      doc.setLineWidth(0.45);
      doc.line(MARGIN_X, ty, PAGE_W - MARGIN_X, ty);
    }
    setFont(doc, 'bold', 7.9, COLORS.ink);
    doc.text(wrapLines(doc, m.t.tier, 132, 1)[0] ?? '', MARGIN_X + 10, ty + 14);
    setFont(doc, 'normal', 7.5, COLORS.muted);
    doc.text(m.ctLines, MARGIN_X + 10, ty + 25);

    setFont(doc, 'bold', 7.4, fitColor(m.t.fitLevel));
    doc.text(wrapLines(doc, m.t.fitLevel, 68, 1)[0] ?? '', MARGIN_X + 150, ty + 14);

    setFont(doc, 'normal', 7.7, COLORS.ink);
    doc.text(m.reqLines, MARGIN_X + 226, ty + 14);

    setFont(doc, 'normal', 7.6, COLORS.muted);
    doc.text(m.ratLines, MARGIN_X + 382, ty + 14);

    ty += m.h;
  });

  y += thH + tbodyH + 14;

  // 3-Column Target Roles Grid matching UI (Priority Targets, Stretch Targets, Experimental Targets)
  const colGap = 10;
  const colW = (CONTENT_W - colGap * 2) / 3;
  const rolesH = Math.max(116, Math.min(182, SAFE_BOTTOM_Y - y));
  if (rolesH >= 96) {
    drawUiBulletCard(
      doc,
      MARGIN_X,
      y,
      colW,
      rolesH,
      'PRIORITY TARGETS',
      page9CareerMap.targetRoles.priorityTargets,
      COLORS.greenBg,
      COLORS.greenBorder,
      COLORS.green,
      5,
      3
    );
    drawUiBulletCard(
      doc,
      MARGIN_X + colW + colGap,
      y,
      colW,
      rolesH,
      'STRETCH TARGETS',
      page9CareerMap.targetRoles.stretchTargets,
      COLORS.amberBg,
      COLORS.amberBorder,
      COLORS.amber,
      5,
      3
    );
    drawUiBulletCard(
      doc,
      MARGIN_X + (colW + colGap) * 2,
      y,
      colW,
      rolesH,
      'EXPERIMENTAL TARGETS',
      page9CareerMap.targetRoles.experimentalTargets,
      COLORS.blueBg,
      COLORS.blueBorder,
      COLORS.blue,
      5,
      3
    );
  }

  drawFooter(doc, audit.candidateName, audit.reportId, 9);
}

function renderPage10MarketReadiness(doc: jsPDF, audit: ResumeAuditRecord) {
  const { page10MarketReadiness } = audit.report;
  let y = drawSubPageHeader(
    doc,
    10,
    'MARKET & ROLE READINESS',
    page10MarketReadiness.subtitle ||
      `How well the current profile matches common ${audit.resolvedTargetRole} expectations.`
  );

  // Bordered 4-Column Readiness Table matching UI
  const rows = page10MarketReadiness.readinessTable.slice(0, 6);
  const rowMetas = rows.map((r) => {
    setFont(doc, 'bold', 7.8, COLORS.ink);
    const areaLines = wrapLines(doc, r.area, 120, 2);
    setFont(doc, 'normal', 7.7, COLORS.muted);
    const lookLines = wrapLines(doc, r.companiesLookFor, 174, 3);
    setFont(doc, 'normal', 7.7, COLORS.ink);
    const curLines = wrapLines(doc, r.currentProfile, 124, 3);
    const maxL = Math.max(areaLines.length, lookLines.length, curLines.length);
    const h = Math.max(28, 12 + maxL * 10.2 + 7);
    return { r, areaLines, lookLines, curLines, h };
  });

  const thH = 24;
  const tbodyH = rowMetas.reduce((s, m) => s + m.h, 0);
  drawCard(doc, MARGIN_X, y, CONTENT_W, thH + tbodyH, COLORS.white, COLORS.hairline, 6);
  fillRect(doc, MARGIN_X + 0.5, y + 0.5, CONTENT_W - 1, thH, COLORS.cardBg, 5);
  doc.setDrawColor(COLORS.hairline[0], COLORS.hairline[1], COLORS.hairline[2]);
  doc.setLineWidth(0.6);
  doc.line(MARGIN_X, y + thH, PAGE_W - MARGIN_X, y + thH);

  setFont(doc, 'bold', 7.2, COLORS.muted);
  doc.text('EVALUATION AREA', MARGIN_X + 10, y + 15);
  doc.text('WHAT COMPANIES LOOK FOR', MARGIN_X + 138, y + 15);
  doc.text('CURRENT PROFILE', MARGIN_X + 324, y + 15);
  doc.text('GAP STATUS', MARGIN_X + 460, y + 15);

  let ry = y + thH;
  rowMetas.forEach((m, idx) => {
    if (idx > 0) {
      doc.setDrawColor(COLORS.hairline[0], COLORS.hairline[1], COLORS.hairline[2]);
      doc.setLineWidth(0.45);
      doc.line(MARGIN_X, ry, PAGE_W - MARGIN_X, ry);
    }
    setFont(doc, 'bold', 7.8, COLORS.ink);
    doc.text(m.areaLines, MARGIN_X + 10, ry + 14);
    setFont(doc, 'normal', 7.7, COLORS.muted);
    doc.text(m.lookLines, MARGIN_X + 138, ry + 14);
    setFont(doc, 'normal', 7.7, COLORS.ink);
    doc.text(m.curLines, MARGIN_X + 324, ry + 14);
    setFont(doc, 'bold', 7.7, gapColor(m.r.gapStatus));
    doc.text(cleanText(m.r.gapStatus), MARGIN_X + 460, ry + 14);

    ry += m.h;
  });

  y += thH + tbodyH + 14;

  const rolesText =
    page10MarketReadiness.mostSuitableRoles.length > 0
      ? page10MarketReadiness.mostSuitableRoles.join(`  ${bulletChar()}  `)
      : audit.resolvedTargetRole;
  setFont(doc, 'normal', 8.3, COLORS.ink);
  const rLines = wrapLines(doc, rolesText, CONTENT_W - 26, 3);
  const rH = Math.max(54, 34 + rLines.length * 11.4);

  const halfW = (CONTENT_W - 12) / 2;
  const splitH = Math.max(115, Math.min(176, SAFE_BOTTOM_Y - y - rH - 14));
  drawUiBulletCard(
    doc,
    MARGIN_X,
    y,
    halfW,
    splitH,
    'READY NOW',
    page10MarketReadiness.readyNow,
    COLORS.greenBg,
    COLORS.greenBorder,
    COLORS.green,
    4,
    3
  );
  drawUiBulletCard(
    doc,
    MARGIN_X + halfW + 12,
    y,
    halfW,
    splitH,
    'NEEDS MORE WORK',
    page10MarketReadiness.needsMoreWork,
    COLORS.amberBg,
    COLORS.amberBorder,
    COLORS.amber,
    4,
    3
  );

  y += splitH + 14;

  if (y + rH <= SAFE_BOTTOM_Y) {
    drawCard(doc, MARGIN_X, y, CONTENT_W, rH, COLORS.blueBg, COLORS.blueBorder, 6);
    setFont(doc, 'bold', 8, COLORS.blue);
    doc.text('MOST SUITABLE ROLES RIGHT NOW', MARGIN_X + 13, y + 18);
    setFont(doc, 'normal', 8.3, COLORS.ink);
    doc.text(rLines, MARGIN_X + 13, y + 34);
  }

  drawFooter(doc, audit.candidateName, audit.reportId, 10);
}

function renderPage11ActionPlan(doc: jsPDF, audit: ResumeAuditRecord) {
  const { page11ActionPlan } = audit.report;
  let y = drawSubPageHeader(
    doc,
    11,
    'YOUR NEXT ACTION PLAN',
    'Structured 4-stage roadmap and top 5 ranked improvements to elevate resume effectiveness.'
  );

  // 2x2 Grid of Stage Cards matching UI Page 11
  const halfW = (CONTENT_W - 12) / 2;
  const stages = page11ActionPlan.stages.slice(0, 4);
  for (let row = 0; row < Math.ceil(stages.length / 2); row += 1) {
    const pair = [stages[row * 2], stages[row * 2 + 1]].filter(Boolean);
    const metas = pair.map((st) => {
      setFont(doc, 'bold', 8.1, COLORS.ink);
      const actLines = wrapLines(doc, st.actionText, halfW - 24, 2);
      setFont(doc, 'normal', 7.6, COLORS.muted);
      const bLines = st.bullets
        .slice(0, 2)
        .flatMap((b) => wrapLines(doc, `${bulletChar()} ${b}`, halfW - 24, 2));
      const h = 28 + actLines.length * 10.6 + (bLines.length > 0 ? 4 + bLines.length * 10 : 0) + 8;
      return { st, actLines, bLines, h };
    });

    const rowH = Math.max(88, ...metas.map((m) => m.h));
    if (y + rowH > SAFE_BOTTOM_Y - 220) break;

    metas.forEach((m, colIdx) => {
      const sx = MARGIN_X + colIdx * (halfW + 12);
      drawCard(doc, sx, y, halfW, rowH, COLORS.cardBg, COLORS.hairline, 6);
      setFont(doc, 'bold', 7.6, COLORS.blue);
      doc.text(`STAGE 0${m.st.stageNumber}  ${dotSep()}  ${m.st.title}`, sx + 12, y + 17);
      setFont(doc, 'bold', 8.1, COLORS.ink);
      doc.text(m.actLines, sx + 12, y + 31);
      if (m.bLines.length > 0) {
        setFont(doc, 'normal', 7.6, COLORS.muted);
        doc.text(m.bLines, sx + 12, y + 33 + m.actLines.length * 10.6 + 2);
      }
    });

    y += rowH + 10;
  }

  y += 4;

  // Bordered TOP 5 ACTIONS List with Solid Royal Blue Numbered Square Badges matching UI
  const actions = page11ActionPlan.top5Actions.slice(0, 5);
  const actMetas = actions.map((act) => {
    setFont(doc, 'bold', 8.1, COLORS.ink);
    const tLines = wrapLines(doc, act.title, CONTENT_W - 56, 1);
    setFont(doc, 'normal', 7.7, COLORS.muted);
    const dLines = act.actionDetail ? wrapLines(doc, act.actionDetail, CONTENT_W - 56, 2) : [];
    const h = 14 + tLines.length * 10.5 + (dLines.length > 0 ? dLines.length * 10.2 + 2 : 0) + 6;
    return { act, tLines, dLines, h };
  });

  const thH = 24;
  const tbodyH = actMetas.reduce((s, m) => s + m.h, 0);
  const boxH = thH + tbodyH;

  if (y + boxH <= SAFE_BOTTOM_Y - 56) {
    drawCard(doc, MARGIN_X, y, CONTENT_W, boxH, COLORS.white, COLORS.hairline, 6);
    fillRect(doc, MARGIN_X + 0.5, y + 0.5, CONTENT_W - 1, thH, COLORS.cardBg, 5);
    doc.setDrawColor(COLORS.hairline[0], COLORS.hairline[1], COLORS.hairline[2]);
    doc.setLineWidth(0.6);
    doc.line(MARGIN_X, y + thH, PAGE_W - MARGIN_X, y + thH);

    setFont(doc, 'bold', 7.8, COLORS.ink);
    doc.text('TOP 5 ACTIONS', MARGIN_X + 12, y + 15.5);

    let ay = y + thH;
    actMetas.forEach((m, idx) => {
      if (idx > 0) {
        doc.setDrawColor(COLORS.hairline[0], COLORS.hairline[1], COLORS.hairline[2]);
        doc.setLineWidth(0.45);
        doc.line(MARGIN_X, ay, PAGE_W - MARGIN_X, ay);
      }
      fillRect(doc, MARGIN_X + 12, ay + 8, 17, 17, COLORS.blue, 4);
      setFont(doc, 'bold', 8, COLORS.white);
      doc.text(String(m.act.rank), MARGIN_X + 20.5, ay + 19.5, { align: 'center' });

      setFont(doc, 'bold', 8.1, COLORS.ink);
      doc.text(m.tLines, MARGIN_X + 38, ay + 15);
      if (m.dLines.length > 0) {
        setFont(doc, 'normal', 7.7, COLORS.muted);
        doc.text(m.dLines, MARGIN_X + 38, ay + 26.5);
      }

      ay += m.h;
    });

    y += boxH + 12;
  }

  // FINAL TAKEAWAY blue executive card
  if (y + 46 <= SAFE_BOTTOM_Y) {
    setFont(doc, 'normal', 8.3, COLORS.ink);
    const ftLines = wrapLines(doc, page11ActionPlan.finalTakeaway, CONTENT_W - 26, 4);
    const ftH = Math.min(Math.max(54, 34 + ftLines.length * 11.4), SAFE_BOTTOM_Y - y);
    drawCard(doc, MARGIN_X, y, CONTENT_W, ftH, COLORS.blueBg, COLORS.blueBorder, 6);
    setFont(doc, 'bold', 8, COLORS.blue);
    doc.text('FINAL TAKEAWAY', MARGIN_X + 13, y + 18);
    setFont(doc, 'normal', 8.3, COLORS.ink);
    doc.text(ftLines, MARGIN_X + 13, y + 32);
  }

  drawFooter(doc, audit.candidateName, audit.reportId, 11);
}

function buildDocumentWithAssets(
  audit: ResumeAuditRecord,
  assets: PdfVisualAssets
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  activeFontFamily = 'helvetica';
  hasUnicodeFont = false;

  if (assets.fontFamily === 'UXDVaultSans' && assets.regularB64 && assets.boldB64) {
    try {
      doc.addFileToVFS('UXDVaultSans-Regular.ttf', assets.regularB64);
      doc.addFont('UXDVaultSans-Regular.ttf', 'UXDVaultSans', 'normal');
      doc.addFileToVFS('UXDVaultSans-Bold.ttf', assets.boldB64);
      doc.addFont('UXDVaultSans-Bold.ttf', 'UXDVaultSans', 'bold');
      if (assets.italicB64) {
        doc.addFileToVFS('UXDVaultSans-Italic.ttf', assets.italicB64);
        doc.addFont('UXDVaultSans-Italic.ttf', 'UXDVaultSans', 'italic');
      }
      activeFontFamily = 'UXDVaultSans';
      hasUnicodeFont = true;
    } catch {
      activeFontFamily = 'helvetica';
      hasUnicodeFont = false;
    }
  }

  renderPage1Overview(doc, audit, assets.logoPngDataUrl);

  doc.addPage('a4', 'portrait');
  renderPage2RecruiterView(doc, audit);

  doc.addPage('a4', 'portrait');
  renderPage3Positioning(doc, audit);

  doc.addPage('a4', 'portrait');
  renderPage4ExperienceImpact(doc, audit);

  doc.addPage('a4', 'portrait');
  renderPage5BulletAudit(doc, audit);

  doc.addPage('a4', 'portrait');
  renderPage6ResultsBehindWork(doc, audit);

  doc.addPage('a4', 'portrait');
  renderPage7AtsKeywords(doc, audit);

  doc.addPage('a4', 'portrait');
  renderPage8WritingQuality(doc, audit);

  doc.addPage('a4', 'portrait');
  renderPage9CareerMap(doc, audit);

  doc.addPage('a4', 'portrait');
  renderPage10MarketReadiness(doc, audit);

  doc.addPage('a4', 'portrait');
  renderPage11ActionPlan(doc, audit);

  return doc;
}

export function buildResumeAuditPdfDocumentSync(
  audit: ResumeAuditRecord,
  assets?: PdfVisualAssets
): jsPDF {
  return buildDocumentWithAssets(
    audit,
    assets ?? {
      fontFamily: 'helvetica',
      regularB64: null,
      boldB64: null,
      italicB64: null,
      logoPngDataUrl: null,
    }
  );
}

export async function buildResumeAuditPdfDocument(
  audit: ResumeAuditRecord
): Promise<jsPDF> {
  const assets = await preloadPdfAssets();
  return buildDocumentWithAssets(audit, assets);
}

export async function buildResumeAuditPdfBlobUrl(
  audit: ResumeAuditRecord
): Promise<string> {
  const doc = await buildResumeAuditPdfDocument(audit);
  const blob = doc.output('blob');
  return URL.createObjectURL(blob);
}

export function getResumeAuditPdfFilename(audit: ResumeAuditRecord): string {
  const safeName =
    (audit.candidateName || 'Candidate')
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Candidate';
  return `UXD_Vault_Resume_Audit_Report_${safeName}_${audit.reportId}.pdf`;
}

export async function downloadResumeAuditPdf(
  audit: ResumeAuditRecord
): Promise<void> {
  const doc = await buildResumeAuditPdfDocument(audit);
  doc.save(getResumeAuditPdfFilename(audit));
}
