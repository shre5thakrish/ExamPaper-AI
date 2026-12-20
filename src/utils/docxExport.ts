import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TabStopType,
  TextRun,
  UnderlineType,
  WidthType,
} from 'docx';
import type {
  AnswerKeyData,
  LayoutMode,
  NepaliExportMode,
  PaperFontId,
  SpacingLevel,
} from '../types/exam';
import { splitByScript, unicodeToPreeti } from './unicodeToPreeti';

type DocxAlignment = (typeof AlignmentType)[keyof typeof AlignmentType];
type DocxBlock = Paragraph | Table;

interface RunFormat {
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
  fontSizeHalfPts?: number;
  highlightColor?: string;
  color?: string;
}

interface ExportContext {
  font: PaperFontId;
  nepaliMode: NepaliExportMode;
  layoutMode: LayoutMode;
  spacing: SpacingLevel;
  contentWidthDxa: number;
  scaleFactor: number;
}

const NONE_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const SOLID_BORDER = { style: BorderStyle.SINGLE, size: 6, color: '334155' };
const THIN_RULE = { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' };
const THICK_RULE = { style: BorderStyle.SINGLE, size: 12, color: '0F172A' };
const DASHED_CUT_BORDER = { style: BorderStyle.DASHED, size: 6, color: '94A3B8' };

const SPACING_CONFIG: Record<
  SpacingLevel,
  { line: number; qPadTop: number; qPadBottom: number; secBefore: number; secAfter: number; pAfter: number }
> = {
  compact: { line: 230, qPadTop: 22, qPadBottom: 22, secBefore: 120, secAfter: 40, pAfter: 20 },
  normal: { line: 276, qPadTop: 45, qPadBottom: 45, secBefore: 220, secAfter: 70, pAfter: 40 },
  spacious: { line: 340, qPadTop: 80, qPadBottom: 80, secBefore: 300, secAfter: 100, pAfter: 72 },
};

function getWordFontSpec(fontName: string) {
  return {
    ascii: fontName,
    hAnsi: fontName,
    cs: fontName,
    eastAsia: fontName,
  };
}

function getLatinFontForPreetiMode(font: PaperFontId): string {
  return font === 'Noto Sans Devanagari' ? 'Times New Roman' : font;
}

function buildTextRunsFromString(
  rawText: string,
  ctx: ExportContext,
  format: RunFormat
): TextRun[] {
  const size = Math.max(
    14,
    Math.round((format.fontSizeHalfPts ?? 22) * ctx.scaleFactor)
  );
  const shared = {
    bold: format.bold,
    italics: format.italics,
    underline: format.underline ? { type: UnderlineType.SINGLE } : undefined,
    size,
    color: format.color ?? '0F172A',
    shading: format.highlightColor
      ? { type: ShadingType.CLEAR, color: 'auto', fill: format.highlightColor }
      : undefined,
  };

  if (ctx.nepaliMode === 'preeti') {
    const segments = splitByScript(rawText);
    const latinFont = getWordFontSpec(getLatinFontForPreetiMode(ctx.font));
    const preetiFont = getWordFontSpec('Preeti');
    return segments
      .filter((seg) => seg.text.length > 0)
      .map((seg) =>
        new TextRun({
          ...shared,
          text: seg.isDevanagari ? unicodeToPreeti(seg.text) : seg.text,
          font: seg.isDevanagari ? preetiFont : latinFont,
        })
      );
  }

  return [
    new TextRun({
      ...shared,
      text: rawText,
      font: getWordFontSpec(ctx.font),
    }),
  ];
}

function mapAlignment(el: HTMLElement): DocxAlignment {
  const raw = (el.style.textAlign || el.getAttribute('align') || '').toLowerCase();
  if (raw === 'center') return AlignmentType.CENTER;
  if (raw === 'right') return AlignmentType.RIGHT;
  if (raw === 'justify') return AlignmentType.JUSTIFIED;
  if (el.classList.contains('exam-header-block') || el.classList.contains('exam-end-mark')) {
    return AlignmentType.CENTER;
  }
  if (el.classList.contains('q-marks')) {
    return AlignmentType.RIGHT;
  }
  return AlignmentType.LEFT;
}

function parseFontSizeHalfPts(el: HTMLElement, fallback: number): number {
  const sizeAttr = el.getAttribute('size');
  if (sizeAttr) {
    const map: Record<string, number> = {
      '1': 16,
      '2': 20,
      '3': 22,
      '4': 26,
      '5': 32,
      '6': 40,
      '7': 48,
    };
    if (map[sizeAttr]) return map[sizeAttr];
  }
  const inline = el.style.fontSize;
  if (inline) {
    if (inline.endsWith('pt')) return Math.round(parseFloat(inline) * 2);
    if (inline.endsWith('px')) return Math.round(parseFloat(inline) * 0.75 * 2);
    if (inline.endsWith('em')) return Math.round(parseFloat(inline) * fallback);
  }
  if (el.classList.contains('exam-school-name')) return 32;
  if (el.classList.contains('exam-title')) return 26;
  if (el.classList.contains('exam-address')) return 20;
  if (el.classList.contains('exam-instructions')) return 20;
  if (el.classList.contains('exam-end-mark')) return 20;
  return fallback;
}

function collectTextRuns(node: Node, ctx: ExportContext, format: RunFormat): TextRun[] {
  const runs: TextRun[] = [];

  if (node.nodeType === Node.TEXT_NODE) {
    const raw = node.textContent ?? '';
    if (raw.length === 0) return runs;
    const text = raw.replace(/\u00a0/g, ' ').replace(/[ \t\r\n]+/g, ' ');
    if (text.length === 0) return runs;
    runs.push(...buildTextRunsFromString(text, ctx, format));
    return runs;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return runs;
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === 'br') {
    runs.push(new TextRun({ break: 1 }));
    return runs;
  }

  const nextFormat: RunFormat = { ...format };
  if (
    tag === 'b' ||
    tag === 'strong' ||
    el.style.fontWeight === 'bold' ||
    el.style.fontWeight === '700'
  ) {
    nextFormat.bold = true;
  }
  if (tag === 'i' || tag === 'em' || el.style.fontStyle === 'italic') {
    nextFormat.italics = true;
  }
  if (
    tag === 'u' ||
    el.style.textDecoration.includes('underline') ||
    el.classList.contains('exam-title')
  ) {
    nextFormat.underline = true;
  }
  if (el.classList.contains('unclear-flag')) {
    nextFormat.highlightColor = 'FEF3C7';
    nextFormat.color = '92400E';
    nextFormat.bold = true;
  }
  nextFormat.fontSizeHalfPts = parseFontSizeHalfPts(el, format.fontSizeHalfPts ?? 22);

  el.childNodes.forEach((child) => {
    runs.push(...collectTextRuns(child, ctx, nextFormat));
  });

  return runs;
}

function buildParagraphsFromCellContent(
  cellEl: HTMLElement,
  ctx: ExportContext,
  baseFormat: RunFormat,
  alignment: DocxAlignment
): DocxBlock[] {
  const sp = SPACING_CONFIG[ctx.spacing];
  const blocks: DocxBlock[] = [];
  let pendingRuns: TextRun[] = [];

  const flushRuns = () => {
    if (pendingRuns.length > 0) {
      blocks.push(
        new Paragraph({
          alignment,
          spacing: { before: 12, after: sp.pAfter, line: sp.line },
          children: pendingRuns,
        })
      );
      pendingRuns = [];
    }
  };

  cellEl.childNodes.forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      pendingRuns.push(...collectTextRuns(child, ctx, baseFormat));
      return;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) return;
    const el = child as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'table') {
      flushRuns();
      blocks.push(convertTable(el, ctx));
    } else if (tag === 'ul' || tag === 'ol') {
      flushRuns();
      const isOrdered = tag === 'ol';
      const isSubList = el.classList.contains('sub-questions');
      Array.from(el.children).forEach((li, idx) => {
        if (li.tagName.toLowerCase() !== 'li') return;
        const prefix = isSubList ? '' : isOrdered ? `${idx + 1}. ` : '• ';
        const liRuns: TextRun[] = [];
        if (prefix) {
          liRuns.push(
            ...buildTextRunsFromString(prefix, ctx, {
              fontSizeHalfPts: baseFormat.fontSizeHalfPts ?? 21,
            })
          );
        }
        liRuns.push(...collectTextRuns(li, ctx, baseFormat));
        blocks.push(
          new Paragraph({
            alignment: AlignmentType.LEFT,
            indent: { left: Math.round(300 * ctx.scaleFactor) },
            spacing: { before: 10, after: Math.round(sp.pAfter * 0.7), line: sp.line },
            children: liRuns,
          })
        );
      });
    } else if (el.classList.contains('mcq-options')) {
      flushRuns();
      const options = Array.from(el.children) as HTMLElement[];
      const numColW = Math.round(520 * ctx.scaleFactor);
      const marksColW = Math.round(1050 * ctx.scaleFactor);
      const middleW = Math.max(2000, ctx.contentWidthDxa - numColW - marksColW - 100);
      const halfInner = Math.floor(middleW / 2);

      const optRows: TableRow[] = [];
      for (let i = 0; i < options.length; i += 2) {
        const leftOpt = options[i];
        const rightOpt = options[i + 1];
        optRows.push(
          new TableRow({
            children: [
              new TableCell({
                width: { size: halfInner, type: WidthType.DXA },
                borders: { top: NONE_BORDER, bottom: NONE_BORDER, left: NONE_BORDER, right: NONE_BORDER },
                margins: { top: 14, bottom: 14, left: 0, right: 80 },
                children: [
                  new Paragraph({
                    spacing: { before: 8, after: 8, line: Math.max(220, sp.line - 16) },
                    children: collectTextRuns(leftOpt, ctx, {
                      ...baseFormat,
                      fontSizeHalfPts: (baseFormat.fontSizeHalfPts ?? 22) - 1,
                    }),
                  }),
                ],
              }),
              new TableCell({
                width: { size: halfInner, type: WidthType.DXA },
                borders: { top: NONE_BORDER, bottom: NONE_BORDER, left: NONE_BORDER, right: NONE_BORDER },
                margins: { top: 14, bottom: 14, left: 80, right: 0 },
                children: [
                  new Paragraph({
                    spacing: { before: 8, after: 8, line: Math.max(220, sp.line - 16) },
                    children: rightOpt
                      ? collectTextRuns(rightOpt, ctx, {
                          ...baseFormat,
                          fontSizeHalfPts: (baseFormat.fontSizeHalfPts ?? 22) - 1,
                        })
                      : [new TextRun('')],
                  }),
                ],
              }),
            ],
          })
        );
      }
      if (optRows.length > 0) {
        blocks.push(
          new Table({
            width: { size: halfInner * 2, type: WidthType.DXA },
            columnWidths: [halfInner, halfInner],
            borders: {
              top: NONE_BORDER,
              bottom: NONE_BORDER,
              left: NONE_BORDER,
              right: NONE_BORDER,
              insideHorizontal: NONE_BORDER,
              insideVertical: NONE_BORDER,
            },
            rows: optRows,
          })
        );
      }
    } else if (tag === 'div' || tag === 'p') {
      flushRuns();
      const childRuns = collectTextRuns(el, ctx, baseFormat);
      blocks.push(
        new Paragraph({
          alignment: mapAlignment(el),
          spacing: { before: 12, after: sp.pAfter, line: sp.line },
          children: childRuns.length > 0 ? childRuns : [new TextRun('')],
        })
      );
    } else {
      pendingRuns.push(...collectTextRuns(el, ctx, baseFormat));
    }
  });

  flushRuns();
  if (blocks.length === 0) {
    blocks.push(new Paragraph({ children: [new TextRun('')] }));
  }
  return blocks;
}

function convertTable(tableEl: HTMLElement, ctx: ExportContext): Table {
  const sp = SPACING_CONFIG[ctx.spacing];
  const isQuestionTable = tableEl.classList.contains('exam-q-table');
  const isMetaTable = tableEl.classList.contains('exam-meta-table');
  const isBorderless = isQuestionTable || isMetaTable;

  const numColW = Math.round(520 * ctx.scaleFactor);
  const marksColW = Math.round(1050 * ctx.scaleFactor);
  const bodyColW = Math.max(1800, ctx.contentWidthDxa - numColW - marksColW);

  const htmlRows = Array.from(
    tableEl.querySelectorAll(':scope > tr, :scope > thead > tr, :scope > tbody > tr')
  );
  const docRows: TableRow[] = [];
  let maxCols = 1;

  for (const tr of htmlRows) {
    const htmlCells = Array.from(tr.children).filter((c) => {
      const t = c.tagName.toLowerCase();
      return t === 'td' || t === 'th';
    }) as HTMLElement[];

    const rowSpanCount = htmlCells.reduce(
      (sum, c) => sum + (Number(c.getAttribute('colspan')) || 1),
      0
    );
    if (rowSpanCount > maxCols) maxCols = rowSpanCount;

    const cells: TableCell[] = htmlCells.map((cellEl, colIdx) => {
      const isHeader = cellEl.tagName.toLowerCase() === 'th';
      const colSpan = Number(cellEl.getAttribute('colspan')) || 1;
      const align = mapAlignment(cellEl);

      let widthSpec: { size: number; type: (typeof WidthType)[keyof typeof WidthType] } | undefined;
      if (isQuestionTable) {
        if (colSpan >= 3) {
          widthSpec = { size: ctx.contentWidthDxa, type: WidthType.DXA };
        } else if (colSpan === 1 && htmlCells.length === 3) {
          if (colIdx === 0) widthSpec = { size: numColW, type: WidthType.DXA };
          else if (colIdx === 1) widthSpec = { size: bodyColW, type: WidthType.DXA };
          else widthSpec = { size: marksColW, type: WidthType.DXA };
        }
      } else if (isMetaTable && htmlCells.length === 2) {
        widthSpec = {
          size:
            colIdx === 0
              ? Math.round(ctx.contentWidthDxa * 0.55)
              : ctx.contentWidthDxa - Math.round(ctx.contentWidthDxa * 0.55),
          type: WidthType.DXA,
        };
      }

      const cellFormat: RunFormat = {
        bold:
          isHeader ||
          cellEl.classList.contains('q-num') ||
          cellEl.classList.contains('q-marks'),
        fontSizeHalfPts: isMetaTable ? 20 : 22,
      };

      return new TableCell({
        columnSpan: colSpan > 1 ? colSpan : undefined,
        width: widthSpec,
        shading: isHeader
          ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' }
          : undefined,
        borders: isBorderless
          ? { top: NONE_BORDER, bottom: NONE_BORDER, left: NONE_BORDER, right: NONE_BORDER }
          : { top: SOLID_BORDER, bottom: SOLID_BORDER, left: SOLID_BORDER, right: SOLID_BORDER },
        margins: isBorderless
          ? {
              top: sp.qPadTop,
              bottom: sp.qPadBottom,
              left: colIdx === 0 ? 0 : 40,
              right: colIdx === htmlCells.length - 1 ? 0 : 40,
            }
          : {
              top: Math.round(sp.qPadTop + 20),
              bottom: Math.round(sp.qPadBottom + 20),
              left: 90,
              right: 90,
            },
        children: buildParagraphsFromCellContent(cellEl, ctx, cellFormat, align),
      });
    });

    if (cells.length > 0) {
      docRows.push(new TableRow({ children: cells }));
    }
  }

  let tableWidthDxa = ctx.contentWidthDxa;
  let columnWidths: number[];
  if (isQuestionTable) {
    columnWidths = [numColW, bodyColW, marksColW];
  } else if (isMetaTable) {
    const leftW = Math.round(ctx.contentWidthDxa * 0.55);
    columnWidths = [leftW, ctx.contentWidthDxa - leftW];
  } else {
    const isNested = tableEl.parentElement?.closest('table') !== null;
    tableWidthDxa = isNested ? Math.max(1800, bodyColW - 120) : ctx.contentWidthDxa;
    const perCol = Math.floor(tableWidthDxa / maxCols);
    columnWidths = Array.from({ length: maxCols }, (_, i) =>
      i === maxCols - 1 ? tableWidthDxa - perCol * (maxCols - 1) : perCol
    );
  }

  return new Table({
    width: { size: tableWidthDxa, type: WidthType.DXA },
    columnWidths,
    borders: isBorderless
      ? {
          top: NONE_BORDER,
          bottom: NONE_BORDER,
          left: NONE_BORDER,
          right: NONE_BORDER,
          insideHorizontal: NONE_BORDER,
          insideVertical: NONE_BORDER,
        }
      : {
          top: SOLID_BORDER,
          bottom: SOLID_BORDER,
          left: SOLID_BORDER,
          right: SOLID_BORDER,
          insideHorizontal: SOLID_BORDER,
          insideVertical: SOLID_BORDER,
        },
    rows: docRows,
  });
}

function convertNodeToBlocks(el: HTMLElement, ctx: ExportContext): DocxBlock[] {
  const sp = SPACING_CONFIG[ctx.spacing];
  const tag = el.tagName.toLowerCase();
  const blocks: DocxBlock[] = [];

  if (tag === 'hr') {
    const isThick = el.classList.contains('exam-divider');
    blocks.push(
      new Paragraph({
        spacing: { before: 24, after: 70 },
        border: { bottom: isThick ? THICK_RULE : THIN_RULE },
        children: [],
      })
    );
    return blocks;
  }

  if (tag === 'table') {
    blocks.push(convertTable(el, ctx));
    return blocks;
  }

  if (el.classList.contains('exam-header-block')) {
    Array.from(el.children).forEach((child) => {
      const childEl = child as HTMLElement;
      const isSchool = childEl.classList.contains('exam-school-name');
      const isTitle = childEl.classList.contains('exam-title');
      blocks.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: isSchool ? 0 : 14, after: isTitle ? 50 : 20 },
          children: collectTextRuns(childEl, ctx, {
            bold: isSchool || isTitle,
            underline: isTitle,
            fontSizeHalfPts: parseFontSizeHalfPts(childEl, 22),
          }),
        })
      );
    });
    return blocks;
  }

  if (el.classList.contains('exam-section-header')) {
    const leftText = el.querySelector('.sec-left')?.textContent?.trim() || '';
    const rightText = el.querySelector('.sec-right')?.textContent?.trim() || '';
    const children: TextRun[] = [
      ...buildTextRunsFromString(leftText, ctx, { bold: true, fontSizeHalfPts: 23 }),
    ];
    if (rightText) {
      children.push(
        ...buildTextRunsFromString(`\t${rightText}`, ctx, { bold: true, fontSizeHalfPts: 22 })
      );
    }
    blocks.push(
      new Paragraph({
        spacing: { before: sp.secBefore, after: sp.secAfter },
        border: { bottom: THIN_RULE },
        tabStops: [{ type: TabStopType.RIGHT, position: ctx.contentWidthDxa }],
        children,
      })
    );
    return blocks;
  }

  if (el.classList.contains('exam-instructions')) {
    const lines = Array.from(el.childNodes);
    const inlineRuns: TextRun[] = [];
    lines.forEach((child) => {
      if (
        child.nodeType === Node.ELEMENT_NODE &&
        (child as HTMLElement).tagName.toLowerCase() === 'div'
      ) {
        inlineRuns.push(new TextRun({ break: 1 }));
        inlineRuns.push(...collectTextRuns(child, ctx, { italics: true, fontSizeHalfPts: 20 }));
      } else {
        inlineRuns.push(...collectTextRuns(child, ctx, { italics: true, fontSizeHalfPts: 20 }));
      }
    });
    if (inlineRuns.length > 0) {
      blocks.push(
        new Paragraph({
          spacing: { before: 16, after: 40, line: Math.max(220, sp.line - 16) },
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' },
          border: { top: THIN_RULE, bottom: THIN_RULE, left: THIN_RULE, right: THIN_RULE },
          indent: { left: 80, right: 80 },
          children: inlineRuns,
        })
      );
    }
    return blocks;
  }

  if (el.classList.contains('exam-end-mark')) {
    blocks.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: Math.round(sp.secBefore * 1.2), after: 0 },
        children: collectTextRuns(el, ctx, { bold: true, fontSizeHalfPts: 20, color: '334155' }),
      })
    );
    return blocks;
  }

  if (tag === 'ul' || tag === 'ol') {
    const isOrdered = tag === 'ol';
    Array.from(el.children).forEach((li, idx) => {
      if (li.tagName.toLowerCase() !== 'li') return;
      const prefix = isOrdered ? `${idx + 1}. ` : '• ';
      blocks.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          indent: { left: Math.round(320 * ctx.scaleFactor) },
          spacing: { before: 14, after: sp.pAfter, line: sp.line },
          children: [
            ...buildTextRunsFromString(prefix, ctx, { fontSizeHalfPts: 22 }),
            ...collectTextRuns(li, ctx, { fontSizeHalfPts: 22 }),
          ],
        })
      );
    });
    return blocks;
  }

  if (tag === 'p' || tag === 'div' || tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
    const isHeading = /^h[1-4]$/.test(tag);
    const hasBlockChild = Array.from(el.children).some((c) => {
      const t = c.tagName.toLowerCase();
      return t === 'table' || t === 'ul' || t === 'ol' || t === 'hr' || t === 'div' || t === 'p';
    });
    if (hasBlockChild && !el.classList.contains('exam-header-block')) {
      el.childNodes.forEach((child) => {
        if (child.nodeType === Node.ELEMENT_NODE) {
          blocks.push(...convertNodeToBlocks(child as HTMLElement, ctx));
        } else if (child.textContent?.trim()) {
          blocks.push(
            new Paragraph({
              alignment: mapAlignment(el),
              spacing: { before: 18, after: sp.pAfter },
              children: collectTextRuns(child, ctx, { bold: isHeading, fontSizeHalfPts: 22 }),
            })
          );
        }
      });
      return blocks;
    }

    const runs = collectTextRuns(el, ctx, {
      bold: isHeading,
      fontSizeHalfPts: parseFontSizeHalfPts(el, isHeading ? 26 : 22),
    });
    blocks.push(
      new Paragraph({
        alignment: mapAlignment(el),
        spacing: { before: isHeading ? 120 : 20, after: sp.pAfter, line: sp.line },
        children: runs.length > 0 ? runs : [new TextRun('')],
      })
    );
    return blocks;
  }

  return blocks;
}

function parseHtmlToBlocks(htmlContent: string, ctx: ExportContext): DocxBlock[] {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(htmlContent, 'text/html');
  const blocks: DocxBlock[] = [];

  parsed.body.childNodes.forEach((node) => {
    if (node.nodeType === Node.ELEMENT_NODE) {
      blocks.push(...convertNodeToBlocks(node as HTMLElement, ctx));
    } else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
      blocks.push(
        new Paragraph({
          spacing: { before: 20, after: 40 },
          children: collectTextRuns(node, ctx, { fontSizeHalfPts: 22 }),
        })
      );
    }
  });

  if (blocks.length === 0) {
    blocks.push(
      new Paragraph({
        children: buildTextRunsFromString('Empty Exam Paper', ctx, { fontSizeHalfPts: 22 }),
      })
    );
  }
  return blocks;
}

async function triggerDownload(doc: Document, fileNameBase: string): Promise<void> {
  const blob = await Packer.toBlob(doc);
  const safeName =
    fileNameBase
      .replace(/[^a-zA-Z0-9\u0900-\u097F_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 80) || 'ExamPaper';

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeName}.docx`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export interface DocxExportOptions {
  font: PaperFontId;
  nepaliMode: NepaliExportMode;
  layoutMode: LayoutMode;
  spacing: SpacingLevel;
  fileNameBase: string;
}

export async function exportHtmlToDocx(
  htmlContent: string,
  options: DocxExportOptions
): Promise<void> {
  const { font, nepaliMode, layoutMode, spacing, fileNameBase } = options;

  const baseFontName =
    nepaliMode === 'preeti' ? getLatinFontForPreetiMode(font) : font;

  let doc: Document;

  if (layoutMode === 'two-up') {
    // Landscape A4 (16838 x 11906 DXA) with 2 side-by-side identical copies + dashed cut line
    const margin = 540; // ~9.5mm
    const outerWidth = 16838 - margin * 2; // 15758
    const halfWidth = Math.floor(outerWidth / 2); // 7879
    const innerPad = 320;
    const copyContentWidth = halfWidth - innerPad * 2;

    const ctx: ExportContext = {
      font,
      nepaliMode,
      layoutMode,
      spacing,
      contentWidthDxa: copyContentWidth,
      scaleFactor: 0.78,
    };

    const leftBlocks = parseHtmlToBlocks(htmlContent, ctx);
    const rightBlocks = parseHtmlToBlocks(htmlContent, ctx);

    const sideBySide = new Table({
      width: { size: outerWidth, type: WidthType.DXA },
      columnWidths: [halfWidth, outerWidth - halfWidth],
      borders: {
        top: NONE_BORDER,
        bottom: NONE_BORDER,
        left: NONE_BORDER,
        right: NONE_BORDER,
        insideHorizontal: NONE_BORDER,
        insideVertical: DASHED_CUT_BORDER,
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: halfWidth, type: WidthType.DXA },
              borders: { top: NONE_BORDER, bottom: NONE_BORDER, left: NONE_BORDER, right: DASHED_CUT_BORDER },
              margins: { top: 40, bottom: 40, left: 0, right: innerPad },
              children: leftBlocks,
            }),
            new TableCell({
              width: { size: outerWidth - halfWidth, type: WidthType.DXA },
              borders: { top: NONE_BORDER, bottom: NONE_BORDER, left: DASHED_CUT_BORDER, right: NONE_BORDER },
              margins: { top: 40, bottom: 40, left: innerPad, right: 0 },
              children: rightBlocks,
            }),
          ],
        }),
      ],
    });

    doc = new Document({
      styles: {
        default: {
          document: {
            run: { font: getWordFontSpec(baseFontName), size: 18, color: '0F172A' },
            paragraph: { spacing: { line: SPACING_CONFIG[spacing].line } },
          },
        },
      },
      sections: [
        {
          properties: {
            page: {
              size: {
                width: 11906,
                height: 16838,
                orientation: PageOrientation.LANDSCAPE,
              },
              margin: { top: margin, right: margin, bottom: margin, left: margin },
            },
          },
          children: [sideBySide],
        },
      ],
    });
  } else if (layoutMode === 'two-column') {
    // Portrait A4 split into 2 compact columns with subtle separator line
    const margin = 720; // ~12.7mm
    const colSpace = 440;
    const singleColWidth = Math.floor((11906 - margin * 2 - colSpace) / 2); // ~5013

    const ctx: ExportContext = {
      font,
      nepaliMode,
      layoutMode,
      spacing,
      contentWidthDxa: singleColWidth,
      scaleFactor: 0.78,
    };

    const children = parseHtmlToBlocks(htmlContent, ctx);

    doc = new Document({
      styles: {
        default: {
          document: {
            run: { font: getWordFontSpec(baseFontName), size: 18, color: '0F172A' },
            paragraph: { spacing: { line: SPACING_CONFIG[spacing].line } },
          },
        },
      },
      sections: [
        {
          properties: {
            column: {
              count: 2,
              space: colSpace,
              separate: true,
            },
            page: {
              size: { width: 11906, height: 16838 },
              margin: { top: margin, right: margin, bottom: margin, left: margin },
            },
          },
          children,
        },
      ],
    });
  } else {
    // Standard A4 full page
    const ctx: ExportContext = {
      font,
      nepaliMode,
      layoutMode,
      spacing,
      contentWidthDxa: 9866,
      scaleFactor: 1,
    };

    const children = parseHtmlToBlocks(htmlContent, ctx);

    doc = new Document({
      styles: {
        default: {
          document: {
            run: { font: getWordFontSpec(baseFontName), size: 22, color: '0F172A' },
            paragraph: { spacing: { line: SPACING_CONFIG[spacing].line } },
          },
        },
      },
      sections: [
        {
          properties: {
            page: {
              size: { width: 11906, height: 16838 },
              margin: { top: 1020, right: 1020, bottom: 1134, left: 1020 },
            },
          },
          children,
        },
      ],
    });
  }

  await triggerDownload(doc, fileNameBase);
}

export async function exportAnswerKeyToDocx(
  answerKey: AnswerKeyData,
  font: PaperFontId,
  nepaliMode: NepaliExportMode
): Promise<void> {
  const ctx: ExportContext = {
    font,
    nepaliMode,
    layoutMode: 'standard',
    spacing: 'normal',
    contentWidthDxa: 9866,
    scaleFactor: 1,
  };

  const baseFontName =
    nepaliMode === 'preeti' ? getLatinFontForPreetiMode(font) : font;

  const children: DocxBlock[] = [];

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 40 },
      children: buildTextRunsFromString(
        answerKey.title || 'Answer Key & Marking Scheme',
        ctx,
        { bold: true, underline: true, fontSizeHalfPts: 30 }
      ),
    })
  );

  const metaParts = [
    answerKey.classGrade ? `Class / Level: ${answerKey.classGrade}` : '',
    answerKey.subject ? `Subject: ${answerKey.subject}` : '',
    answerKey.fullMarks ? `Full Marks: ${answerKey.fullMarks}` : '',
  ].filter(Boolean);

  if (metaParts.length > 0) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 10, after: 90 },
        border: { bottom: THICK_RULE },
        children: buildTextRunsFromString(metaParts.join('   |   '), ctx, {
          bold: true,
          fontSizeHalfPts: 21,
        }),
      })
    );
  }

  if (answerKey.notes && answerKey.notes.length > 0) {
    children.push(
      new Paragraph({
        spacing: { before: 60, after: 80, line: 260 },
        shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' },
        border: { top: THIN_RULE, bottom: THIN_RULE, left: THIN_RULE, right: THIN_RULE },
        indent: { left: 80, right: 80 },
        children: buildTextRunsFromString(
          `Examiner Notes: ${answerKey.notes.join(' ')}`,
          ctx,
          { italics: true, fontSizeHalfPts: 20 }
        ),
      })
    );
  }

  for (const section of answerKey.sections || []) {
    const headerRuns: TextRun[] = [
      ...buildTextRunsFromString(section.title || 'Section', ctx, {
        bold: true,
        fontSizeHalfPts: 23,
      }),
    ];
    if (section.totalMarks) {
      headerRuns.push(
        ...buildTextRunsFromString(`\t${section.totalMarks}`, ctx, {
          bold: true,
          fontSizeHalfPts: 22,
        })
      );
    }

    children.push(
      new Paragraph({
        spacing: { before: 200, after: 70 },
        border: { bottom: THIN_RULE },
        tabStops: [{ type: TabStopType.RIGHT, position: ctx.contentWidthDxa }],
        children: headerRuns,
      })
    );

    const rows: TableRow[] = [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 700, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' },
            borders: { top: SOLID_BORDER, bottom: SOLID_BORDER, left: SOLID_BORDER, right: SOLID_BORDER },
            margins: { top: 65, bottom: 65, left: 80, right: 80 },
            children: [
              new Paragraph({
                children: buildTextRunsFromString('Q.No.', ctx, { bold: true, fontSizeHalfPts: 20 }),
              }),
            ],
          }),
          new TableCell({
            width: { size: ctx.contentWidthDxa - 1800, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' },
            borders: { top: SOLID_BORDER, bottom: SOLID_BORDER, left: SOLID_BORDER, right: SOLID_BORDER },
            margins: { top: 65, bottom: 65, left: 100, right: 100 },
            children: [
              new Paragraph({
                children: buildTextRunsFromString('Answer / Marking Scheme', ctx, {
                  bold: true,
                  fontSizeHalfPts: 20,
                }),
              }),
            ],
          }),
          new TableCell({
            width: { size: 1100, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' },
            borders: { top: SOLID_BORDER, bottom: SOLID_BORDER, left: SOLID_BORDER, right: SOLID_BORDER },
            margins: { top: 65, bottom: 65, left: 80, right: 80 },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: buildTextRunsFromString('Marks', ctx, { bold: true, fontSizeHalfPts: 20 }),
              }),
            ],
          }),
        ],
      }),
    ];

    for (const item of section.items || []) {
      const answerBlocks: Paragraph[] = [
        new Paragraph({
          spacing: { before: 10, after: item.markingSteps?.length ? 26 : 10, line: 265 },
          children: buildTextRunsFromString(item.answer || '', ctx, { fontSizeHalfPts: 21 }),
        }),
      ];

      if (item.markingSteps && item.markingSteps.length > 0) {
        for (const step of item.markingSteps) {
          answerBlocks.push(
            new Paragraph({
              indent: { left: 220 },
              spacing: { before: 6, after: 14, line: 245 },
              children: buildTextRunsFromString(`• ${step}`, ctx, {
                italics: true,
                fontSizeHalfPts: 19,
                color: '334155',
              }),
            })
          );
        }
      }

      rows.push(
        new TableRow({
          children: [
            new TableCell({
              width: { size: 700, type: WidthType.DXA },
              borders: { top: SOLID_BORDER, bottom: SOLID_BORDER, left: SOLID_BORDER, right: SOLID_BORDER },
              margins: { top: 65, bottom: 65, left: 80, right: 80 },
              children: [
                new Paragraph({
                  children: buildTextRunsFromString(item.number || '', ctx, {
                    bold: true,
                    fontSizeHalfPts: 21,
                  }),
                }),
              ],
            }),
            new TableCell({
              width: { size: ctx.contentWidthDxa - 1800, type: WidthType.DXA },
              borders: { top: SOLID_BORDER, bottom: SOLID_BORDER, left: SOLID_BORDER, right: SOLID_BORDER },
              margins: { top: 65, bottom: 65, left: 100, right: 100 },
              children: answerBlocks,
            }),
            new TableCell({
              width: { size: 1100, type: WidthType.DXA },
              borders: { top: SOLID_BORDER, bottom: SOLID_BORDER, left: SOLID_BORDER, right: SOLID_BORDER },
              margins: { top: 65, bottom: 65, left: 80, right: 80 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  children: buildTextRunsFromString(item.marks || '', ctx, {
                    bold: true,
                    fontSizeHalfPts: 21,
                  }),
                }),
              ],
            }),
          ],
        })
      );
    }

    children.push(
      new Table({
        width: { size: ctx.contentWidthDxa, type: WidthType.DXA },
        columnWidths: [700, ctx.contentWidthDxa - 1800, 1100],
        borders: {
          top: SOLID_BORDER,
          bottom: SOLID_BORDER,
          left: SOLID_BORDER,
          right: SOLID_BORDER,
          insideHorizontal: SOLID_BORDER,
          insideVertical: SOLID_BORDER,
        },
        rows,
      })
    );
  }

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font: getWordFontSpec(baseFontName), size: 21, color: '0F172A' },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1020, right: 1020, bottom: 1134, left: 1020 },
          },
        },
        children,
      },
    ],
  });

  const fileNameBase = [answerKey.subject || 'Exam', answerKey.classGrade, 'AnswerKey']
    .filter(Boolean)
    .join('_');
  await triggerDownload(doc, fileNameBase);
}
