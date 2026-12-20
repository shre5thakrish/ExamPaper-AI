import DOMPurify from 'dompurify';
import type { ExamPaperData, HeaderDetails } from '../types/exam';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function highlightUnclearMarkers(text: string): string {
  const escaped = escapeHtml(text);
  return escaped.replace(
    /\[Check:\s*([^\]]+)\]/gi,
    (_match, inner: string) =>
      `<span class="unclear-flag" title="Verify this handwritten text">[Check: ${inner.trim()}]</span>`
  );
}

export function sanitizePaperHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'div',
      'span',
      'p',
      'br',
      'hr',
      'b',
      'strong',
      'i',
      'em',
      'u',
      's',
      'sub',
      'sup',
      'h1',
      'h2',
      'h3',
      'h4',
      'ul',
      'ol',
      'li',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'font',
    ],
    ALLOWED_ATTR: ['class', 'style', 'title', 'colspan', 'rowspan', 'align', 'size', 'face'],
  });
}

export function buildHeaderHtml(header: HeaderDetails): string {
  const schoolName = header.schoolName?.trim() || 'INSTITUTION / SCHOOL NAME';
  const address = header.address?.trim();
  const examName = header.examName?.trim() || 'Terminal Examination';

  const leftMeta: string[] = [];
  if (header.classGrade?.trim()) {
    leftMeta.push(`<strong>Class / Level:</strong> ${escapeHtml(header.classGrade.trim())}`);
  }
  if (header.subject?.trim()) {
    leftMeta.push(`<strong>Subject:</strong> ${escapeHtml(header.subject.trim())}`);
  }

  const rightMeta: string[] = [];
  if (header.timeAllowed?.trim()) {
    rightMeta.push(`<strong>Time:</strong> ${escapeHtml(header.timeAllowed.trim())}`);
  }
  if (header.fullMarks?.trim()) {
    rightMeta.push(`<strong>Full Marks:</strong> ${escapeHtml(header.fullMarks.trim())}`);
  }
  if (header.passMarks?.trim()) {
    rightMeta.push(`<strong>Pass Marks:</strong> ${escapeHtml(header.passMarks.trim())}`);
  }

  return `
<div class="exam-header-block">
  <div class="exam-school-name">${escapeHtml(schoolName)}</div>
  ${address ? `<div class="exam-address">${escapeHtml(address)}</div>` : ''}
  <div class="exam-title">${escapeHtml(examName)}</div>
</div>
<table class="exam-meta-table">
  <tbody>
    <tr>
      <td style="text-align: left; width: 55%;">${leftMeta.join(' &nbsp;|&nbsp; ')}</td>
      <td style="text-align: right; width: 45%;">${rightMeta.join(' &nbsp;|&nbsp; ')}</td>
    </tr>
  </tbody>
</table>
<hr class="exam-divider" />`.trim();
}

export function examPaperToHtml(paper: ExamPaperData): string {
  const parts: string[] = [];

  parts.push(buildHeaderHtml(paper.header));

  if (paper.generalInstructions && paper.generalInstructions.length > 0) {
    const instrHtml = paper.generalInstructions
      .filter((line) => line.trim().length > 0)
      .map((line) => `<div>${highlightUnclearMarkers(line.trim())}</div>`)
      .join('');
    if (instrHtml) {
      parts.push(`<div class="exam-instructions"><strong>General Instructions:</strong>${instrHtml}</div>`);
    }
  }

  for (const section of paper.sections || []) {
    const secTitle = section.title?.trim() || 'Section';
    const secMarks = section.marksLabel?.trim() || '';

    parts.push(`
<div class="exam-section-header">
  <span class="sec-left">${highlightUnclearMarkers(secTitle)}</span>
  <span class="sec-right">${escapeHtml(secMarks)}</span>
</div>`.trim());

    if (section.instruction?.trim()) {
      parts.push(
        `<p style="font-style: italic; font-size: 0.92em; margin: 2px 0 6px 0;">${highlightUnclearMarkers(section.instruction.trim())}</p>`
      );
    }

    const rowsHtml: string[] = [];
    for (const item of section.items || []) {
      if (item.isNote) {
        const noteText = highlightUnclearMarkers(item.text || '');
        rowsHtml.push(`
<tr>
  <td colspan="3" style="text-align: center; font-weight: 700; padding: 4px 0;">${noteText}</td>
</tr>`.trim());
        continue;
      }

      const num = item.number?.trim() ? highlightUnclearMarkers(item.number.trim()) : '';
      const marks = item.marks?.trim() ? escapeHtml(item.marks.trim()) : '';
      let content = `<div>${highlightUnclearMarkers(item.text || '')}</div>`;

      if (item.options && item.options.length > 0) {
        const opts = item.options
          .map((opt) => `<div>${highlightUnclearMarkers(opt)}</div>`)
          .join('');
        content += `<div class="mcq-options">${opts}</div>`;
      }

      if (item.subQuestions && item.subQuestions.length > 0) {
        const subs = item.subQuestions
          .map((sub) => {
            const subMarks = sub.marks?.trim()
              ? ` <span style="font-weight: 600;">${escapeHtml(sub.marks.trim())}</span>`
              : '';
            return `<li><strong>${escapeHtml(sub.label)}</strong> ${highlightUnclearMarkers(sub.text)}${subMarks}</li>`;
          })
          .join('');
        content += `<ul class="sub-questions">${subs}</ul>`;
      }

      if (item.table && item.table.headers && item.table.rows) {
        const headCells = item.table.headers
          .map((h) => `<th>${highlightUnclearMarkers(h)}</th>`)
          .join('');
        const bodyRows = item.table.rows
          .map(
            (r) =>
              `<tr>${r.map((cell) => `<td>${highlightUnclearMarkers(cell)}</td>`).join('')}</tr>`
          )
          .join('');
        content += `<table class="exam-data-table"><thead><tr>${headCells}</tr></thead><tbody>${bodyRows}</tbody></table>`;
      }

      rowsHtml.push(`
<tr>
  <td class="q-num">${num}</td>
  <td>${content}</td>
  <td class="q-marks">${marks}</td>
</tr>`.trim());
    }

    if (rowsHtml.length > 0) {
      parts.push(`<table class="exam-q-table"><tbody>${rowsHtml.join('')}</tbody></table>`);
    }
  }

  parts.push(
    `<div class="exam-end-mark">${escapeHtml(paper.footerNote?.trim() || '— End of Question Paper —')}</div>`
  );

  return sanitizePaperHtml(parts.join('\n'));
}

export function countUnclearFlags(html: string): number {
  const matches = html.match(/\[Check:\s*[^\]]+\]/gi);
  return matches ? matches.length : 0;
}

export function clearUnclearFlagMarkup(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('.unclear-flag').forEach((el) => {
    const raw = el.textContent || '';
    const unwrapped = raw.replace(/^\[Check:\s*/i, '').replace(/\]$/, '').trim();
    el.replaceWith(doc.createTextNode(unwrapped));
  });
  return sanitizePaperHtml(doc.body.innerHTML);
}
