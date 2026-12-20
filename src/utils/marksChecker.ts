const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

function normalizeDigits(text: string): string {
  return text.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] ?? d);
}

/**
 * Parse a single mark expression like "[2]", "(5)", "4x1=4", "5×2=10", "[1+2=3]", "2+3", "3×1".
 */
export function parseMarkExpression(raw: string): number {
  const cleaned = normalizeDigits(raw)
    .replace(/[\[\]()]/g, ' ')
    .replace(/marks?|pts?|points?|अंक/gi, ' ')
    .replace(/×/g, '*')
    .replace(/x/gi, '*')
    .trim();

  if (!cleaned) return 0;

  // Prefer the right-hand side of "=" when present (e.g., "4 * 1 = 4", "2 + 3 = 5")
  const eqIndex = cleaned.lastIndexOf('=');
  if (eqIndex >= 0) {
    const rhs = cleaned.slice(eqIndex + 1).trim();
    const numMatch = rhs.match(/\d+(?:\.\d+)?/);
    if (numMatch) return parseFloat(numMatch[0]);
  }

  // Handle simple sum of terms, each term possibly a product (e.g., "2+3" or "2*1+3")
  if (/[+*]/.test(cleaned)) {
    const stripped = cleaned.replace(/[^0-9.+*]/g, '');
    if (stripped) {
      const sumParts = stripped.split('+').filter(Boolean);
      let total = 0;
      for (const part of sumParts) {
        const factors = part.split('*').filter(Boolean).map(Number);
        if (factors.length > 0 && factors.every((n) => Number.isFinite(n))) {
          total += factors.reduce((acc, n) => acc * n, 1);
        }
      }
      if (total > 0) return total;
    }
  }

  const single = cleaned.match(/^\s*(\d+(?:\.\d+)?)\s*$/);
  if (single) return parseFloat(single[1]);

  const fallback = cleaned.match(/\d+(?:\.\d+)?/);
  return fallback ? parseFloat(fallback[0]) : 0;
}

export interface MarksSummary {
  calculatedSum: number;
  fullMarks: number | null;
  difference: number | null;
  status: 'matched' | 'mismatch' | 'unknown';
  countParsed: number;
  label: string;
}

function roundMark(value: number): number {
  return Math.round(value * 100) / 100;
}

function extractFullMarksFromDoc(doc: Document, fallbackFullMarks: string): number | null {
  const metaTable = doc.querySelector('.exam-meta-table');
  if (metaTable) {
    const text = normalizeDigits(metaTable.textContent || '');
    const match = text.match(/(?:full\s*marks|f\.?\s*m\.?|पूर्णांक)\s*[:\-]?\s*(\d+(?:\.\d+)?)/i);
    if (match) return parseFloat(match[1]);
  }
  const normalizedFallback = normalizeDigits(fallbackFullMarks || '');
  const fallbackMatch = normalizedFallback.match(/(\d+(?:\.\d+)?)/);
  return fallbackMatch ? parseFloat(fallbackMatch[1]) : null;
}

export function calculatePaperMarks(
  html: string,
  headerFullMarks: string
): MarksSummary {
  if (!html.trim()) {
    return {
      calculatedSum: 0,
      fullMarks: null,
      difference: null,
      status: 'unknown',
      countParsed: 0,
      label: 'Sum: 0',
    };
  }

  const doc = new DOMParser().parseFromString(html, 'text/html');
  const fullMarks = extractFullMarksFromDoc(doc, headerFullMarks);

  // First pass: sum dedicated question mark cells (.q-marks) skipping OR alternatives cleanly
  const markCells = Array.from(doc.querySelectorAll('table.exam-q-table td.q-marks'));
  let sum = 0;
  let countParsed = 0;

  if (markCells.length > 0) {
    let skipAfterOr = false;
    for (const cell of markCells) {
      const row = cell.closest('tr');
      // Check if previous sibling row was an "OR" divider row — skip duplicate alternative marks
      const prevRow = row?.previousElementSibling;
      if (prevRow) {
        const prevText = (prevRow.textContent || '').trim().toUpperCase();
        if (prevText === 'OR' || prevText === 'अथवा') {
          skipAfterOr = true;
        }
      }
      if (skipAfterOr) {
        skipAfterOr = false;
        continue;
      }

      const raw = (cell.textContent || '').trim();
      if (!raw) continue;
      const val = parseMarkExpression(raw);
      if (val > 0) {
        sum += val;
        countParsed += 1;
      }
    }
  } else {
    // Fallback for free-form pasted text inside editor (exclude header & section headers)
    const clone = doc.body.cloneNode(true) as HTMLElement;
    clone
      .querySelectorAll('.exam-header-block, .exam-meta-table, .exam-section-header, .exam-instructions')
      .forEach((el) => el.remove());

    const textLines = (clone.textContent || '').split(/\n+/);
    const markPattern = /(?:\[|\()\s*\d+(?:\.\d+)?(?:\s*[+×xX*]\s*\d+(?:\.\d+)?)*(?:\s*=\s*\d+(?:\.\d+)?)?\s*(?:\]|\))/g;
    for (const line of textLines) {
      const matches = line.match(markPattern);
      if (matches && matches.length > 0) {
        const last = matches[matches.length - 1];
        const val = parseMarkExpression(last);
        if (val > 0) {
          sum += val;
          countParsed += 1;
        }
      }
    }
  }

  const roundedSum = roundMark(sum);

  if (fullMarks === null || !Number.isFinite(fullMarks) || fullMarks <= 0) {
    return {
      calculatedSum: roundedSum,
      fullMarks: null,
      difference: null,
      status: 'unknown',
      countParsed,
      label: `Sum: ${roundedSum}`,
    };
  }

  const diff = roundMark(roundedSum - fullMarks);
  if (Math.abs(diff) < 0.001) {
    return {
      calculatedSum: roundedSum,
      fullMarks,
      difference: 0,
      status: 'matched',
      countParsed,
      label: `Marks Matched: ${roundedSum} / ${fullMarks}`,
    };
  }

  const sign = diff > 0 ? `+${diff}` : `${diff}`;
  return {
    calculatedSum: roundedSum,
    fullMarks,
    difference: diff,
    status: 'mismatch',
    countParsed,
    label: `Sum: ${roundedSum} / ${fullMarks} — Diff: ${sign}`,
  };
}
