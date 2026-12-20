import { useEffect, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { AnswerKeyModal } from './components/AnswerKeyModal';
import { PaperEditor } from './components/PaperEditor';
import { UploadPanel } from './components/UploadPanel';
import { SAMPLE_EXAM_PAPER, SAMPLE_QUESTION_TEXT } from './data/presets';
import type {
  AnswerKeyData,
  ExamPaperData,
  HeaderDetails,
  LayoutMode,
  NepaliExportMode,
  PaperFontId,
  PresetId,
  SpacingLevel,
  UploadedFilePayload,
} from './types/exam';
import { exportHtmlToDocx } from './utils/docxExport';
import {
  buildHeaderHtml,
  examPaperToHtml,
  sanitizePaperHtml,
} from './utils/paperHtml';

const EMPTY_HEADER: HeaderDetails = {
  schoolName: '',
  address: '',
  examName: '',
  subject: '',
  classGrade: '',
  timeAllowed: '',
  fullMarks: '',
  passMarks: '',
};

const DRAFT_STORAGE_KEY = 'exampaper_ai_draft_v2';
const LEGACY_DRAFT_STORAGE_KEY = 'exampaper_ai_draft_v1';

interface SavedDraft {
  html: string;
  font: PaperFontId;
  headerOverride: HeaderDetails;
  presetId: PresetId;
  layoutMode: LayoutMode;
  spacing: SpacingLevel;
  nepaliMode: NepaliExportMode;
}

function loadDraft(): SavedDraft | null {
  try {
    const rawV2 = localStorage.getItem(DRAFT_STORAGE_KEY);
    const rawV1 = !rawV2 ? localStorage.getItem(LEGACY_DRAFT_STORAGE_KEY) : null;
    const raw = rawV2 || rawV1;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedDraft>;
    if (typeof parsed.html !== 'string') return null;
    return {
      html: sanitizePaperHtml(parsed.html),
      font:
        parsed.font === 'Arial' ||
        parsed.font === 'Calibri' ||
        parsed.font === 'Noto Sans Devanagari' ||
        parsed.font === 'Times New Roman'
          ? parsed.font
          : 'Times New Roman',
      headerOverride: { ...EMPTY_HEADER, ...(parsed.headerOverride ?? {}) },
      presetId:
        parsed.presetId === 'mcq-objective' ||
        parsed.presetId === 'college-exam' ||
        parsed.presetId === 'school-term'
          ? parsed.presetId
          : 'school-term',
      layoutMode:
        parsed.layoutMode === 'two-up' || parsed.layoutMode === 'two-column'
          ? parsed.layoutMode
          : 'standard',
      spacing:
        parsed.spacing === 'compact' || parsed.spacing === 'spacious'
          ? parsed.spacing
          : 'normal',
      nepaliMode: rawV2
        ? parsed.nepaliMode === 'unicode'
          ? 'unicode'
          : 'preeti'
        : 'preeti',
    };
  } catch {
    return null;
  }
}

function htmlToPlainText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.innerText || doc.body.textContent || '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export default function App() {
  const initialDraft = loadDraft();

  const [mobileTab, setMobileTab] = useState<'upload' | 'editor'>('upload');
  const [questionFiles, setQuestionFiles] = useState<UploadedFilePayload[]>([]);
  const [questionText, setQuestionText] = useState('');
  const [templateMode, setTemplateMode] = useState<'preset' | 'custom'>('preset');
  const [presetId, setPresetId] = useState<PresetId>(
    initialDraft?.presetId ?? 'school-term'
  );
  const [templateFiles, setTemplateFiles] = useState<UploadedFilePayload[]>([]);
  const [templateText, setTemplateText] = useState('');
  const [headerOverride, setHeaderOverride] = useState<HeaderDetails>(
    initialDraft?.headerOverride ?? EMPTY_HEADER
  );
  const [preserveDevanagari, setPreserveDevanagari] = useState(true);
  const [flagUnclear, setFlagUnclear] = useState(false);

  const [paperHtml, setPaperHtml] = useState<string>(initialDraft?.html ?? '');
  const [editorVersion, setEditorVersion] = useState(0);
  const [selectedFont, setSelectedFont] = useState<PaperFontId>(
    initialDraft?.font ?? 'Times New Roman'
  );
  const [layoutMode, setLayoutMode] = useState<LayoutMode>(
    initialDraft?.layoutMode ?? 'standard'
  );
  const [spacing, setSpacing] = useState<SpacingLevel>(
    initialDraft?.spacing ?? 'normal'
  );
  const [nepaliMode, setNepaliMode] = useState<NepaliExportMode>(
    initialDraft?.nepaliMode ?? 'preeti'
  );

  const [isExtracting, setIsExtracting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [answerKeyOpen, setAnswerKeyOpen] = useState(false);
  const [isGeneratingKey, setIsGeneratingKey] = useState(false);
  const [answerKeyError, setAnswerKeyError] = useState<string | null>(null);
  const [answerKey, setAnswerKey] = useState<AnswerKeyData | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  useEffect(() => {
    try {
      const payload: SavedDraft = {
        html: paperHtml,
        font: selectedFont,
        headerOverride,
        presetId,
        layoutMode,
        spacing,
        nepaliMode,
      };
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [paperHtml, selectedFont, headerOverride, presetId, layoutMode, spacing, nepaliMode]);

  const handleLoadSample = () => {
    setErrorMessage(null);
    setQuestionText(SAMPLE_QUESTION_TEXT);
    setHeaderOverride(SAMPLE_EXAM_PAPER.header);
    setPresetId('school-term');
    setTemplateMode('preset');
    setAnswerKey(null);
    const html = examPaperToHtml(SAMPLE_EXAM_PAPER);
    setPaperHtml(html);
    setEditorVersion((v) => v + 1);
    setMobileTab('editor');
    showToast('Sample question paper loaded. Click any line to edit or export .docx.');
  };

  const handleClearSheet = () => {
    questionFiles.forEach((f) => {
      if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
    });
    templateFiles.forEach((f) => {
      if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
    });
    setQuestionFiles([]);
    setQuestionText('');
    setTemplateFiles([]);
    setTemplateText('');
    setHeaderOverride(EMPTY_HEADER);
    setPaperHtml('');
    setAnswerKey(null);
    setAnswerKeyError(null);
    setErrorMessage(null);
    setEditorVersion((v) => v + 1);
    setMobileTab('upload');
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      localStorage.removeItem(LEGACY_DRAFT_STORAGE_KEY);
    } catch {
      // Ignore
    }
    showToast('Workspace cleared for a new exam paper.');
  };

  const handleApplyHeaderToPreview = () => {
    if (!paperHtml.trim()) return;
    const parser = new DOMParser();
    const doc = parser.parseFromString(paperHtml, 'text/html');
    const newHeaderDoc = parser.parseFromString(
      buildHeaderHtml(headerOverride),
      'text/html'
    );
    const oldHeaderBlock = doc.querySelector('.exam-header-block');
    const oldMetaTable = doc.querySelector('.exam-meta-table');
    const oldDivider = doc.querySelector('hr.exam-divider');

    const newHeaderBlock = newHeaderDoc.querySelector('.exam-header-block');
    const newMetaTable = newHeaderDoc.querySelector('.exam-meta-table');

    if (oldHeaderBlock && newHeaderBlock) {
      oldHeaderBlock.replaceWith(newHeaderBlock);
    }
    if (oldMetaTable && newMetaTable) {
      oldMetaTable.replaceWith(newMetaTable);
    }
    if (!oldHeaderBlock && newHeaderBlock) {
      doc.body.prepend(newHeaderBlock);
      if (newMetaTable) {
        newHeaderBlock.insertAdjacentElement('afterend', newMetaTable);
      }
      if (!oldDivider) {
        const hr = doc.createElement('hr');
        hr.className = 'exam-divider';
        (newMetaTable ?? newHeaderBlock).insertAdjacentElement('afterend', hr);
      }
    }

    const updated = sanitizePaperHtml(doc.body.innerHTML);
    setPaperHtml(updated);
    setEditorVersion((v) => v + 1);
    setMobileTab('editor');
    showToast('Exam header updated in live preview.');
  };

  const handleExtract = async () => {
    setErrorMessage(null);
    setIsExtracting(true);
    setMobileTab('editor');

    try {
      const response = await fetch('/api/extract-paper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionFiles: questionFiles.map((f) => ({
            name: f.name,
            mimeType: f.mimeType,
            base64Data: f.base64Data,
          })),
          questionText,
          templateMode,
          presetId,
          templateFiles: templateFiles.map((f) => ({
            name: f.name,
            mimeType: f.mimeType,
            base64Data: f.base64Data,
          })),
          templateText,
          headerOverride,
          preserveDevanagari,
          flagUnclear,
        }),
      });

      const data = (await response.json()) as {
        paper?: ExamPaperData;
        error?: string;
      };

      if (!response.ok || !data.paper) {
        throw new Error(data.error || 'Could not extract exam paper. Please try again.');
      }

      const paper = data.paper;
      const html = examPaperToHtml(paper);
      setPaperHtml(html);
      setHeaderOverride(paper.header);
      setAnswerKey(null);
      setEditorVersion((v) => v + 1);
      showToast(
        flagUnclear
          ? 'Exam paper formatted! Review any highlighted [Check] words before exporting.'
          : 'Exam paper formatted with automatic spelling correction.'
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unexpected error while calling Gemini AI.';
      setErrorMessage(message);
      setMobileTab('upload');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleGenerateAnswerKey = async () => {
    const plainText = htmlToPlainText(paperHtml);
    if (!plainText) return;

    setAnswerKeyOpen(true);
    setIsGeneratingKey(true);
    setAnswerKeyError(null);

    try {
      const response = await fetch('/api/generate-answer-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperText: plainText,
          examName: headerOverride.examName,
          subject: headerOverride.subject,
          classGrade: headerOverride.classGrade,
          fullMarks: headerOverride.fullMarks,
        }),
      });

      const data = (await response.json()) as {
        answerKey?: AnswerKeyData;
        error?: string;
      };

      if (!response.ok || !data.answerKey) {
        throw new Error(data.error || 'Could not generate the answer key.');
      }

      setAnswerKey(data.answerKey);
    } catch (err) {
      setAnswerKeyError(
        err instanceof Error ? err.message : 'Unexpected error while generating answer key.'
      );
    } finally {
      setIsGeneratingKey(false);
    }
  };

  const handleDownloadDocx = async () => {
    if (!paperHtml.trim() || isExporting) return;
    setIsExporting(true);
    try {
      const baseName = [
        headerOverride.subject || 'ExamPaper',
        headerOverride.classGrade,
        layoutMode === 'two-up' ? '2Up' : layoutMode === 'two-column' ? '2Col' : '',
        nepaliMode === 'preeti' ? 'Preeti' : '',
      ]
        .filter(Boolean)
        .join('_');
      await exportHtmlToDocx(paperHtml, {
        font: selectedFont,
        nepaliMode,
        layoutMode,
        spacing,
        fileNameBase: baseName || 'ExamPaper',
      });
      showToast(
        nepaliMode === 'preeti'
          ? 'Downloaded .docx with Preeti Nepali font mapping.'
          : 'Downloaded Word (.docx) file successfully.'
      );
    } catch (err) {
      console.error('DOCX export error:', err);
      setErrorMessage('Failed to generate the Word (.docx) file. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = () => {
    if (!paperHtml.trim()) return;
    window.print();
  };

  const hasPaperContent = paperHtml.trim().length > 0;

  return (
    <div className="h-screen flex flex-col bg-white overflow-hidden">
      {/* Top Bar Contract: Single row, 3 clean zones (hidden on print) */}
      <header className="no-print h-14 px-4 md:px-6 border-b border-slate-200 bg-white flex items-center justify-between gap-8 shrink-0">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
          }}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          ExamPaper AI
        </a>

        {/* Zone 2: Clean single-line utility links */}
        <nav
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          aria-label="Workspace actions"
        >
          <button
            type="button"
            onClick={handleLoadSample}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Load Sample
          </button>
          <button
            type="button"
            onClick={handleClearSheet}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            New Paper
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={!hasPaperContent}
            className="hover:text-slate-900 hover:underline underline-offset-4 disabled:opacity-40 disabled:no-underline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Print PDF
          </button>
        </nav>

        {/* Zone 3: Primary Download CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => void handleDownloadDocx()}
            disabled={!hasPaperContent || isExporting}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                Exporting...
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Download .docx
              </>
            )}
          </button>
        </div>
      </header>

      {/* Mobile View Switcher */}
      <div className="no-print lg:hidden px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-1 shrink-0">
        <div className="grid grid-cols-2 w-full gap-1 bg-slate-200/70 p-0.5 rounded-lg">
          <button
            type="button"
            onClick={() => setMobileTab('upload')}
            className={`py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mobileTab === 'upload'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            1. Upload & Setup
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('editor')}
            className={`py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mobileTab === 'editor'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            2. A4 Paper Editor
          </button>
        </div>
      </div>

      {/* Main Split-Screen Workspace */}
      <main className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Control Panel */}
        <aside
          className={`no-print w-full lg:w-[400px] xl:w-[420px] shrink-0 h-full overflow-hidden ${
            mobileTab === 'upload' ? 'block' : 'hidden lg:block'
          }`}
        >
          <UploadPanel
            questionFiles={questionFiles}
            onQuestionFilesChange={setQuestionFiles}
            questionText={questionText}
            onQuestionTextChange={setQuestionText}
            templateMode={templateMode}
            onTemplateModeChange={setTemplateMode}
            presetId={presetId}
            onPresetIdChange={setPresetId}
            templateFiles={templateFiles}
            onTemplateFilesChange={setTemplateFiles}
            templateText={templateText}
            onTemplateTextChange={setTemplateText}
            headerOverride={headerOverride}
            onHeaderOverrideChange={setHeaderOverride}
            onApplyHeaderToPreview={handleApplyHeaderToPreview}
            preserveDevanagari={preserveDevanagari}
            onPreserveDevanagariChange={setPreserveDevanagari}
            flagUnclear={flagUnclear}
            onFlagUnclearChange={setFlagUnclear}
            onExtract={() => void handleExtract()}
            onLoadSample={handleLoadSample}
            isExtracting={isExtracting}
            errorMessage={errorMessage}
            hasPaperContent={hasPaperContent}
          />
        </aside>

        {/* Right Live A4 Editor Stage */}
        <section
          className={`flex-1 min-w-0 h-full overflow-hidden ${
            mobileTab === 'editor' ? 'block' : 'hidden lg:block'
          }`}
        >
          <PaperEditor
            html={paperHtml}
            version={editorVersion}
            headerFullMarks={headerOverride.fullMarks}
            selectedFont={selectedFont}
            onFontChange={setSelectedFont}
            layoutMode={layoutMode}
            onLayoutModeChange={setLayoutMode}
            spacing={spacing}
            onSpacingChange={setSpacing}
            nepaliMode={nepaliMode}
            onNepaliModeChange={setNepaliMode}
            onHtmlChange={setPaperHtml}
            onPrint={handlePrint}
            onGenerateAnswerKey={() => void handleGenerateAnswerKey()}
            isGeneratingKey={isGeneratingKey}
            isExtracting={isExtracting}
            onLoadSample={handleLoadSample}
          />
        </section>
      </main>

      {/* Answer Key & Marking Scheme Modal */}
      <AnswerKeyModal
        isOpen={answerKeyOpen}
        onClose={() => setAnswerKeyOpen(false)}
        isLoading={isGeneratingKey}
        error={answerKeyError}
        answerKey={answerKey}
        selectedFont={selectedFont}
        nepaliMode={nepaliMode}
      />

      {/* Subtle Transient Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-4 right-4 z-50 max-w-sm bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
