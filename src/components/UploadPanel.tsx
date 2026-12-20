import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Loader2,
  Wand2,
} from 'lucide-react';
import { FORMAT_PRESETS } from '../data/presets';
import type {
  HeaderDetails,
  PresetId,
  UploadedFilePayload,
} from '../types/exam';
import { FileDropBox } from './FileDropBox';

interface UploadPanelProps {
  questionFiles: UploadedFilePayload[];
  onQuestionFilesChange: (files: UploadedFilePayload[]) => void;
  questionText: string;
  onQuestionTextChange: (text: string) => void;
  templateMode: 'preset' | 'custom';
  onTemplateModeChange: (mode: 'preset' | 'custom') => void;
  presetId: PresetId;
  onPresetIdChange: (id: PresetId) => void;
  templateFiles: UploadedFilePayload[];
  onTemplateFilesChange: (files: UploadedFilePayload[]) => void;
  templateText: string;
  onTemplateTextChange: (text: string) => void;
  headerOverride: HeaderDetails;
  onHeaderOverrideChange: (header: HeaderDetails) => void;
  onApplyHeaderToPreview: () => void;
  preserveDevanagari: boolean;
  onPreserveDevanagariChange: (val: boolean) => void;
  flagUnclear: boolean;
  onFlagUnclearChange: (val: boolean) => void;
  onExtract: () => void;
  onLoadSample: () => void;
  isExtracting: boolean;
  errorMessage: string | null;
  hasPaperContent: boolean;
}

export function UploadPanel({
  questionFiles,
  onQuestionFilesChange,
  questionText,
  onQuestionTextChange,
  templateMode,
  onTemplateModeChange,
  presetId,
  onPresetIdChange,
  templateFiles,
  onTemplateFilesChange,
  templateText,
  onTemplateTextChange,
  headerOverride,
  onHeaderOverrideChange,
  onApplyHeaderToPreview,
  preserveDevanagari,
  onPreserveDevanagariChange,
  flagUnclear,
  onFlagUnclearChange,
  onExtract,
  onLoadSample,
  isExtracting,
  errorMessage,
  hasPaperContent,
}: UploadPanelProps) {
  const [headerOpen, setHeaderOpen] = useState(false);

  const updateHeaderField = (field: keyof HeaderDetails, value: string) => {
    onHeaderOverrideChange({ ...headerOverride, [field]: value });
  };

  const canConvert = questionFiles.length > 0 || questionText.trim().length > 0;

  return (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="flex-1 overflow-y-auto thin-scroll p-5 space-y-6">
        {/* Intro Action Row */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">1. Upload & Setup</h2>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              Upload photos, PDFs, or raw text to convert into a formatted Word exam sheet.
            </p>
          </div>
          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            Load Sample
          </button>
        </div>

        {/* Left Upload Box: Written Question Paper */}
        <FileDropBox
          label="Written Question Paper"
          helperText="JPG, PNG, WEBP, or PDF · up to 8 pages (10 MB each)"
          files={questionFiles}
          onFilesChange={onQuestionFilesChange}
          rawText={questionText}
          onRawTextChange={onQuestionTextChange}
          textPlaceholder="Paste raw exam questions here (English, math symbols, or नेपाली/Devanagari)..."
          multiple
          showCameraButton
          maxFiles={8}
        />

        <hr className="border-slate-100" />

        {/* Right Upload Box: Format / Template */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Format / Template</h3>
            <div
              className="inline-flex rounded-md bg-slate-100 p-0.5 border border-slate-200"
              role="tablist"
              aria-label="Template source"
            >
              <button
                type="button"
                role="tab"
                aria-selected={templateMode === 'preset'}
                onClick={() => onTemplateModeChange('preset')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  templateMode === 'preset'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Presets
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={templateMode === 'custom'}
                onClick={() => onTemplateModeChange('custom')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  templateMode === 'custom'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Custom Sample
              </button>
            </div>
          </div>

          {templateMode === 'preset' ? (
            <div className="space-y-2" role="radiogroup" aria-label="Exam layout presets">
              {FORMAT_PRESETS.map((preset) => {
                const active = preset.id === presetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onPresetIdChange(preset.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'border-indigo-500 bg-indigo-50/50'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          active ? 'text-indigo-900' : 'text-slate-900'
                        }`}
                      >
                        {preset.name}
                      </span>
                      {active && (
                        <span className="text-[11px] font-medium text-indigo-700">Selected</span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          ) : (
            <FileDropBox
              label="Sample Layout File"
              helperText="Upload an image or PDF of your desired exam format"
              files={templateFiles}
              onFilesChange={onTemplateFilesChange}
              rawText={templateText}
              onRawTextChange={onTemplateTextChange}
              textPlaceholder="Describe or paste your desired section headings, header order, and mark format..."
              multiple={false}
              maxFiles={2}
            />
          )}
        </div>

        <hr className="border-slate-100" />

        {/* Header Override Form (Collapsible) */}
        <div>
          <button
            type="button"
            onClick={() => setHeaderOpen((prev) => !prev)}
            aria-expanded={headerOpen}
            className="w-full flex items-center justify-between text-left py-1 cursor-pointer"
          >
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Header Details Override</h3>
              <p className="text-[11px] text-slate-500">
                Optional · overrides school name, subject, marks, and time
              </p>
            </div>
            {headerOpen ? (
              <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
            )}
          </button>

          {headerOpen && (
            <div className="mt-3 space-y-2.5 pt-2">
              <div className="space-y-1">
                <label
                  htmlFor="hdr-school"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  School / College Name
                </label>
                <input
                  id="hdr-school"
                  type="text"
                  value={headerOverride.schoolName}
                  onChange={(e) => updateHeaderField('schoolName', e.target.value)}
                  placeholder="e.g., Sunrise Secondary School"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="hdr-address"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  Address
                </label>
                <input
                  id="hdr-address"
                  type="text"
                  value={headerOverride.address}
                  onChange={(e) => updateHeaderField('address', e.target.value)}
                  placeholder="e.g., Kathmandu, Nepal"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="hdr-exam"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  Exam Name
                </label>
                <input
                  id="hdr-exam"
                  type="text"
                  value={headerOverride.examName}
                  onChange={(e) => updateHeaderField('examName', e.target.value)}
                  placeholder="e.g., First Terminal Examination 2083"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label
                    htmlFor="hdr-subject"
                    className="block text-[11px] font-medium text-slate-600"
                  >
                    Subject
                  </label>
                  <input
                    id="hdr-subject"
                    type="text"
                    value={headerOverride.subject}
                    onChange={(e) => updateHeaderField('subject', e.target.value)}
                    placeholder="Science"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="hdr-class"
                    className="block text-[11px] font-medium text-slate-600"
                  >
                    Class / Grade
                  </label>
                  <input
                    id="hdr-class"
                    type="text"
                    value={headerOverride.classGrade}
                    onChange={(e) => updateHeaderField('classGrade', e.target.value)}
                    placeholder="Grade 9"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <label
                    htmlFor="hdr-time"
                    className="block text-[11px] font-medium text-slate-600"
                  >
                    Time Allowed
                  </label>
                  <input
                    id="hdr-time"
                    type="text"
                    value={headerOverride.timeAllowed}
                    onChange={(e) => updateHeaderField('timeAllowed', e.target.value)}
                    placeholder="2 hrs"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="hdr-fm"
                    className="block text-[11px] font-medium text-slate-600"
                  >
                    Full Marks
                  </label>
                  <input
                    id="hdr-fm"
                    type="text"
                    value={headerOverride.fullMarks}
                    onChange={(e) => updateHeaderField('fullMarks', e.target.value)}
                    placeholder="75"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="hdr-pm"
                    className="block text-[11px] font-medium text-slate-600"
                  >
                    Pass Marks
                  </label>
                  <input
                    id="hdr-pm"
                    type="text"
                    value={headerOverride.passMarks}
                    onChange={(e) => updateHeaderField('passMarks', e.target.value)}
                    placeholder="30"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 tabular-nums"
                  />
                </div>
              </div>

              {hasPaperContent && (
                <button
                  type="button"
                  onClick={onApplyHeaderToPreview}
                  className="w-full mt-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors cursor-pointer"
                >
                  Update Header in Live Preview
                </button>
              )}
            </div>
          )}
        </div>

        <hr className="border-slate-100" />

        {/* Transcription Options */}
        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-900">Transcription Options</h3>
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={preserveDevanagari}
              onChange={(e) => onPreserveDevanagariChange(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span className="text-xs text-slate-700 leading-snug">
              Preserve Unicode Devanagari / Nepali text (नेपाली) accurately
            </span>
          </label>
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={flagUnclear}
              onChange={(e) => onFlagUnclearChange(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span className="text-xs text-slate-700 leading-snug">
              Also mark uncertain guesses with{' '}
              <span className="font-mono text-[11px] bg-amber-100 text-amber-900 px-1 rounded">
                [Check: word]
              </span>{' '}
              for review (when off, spellings are auto-corrected directly)
            </span>
          </label>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3 leading-relaxed"
          >
            <strong className="font-semibold block mb-0.5">Conversion failed</strong>
            {errorMessage}
          </div>
        )}
      </div>

      {/* Sticky Action Bar inside Left Panel */}
      <div className="p-4 border-t border-slate-200 bg-white space-y-2 shrink-0">
        <button
          type="button"
          onClick={onExtract}
          disabled={isExtracting || !canConvert}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          {isExtracting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              Transcribing & Formatting...
            </>
          ) : (
            <>
              <Wand2 className="w-4 h-4" aria-hidden="true" />
              Convert with Gemini AI
            </>
          )}
        </button>
        {!canConvert && (
          <p className="text-[11px] text-slate-500 text-center">
            Upload a paper, paste text, or click Load Sample to begin.
          </p>
        )}
      </div>
    </div>
  );
}
