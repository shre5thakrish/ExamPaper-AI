import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Italic,
  List,
  ListOrdered,
  PlusSquare,
  Printer,
  Redo2,
  Rows3,
  Table as TableIcon,
  Trash2,
  Underline,
  Undo2,
} from 'lucide-react';
import type {
  LayoutMode,
  NepaliExportMode,
  PaperFontId,
  SpacingLevel,
} from '../types/exam';
import { calculatePaperMarks } from '../utils/marksChecker';
import { clearUnclearFlagMarkup, countUnclearFlags } from '../utils/paperHtml';

interface PaperEditorProps {
  html: string;
  version: number;
  headerFullMarks: string;
  selectedFont: PaperFontId;
  onFontChange: (font: PaperFontId) => void;
  layoutMode: LayoutMode;
  onLayoutModeChange: (mode: LayoutMode) => void;
  spacing: SpacingLevel;
  onSpacingChange: (level: SpacingLevel) => void;
  nepaliMode: NepaliExportMode;
  onNepaliModeChange: (mode: NepaliExportMode) => void;
  onHtmlChange: (html: string) => void;
  onPrint: () => void;
  onGenerateAnswerKey: () => void;
  isGeneratingKey: boolean;
  isExtracting: boolean;
  onLoadSample: () => void;
}

const FONT_OPTIONS: Array<{ id: PaperFontId; label: string; cssFamily: string }> = [
  {
    id: 'Times New Roman',
    label: 'Times New Roman',
    cssFamily: '"Times New Roman", "Tinos", Georgia, serif',
  },
  {
    id: 'Arial',
    label: 'Arial',
    cssFamily: 'Arial, Helvetica, sans-serif',
  },
  {
    id: 'Calibri',
    label: 'Calibri',
    cssFamily: 'Calibri, "Segoe UI", "Plus Jakarta Sans", sans-serif',
  },
  {
    id: 'Noto Sans Devanagari',
    label: 'Noto Sans Devanagari',
    cssFamily: '"Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif',
  },
];

const FONT_SIZE_OPTIONS = [
  { value: '2', label: '10pt' },
  { value: '3', label: '11pt' },
  { value: '4', label: '13pt' },
  { value: '5', label: '16pt' },
];

const SPACING_STEPS: SpacingLevel[] = ['compact', 'normal', 'spacious'];
const SPACING_LABELS: Record<SpacingLevel, string> = {
  compact: 'Compact',
  normal: 'Normal',
  spacious: 'Spacious',
};

const MAX_HISTORY = 40;

export function PaperEditor({
  html,
  version,
  headerFullMarks,
  selectedFont,
  onFontChange,
  layoutMode,
  onLayoutModeChange,
  spacing,
  onSpacingChange,
  nepaliMode,
  onNepaliModeChange,
  onHtmlChange,
  onPrint,
  onGenerateAnswerKey,
  isGeneratingKey,
  isExtracting,
  onLoadSample,
}: PaperEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const flagIndexRef = useRef(0);
  const [tableNotice, setTableNotice] = useState<string | null>(null);

  // Snapshot history stack for reliable Undo / Redo across typing and toolbar/table actions
  const historyRef = useRef<string[]>([html]);
  const historyIdxRef = useRef<number>(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });

  const fontCss =
    FONT_OPTIONS.find((f) => f.id === selectedFont)?.cssFamily ??
    FONT_OPTIONS[0].cssFamily;

  const updateHistoryMeta = useCallback(() => {
    setHistoryMeta({
      canUndo: historyIdxRef.current > 0,
      canRedo: historyIdxRef.current < historyRef.current.length - 1,
    });
  }, []);

  const pushHistory = useCallback(
    (snapshot: string) => {
      const stack = historyRef.current;
      const idx = historyIdxRef.current;
      if (stack[idx] === snapshot) return;
      const next = stack.slice(0, idx + 1);
      next.push(snapshot);
      if (next.length > MAX_HISTORY) {
        next.shift();
      }
      historyRef.current = next;
      historyIdxRef.current = next.length - 1;
      updateHistoryMeta();
    },
    [updateHistoryMeta]
  );

  // Sync external document updates (extraction, sample load, header apply, return from skeleton)
  useEffect(() => {
    if (isExtracting || !editorRef.current) return;
    editorRef.current.innerHTML = html;
    if (mirrorRef.current) {
      mirrorRef.current.innerHTML = html;
    }
    flagIndexRef.current = 0;
    historyRef.current = [html];
    historyIdxRef.current = 0;
    updateHistoryMeta();
  }, [version, isExtracting]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep editor & mirrored copy synced when switching layout modes (without wiping Undo/Redo history)
  useEffect(() => {
    if (isExtracting) return;
    if (editorRef.current && editorRef.current.innerHTML !== html) {
      editorRef.current.innerHTML = html;
    }
    if (mirrorRef.current) {
      mirrorRef.current.innerHTML = html;
    }
  }, [layoutMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const emitChange = (immediateSnapshot = false) => {
    if (!editorRef.current) return;
    const nextHtml = editorRef.current.innerHTML;
    if (mirrorRef.current) {
      mirrorRef.current.innerHTML = nextHtml;
    }
    onHtmlChange(nextHtml);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (immediateSnapshot) {
      pushHistory(nextHtml);
    } else {
      debounceTimerRef.current = setTimeout(() => {
        pushHistory(nextHtml);
      }, 350);
    }
  };

  const applySnapshot = (snapshot: string) => {
    if (!editorRef.current) return;
    editorRef.current.innerHTML = snapshot;
    if (mirrorRef.current) {
      mirrorRef.current.innerHTML = snapshot;
    }
    onHtmlChange(snapshot);
    updateHistoryMeta();
  };

  const handleUndo = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
      if (editorRef.current) {
        pushHistory(editorRef.current.innerHTML);
      }
    }
    if (historyIdxRef.current <= 0) return;
    historyIdxRef.current -= 1;
    applySnapshot(historyRef.current[historyIdxRef.current]);
  };

  const handleRedo = () => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    historyIdxRef.current += 1;
    applySnapshot(historyRef.current[historyIdxRef.current]);
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const isMod = e.ctrlKey || e.metaKey;
    if (!isMod) return;
    const key = e.key.toLowerCase();
    if (key === 'z' && !e.shiftKey) {
      e.preventDefault();
      handleUndo();
    } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
      e.preventDefault();
      handleRedo();
    }
  };

  const exec = (command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    emitChange(true);
  };

  const getActiveTableCell = (): HTMLTableCellElement | null => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    let node: Node | null = sel.anchorNode;
    while (node && node !== editorRef.current) {
      if (node.nodeName === 'TD' || node.nodeName === 'TH') {
        return node as HTMLTableCellElement;
      }
      node = node.parentNode;
    }
    return null;
  };

  const flashNotice = (msg: string) => {
    setTableNotice(msg);
    setTimeout(() => setTableNotice(null), 2600);
  };

  const handleAddTableRow = () => {
    const cell = getActiveTableCell();
    if (!cell) {
      flashNotice('Click inside any table cell first to add a row.');
      return;
    }
    const row = cell.parentElement as HTMLTableRowElement | null;
    const table = cell.closest('table');
    if (!row || !table) return;

    const isQuestionTable = table.classList.contains('exam-q-table');
    const colCount =
      isQuestionTable && row.cells.length === 1 && row.cells[0].colSpan >= 3
        ? 3
        : row.cells.length;
    const newRow = document.createElement('tr');
    for (let i = 0; i < colCount; i++) {
      const td = document.createElement('td');
      if (isQuestionTable && colCount === 3) {
        if (i === 0) {
          td.className = 'q-num';
          td.textContent = `${table.rows.length + 1}.`;
        } else if (i === 2) {
          td.className = 'q-marks';
          td.textContent = '[2]';
        } else {
          td.textContent = 'New question text';
        }
      } else {
        const sourceCell = row.cells[i];
        if (sourceCell && sourceCell.tagName === 'TD' && sourceCell.className) {
          td.className = sourceCell.className;
        }
        td.textContent = sourceCell?.classList.contains('q-num')
          ? `${table.rows.length + 1}.`
          : sourceCell?.classList.contains('q-marks')
          ? '[2]'
          : 'New text';
      }
      newRow.appendChild(td);
    }

    if (row.parentElement?.tagName === 'THEAD') {
      const tbody = table.querySelector('tbody');
      if (tbody) tbody.prepend(newRow);
      else table.appendChild(newRow);
    } else {
      row.insertAdjacentElement('afterend', newRow);
    }
    emitChange(true);
  };

  const handleRemoveTableRow = () => {
    const cell = getActiveTableCell();
    if (!cell) {
      flashNotice('Click inside a table row first to remove it.');
      return;
    }
    const row = cell.parentElement as HTMLTableRowElement | null;
    const table = cell.closest('table');
    if (!row || !table) return;
    if (table.rows.length <= 1) {
      flashNotice('Cannot remove the last remaining row in a table.');
      return;
    }
    row.remove();
    emitChange(true);
  };

  const handleInsertTable = () => {
    editorRef.current?.focus();
    const snippet =
      '<table class="exam-data-table"><thead><tr><th>Column A</th><th>Column B</th></tr></thead><tbody><tr><td>Item 1</td><td>Match 1</td></tr><tr><td>Item 2</td><td>Match 2</td></tr></tbody></table><p></p>';
    document.execCommand('insertHTML', false, snippet);
    emitChange(true);
  };

  const handleJumpNextFlag = () => {
    if (!editorRef.current) return;
    const flags = Array.from(editorRef.current.querySelectorAll('.unclear-flag'));
    if (flags.length === 0) return;
    const target = flags[flagIndexRef.current % flags.length] as HTMLElement;
    flagIndexRef.current = (flagIndexRef.current + 1) % flags.length;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const range = document.createRange();
    range.selectNodeContents(target);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  };

  const handleClearAllFlags = () => {
    if (!editorRef.current) return;
    const cleaned = clearUnclearFlagMarkup(editorRef.current.innerHTML);
    editorRef.current.innerHTML = cleaned;
    if (mirrorRef.current) mirrorRef.current.innerHTML = cleaned;
    onHtmlChange(cleaned);
    pushHistory(cleaned);
  };

  const flagCount = useMemo(() => countUnclearFlags(html), [html]);
  const marksSummary = useMemo(
    () => calculatePaperMarks(html, headerFullMarks),
    [html, headerFullMarks]
  );
  const hasContent = html.trim().length > 0;
  const spacingIndex = SPACING_STEPS.indexOf(spacing);
  const sheetClassName = `exam-paper-sheet spacing-${spacing}${
    layoutMode === 'two-column' ? ' layout-two-column' : ''
  }`;

  return (
    <div className="flex flex-col h-full bg-slate-100">
      {/* Dynamic @page orientation for Print / Save as PDF */}
      <style>{`
        @media print {
          @page {
            size: A4 ${layoutMode === 'two-up' ? 'landscape' : 'portrait'};
            margin: ${layoutMode === 'two-up' ? '8mm' : '13mm'};
          }
        }
      `}</style>

      {/* Row 1: Rich-Text Formatting Toolbar */}
      <div className="no-print bg-white border-b border-slate-200 px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto thin-scroll shrink-0">
        {/* Undo / Redo */}
        <div className="inline-flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleUndo}
            disabled={!historyMeta.canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="h-7 w-7 inline-flex items-center justify-center rounded hover:bg-slate-100 text-slate-700 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleRedo}
            disabled={!historyMeta.canRedo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className="h-7 w-7 inline-flex items-center justify-center rounded hover:bg-slate-100 text-slate-700 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="h-4 w-px bg-slate-200 shrink-0" aria-hidden="true" />

        {/* Font selector */}
        <label htmlFor="paper-font-select" className="sr-only">
          Paper Font
        </label>
        <select
          id="paper-font-select"
          value={selectedFont}
          onChange={(e) => onFontChange(e.target.value as PaperFontId)}
          className="h-7 px-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded hover:border-slate-300 cursor-pointer shrink-0"
          title="Document font family"
        >
          {FONT_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>

        {/* Font size */}
        <label htmlFor="paper-size-select" className="sr-only">
          Font Size
        </label>
        <select
          id="paper-size-select"
          defaultValue="3"
          onChange={(e) => exec('fontSize', e.target.value)}
          className="h-7 px-1.5 text-xs text-slate-700 bg-white border border-slate-200 rounded hover:border-slate-300 cursor-pointer shrink-0"
          title="Apply font size to selected text"
        >
          {FONT_SIZE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <div className="h-4 w-px bg-slate-200 shrink-0" aria-hidden="true" />

        {/* Text formatting */}
        <div className="inline-flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('bold')}
            title="Bold (Ctrl+B)"
            aria-label="Bold"
            className="h-7 w-7 inline-flex items-center justify-center rounded hover:bg-slate-100 text-slate-700 cursor-pointer"
          >
            <Bold className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('italic')}
            title="Italic (Ctrl+I)"
            aria-label="Italic"
            className="h-7 w-7 inline-flex items-center justify-center rounded hover:bg-slate-100 text-slate-700 cursor-pointer"
          >
            <Italic className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('underline')}
            title="Underline (Ctrl+U)"
            aria-label="Underline"
            className="h-7 w-7 inline-flex items-center justify-center rounded hover:bg-slate-100 text-slate-700 cursor-pointer"
          >
            <Underline className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="h-4 w-px bg-slate-200 shrink-0" aria-hidden="true" />

        {/* Alignment */}
        <div className="inline-flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('justifyLeft')}
            title="Align Left"
            aria-label="Align Left"
            className="h-7 w-7 inline-flex items-center justify-center rounded hover:bg-slate-100 text-slate-700 cursor-pointer"
          >
            <AlignLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('justifyCenter')}
            title="Align Center"
            aria-label="Align Center"
            className="h-7 w-7 inline-flex items-center justify-center rounded hover:bg-slate-100 text-slate-700 cursor-pointer"
          >
            <AlignCenter className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('justifyRight')}
            title="Align Right"
            aria-label="Align Right"
            className="h-7 w-7 inline-flex items-center justify-center rounded hover:bg-slate-100 text-slate-700 cursor-pointer"
          >
            <AlignRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('justifyFull')}
            title="Justify"
            aria-label="Justify"
            className="h-7 w-7 inline-flex items-center justify-center rounded hover:bg-slate-100 text-slate-700 cursor-pointer"
          >
            <AlignJustify className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="h-4 w-px bg-slate-200 shrink-0" aria-hidden="true" />

        {/* Lists */}
        <div className="inline-flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('insertUnorderedList')}
            title="Bullet List"
            aria-label="Bullet List"
            className="h-7 w-7 inline-flex items-center justify-center rounded hover:bg-slate-100 text-slate-700 cursor-pointer"
          >
            <List className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('insertOrderedList')}
            title="Numbered List"
            aria-label="Numbered List"
            className="h-7 w-7 inline-flex items-center justify-center rounded hover:bg-slate-100 text-slate-700 cursor-pointer"
          >
            <ListOrdered className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="h-4 w-px bg-slate-200 shrink-0" aria-hidden="true" />

        {/* Table actions */}
        <div className="inline-flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleInsertTable}
            title="Insert 2-column table"
            className="h-7 px-2 inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded cursor-pointer whitespace-nowrap"
          >
            <TableIcon className="w-3.5 h-3.5" aria-hidden="true" />
            Table
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleAddTableRow}
            title="Add row below current table cell"
            className="h-7 px-2 inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded cursor-pointer whitespace-nowrap"
          >
            <PlusSquare className="w-3.5 h-3.5" aria-hidden="true" />
            +Row
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleRemoveTableRow}
            title="Remove current table row"
            className="h-7 px-2 inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:bg-red-50 hover:text-red-700 rounded cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            −Row
          </button>
        </div>

        <div className="flex-1" />

        <button
          type="button"
          onClick={onPrint}
          disabled={!hasContent}
          className="h-7 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 disabled:opacity-50 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
          Print / PDF
        </button>
      </div>

      {/* Row 2: Layout Mode, Spacing, Auto-Sum Marks Checker, Nepali Script Export, Answer Key */}
      <div className="no-print bg-slate-50/90 border-b border-slate-200 px-3 py-1.5 flex items-center gap-3 overflow-x-auto thin-scroll shrink-0">
        {/* Layout Mode Selector */}
        <div className="inline-flex items-center gap-1.5 shrink-0">
          <label
            htmlFor="layout-mode-select"
            className="text-[11px] font-medium text-slate-600 whitespace-nowrap"
          >
            Layout
          </label>
          <select
            id="layout-mode-select"
            value={layoutMode}
            onChange={(e) => onLayoutModeChange(e.target.value as LayoutMode)}
            className="h-7 px-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded hover:border-slate-300 cursor-pointer"
          >
            <option value="standard">Standard A4</option>
            <option value="two-up">2-Up Half-Page (Landscape)</option>
            <option value="two-column">2-Column Exam Paper</option>
          </select>
        </div>

        <div className="h-4 w-px bg-slate-200 shrink-0" aria-hidden="true" />

        {/* Section / Question Spacing Slider */}
        <div className="inline-flex items-center gap-2 shrink-0">
          <label
            htmlFor="paper-spacing-slider"
            className="text-[11px] font-medium text-slate-600 whitespace-nowrap"
          >
            Spacing: <span className="text-slate-900 font-semibold">{SPACING_LABELS[spacing]}</span>
          </label>
          <input
            id="paper-spacing-slider"
            type="range"
            min={0}
            max={2}
            step={1}
            value={spacingIndex < 0 ? 1 : spacingIndex}
            onChange={(e) => {
              const idx = Number(e.target.value);
              onSpacingChange(SPACING_STEPS[idx] ?? 'normal');
            }}
            className="w-16 h-1.5 accent-indigo-600 cursor-pointer"
          />
        </div>

        <div className="h-4 w-px bg-slate-200 shrink-0" aria-hidden="true" />

        {/* Nepali Script Export Toggle */}
        <div className="inline-flex items-center gap-1.5 shrink-0">
          <label
            htmlFor="nepali-export-select"
            className="text-[11px] font-medium text-slate-600 whitespace-nowrap"
          >
            Nepali .docx
          </label>
          <select
            id="nepali-export-select"
            value={nepaliMode}
            onChange={(e) => onNepaliModeChange(e.target.value as NepaliExportMode)}
            className="h-7 px-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded hover:border-slate-300 cursor-pointer"
            title="Choose Unicode or legacy Preeti font encoding when downloading .docx"
          >
            <option value="preeti">Preeti Font (Default)</option>
            <option value="unicode">Unicode (Noto Sans Devanagari)</option>
          </select>
        </div>

        <div className="flex-1 min-w-2" />

        {/* Auto-Sum Marks Checker Status (dual-coded icon + text) */}
        {hasContent && (
          <div
            role="status"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${
              marksSummary.status === 'matched'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : marksSummary.status === 'mismatch'
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-white border-slate-200 text-slate-700'
            }`}
            title="Automatically sums question marks and compares with Full Marks in the header"
          >
            {marksSummary.status === 'matched' ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
            ) : marksSummary.status === 'mismatch' ? (
              <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
            ) : null}
            <span>{marksSummary.label}</span>
          </div>
        )}

        {/* Generate Answer Key button */}
        <button
          type="button"
          onClick={onGenerateAnswerKey}
          disabled={!hasContent || isGeneratingKey}
          className="h-7 px-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 disabled:opacity-50 disabled:cursor-not-allowed rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
          {isGeneratingKey ? 'Generating...' : 'Answer Key'}
        </button>
      </div>

      {/* Subtle Contextual Notice Bars (Preeti download, Table notice, or Uncertainty flag review) */}
      {(nepaliMode === 'preeti' || flagCount > 0 || tableNotice) && (
        <div className="no-print bg-amber-50/80 border-b border-amber-200 px-4 py-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] shrink-0">
          <div className="flex items-center gap-2 text-amber-900 min-w-0">
            {tableNotice ? (
              <>
                <Rows3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{tableNotice}</span>
              </>
            ) : flagCount > 0 ? (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="font-semibold tabular-nums">{flagCount}</strong>{' '}
                  {flagCount === 1 ? 'word flagged' : 'words flagged'} for verification
                </span>
              </>
            ) : (
              <span>
                <strong>Preeti</strong> is set as your default Nepali <code>.docx</code> export — install the font once in Windows/Mac for proper display in MS Word.
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {nepaliMode === 'preeti' && !tableNotice && (
              <a
                href="/fonts/Preeti.ttf"
                download="Preeti.ttf"
                className="inline-flex items-center gap-1 px-2 py-0.5 font-semibold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded transition-colors whitespace-nowrap"
              >
                Download Preeti.ttf
              </a>
            )}
            {flagCount > 0 && !tableNotice && (
              <>
                <button
                  type="button"
                  onClick={handleJumpNextFlag}
                  className="font-medium text-amber-900 hover:text-amber-700 underline underline-offset-2 cursor-pointer whitespace-nowrap"
                >
                  Next Flag
                </button>
                <button
                  type="button"
                  onClick={handleClearAllFlags}
                  className="inline-flex items-center gap-1 px-2 py-0.5 font-medium text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded cursor-pointer whitespace-nowrap"
                >
                  <CheckCheck className="w-3 h-3" aria-hidden="true" />
                  Accept All
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* A4 Desk Viewport */}
      <div className="print-only-container flex-1 overflow-auto thin-scroll p-4 md:p-6 flex justify-center items-start">
        {isExtracting ? (
          <div className="exam-paper-sheet flex flex-col gap-4 animate-pulse" aria-busy="true">
            <div className="flex flex-col items-center gap-2 pb-4 border-b border-slate-200">
              <div className="h-6 w-2/3 bg-slate-200 rounded" />
              <div className="h-3.5 w-1/3 bg-slate-100 rounded" />
              <div className="h-4 w-1/2 bg-slate-200 rounded mt-1" />
            </div>
            <div className="flex justify-between">
              <div className="h-3.5 w-1/3 bg-slate-100 rounded" />
              <div className="h-3.5 w-1/4 bg-slate-100 rounded" />
            </div>
            <div className="h-12 w-full bg-slate-50 border border-slate-200 rounded" />
            <div className="space-y-3 pt-4">
              <div className="h-4 w-1/3 bg-slate-200 rounded" />
              <div className="h-3.5 w-full bg-slate-100 rounded" />
              <div className="h-3.5 w-5/6 bg-slate-100 rounded" />
              <div className="grid grid-cols-2 gap-2 pl-6 pt-1">
                <div className="h-3 w-3/4 bg-slate-100 rounded" />
                <div className="h-3 w-2/3 bg-slate-100 rounded" />
                <div className="h-3 w-2/3 bg-slate-100 rounded" />
                <div className="h-3 w-3/4 bg-slate-100 rounded" />
              </div>
              <div className="h-3.5 w-full bg-slate-100 rounded mt-4" />
              <div className="h-3.5 w-4/5 bg-slate-100 rounded" />
              <div className="h-24 w-full bg-slate-50 border border-slate-200 rounded mt-3" />
            </div>
          </div>
        ) : (
          <div className="relative w-full flex flex-col items-center">
            {!hasContent && (
              <div className="no-print absolute inset-x-0 top-24 flex flex-col items-center text-center px-6 pointer-events-none z-10">
                <p className="text-sm font-semibold text-slate-700">
                  Your A4 exam paper preview will appear here
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-sm leading-relaxed">
                  Upload a handwritten or printed question paper on the left, or try the sample exam
                  sheet to test editing and MS Word export right away.
                </p>
                <button
                  type="button"
                  onClick={onLoadSample}
                  className="pointer-events-auto mt-4 px-4 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors cursor-pointer"
                >
                  Load Sample Exam Paper
                </button>
              </div>
            )}

            {layoutMode === 'two-up' ? (
              <div className="two-up-sheet-wrapper">
                <div className="two-up-half two-up-half-left">
                  <div
                    ref={editorRef}
                    contentEditable
                    suppressContentEditableWarning
                    onInput={() => emitChange(false)}
                    onKeyDown={handleEditorKeyDown}
                    spellCheck
                    aria-label="Editable left half of 2-Up exam sheet"
                    className={sheetClassName}
                    style={{ fontFamily: fontCss }}
                  />
                </div>
                <div className="two-up-half" aria-label="Mirrored second copy for 2-Up printing">
                  <div
                    ref={mirrorRef}
                    className={sheetClassName}
                    style={{ fontFamily: fontCss }}
                  />
                </div>
              </div>
            ) : (
              <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                onInput={() => emitChange(false)}
                onKeyDown={handleEditorKeyDown}
                spellCheck
                aria-label="Editable A4 exam paper sheet"
                className={sheetClassName}
                style={{ fontFamily: fontCss }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
