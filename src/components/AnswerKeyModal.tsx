import { useEffect, useState } from 'react';
import { Check, Copy, Download, Loader2, X } from 'lucide-react';
import type { AnswerKeyData, NepaliExportMode, PaperFontId } from '../types/exam';
import { exportAnswerKeyToDocx } from '../utils/docxExport';

interface AnswerKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLoading: boolean;
  error: string | null;
  answerKey: AnswerKeyData | null;
  selectedFont: PaperFontId;
  nepaliMode: NepaliExportMode;
}

function answerKeyToPlainText(data: AnswerKeyData): string {
  const lines: string[] = [];
  lines.push(data.title || 'Answer Key & Marking Scheme');
  const meta = [
    data.classGrade ? `Class: ${data.classGrade}` : '',
    data.subject ? `Subject: ${data.subject}` : '',
    data.fullMarks ? `Full Marks: ${data.fullMarks}` : '',
  ]
    .filter(Boolean)
    .join(' | ');
  if (meta) lines.push(meta);
  lines.push('');

  if (data.notes && data.notes.length > 0) {
    lines.push(`Examiner Notes: ${data.notes.join(' ')}`);
    lines.push('');
  }

  for (const sec of data.sections || []) {
    lines.push(`${sec.title}${sec.totalMarks ? ` ${sec.totalMarks}` : ''}`);
    lines.push('----------------------------------------');
    for (const item of sec.items || []) {
      lines.push(
        `${item.number} ${item.answer}${item.marks ? `  ${item.marks}` : ''}`
      );
      if (item.markingSteps && item.markingSteps.length > 0) {
        for (const step of item.markingSteps) {
          lines.push(`   - ${step}`);
        }
      }
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

export function AnswerKeyModal({
  isOpen,
  onClose,
  isLoading,
  error,
  answerKey,
  selectedFont,
  nepaliMode,
}: AnswerKeyModalProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    if (!answerKey) return;
    try {
      await navigator.clipboard.writeText(answerKeyToPlainText(answerKey));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const handleDownload = async () => {
    if (!answerKey || isExporting) return;
    setIsExporting(true);
    try {
      await exportAnswerKeyToDocx(answerKey, selectedFont, nepaliMode);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="answer-key-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2
              id="answer-key-modal-title"
              className="text-base font-semibold text-slate-900 truncate"
            >
              Answer Key & Marking Scheme
            </h2>
            {answerKey && !isLoading && (
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {[answerKey.classGrade, answerKey.subject, answerKey.fullMarks ? `FM: ${answerKey.fullMarks}` : '']
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Answer Key modal"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto thin-scroll p-5">
          {isLoading ? (
            <div className="py-16 flex flex-col items-center justify-center text-center gap-3">
              <Loader2 className="w-6 h-6 text-indigo-600 animate-spin" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  Generating Answer Key & Marking Scheme...
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Creating concise answers and step-by-step mark allocations from your finalized paper.
                </p>
              </div>
            </div>
          ) : error ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-800 leading-relaxed"
            >
              <strong className="font-semibold block mb-1">Could not generate answer key</strong>
              {error}
            </div>
          ) : answerKey ? (
            <div className="space-y-5">
              {answerKey.notes && answerKey.notes.length > 0 && (
                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed">
                  <strong className="font-semibold text-slate-900">Examiner Notes: </strong>
                  {answerKey.notes.join(' ')}
                </div>
              )}

              {answerKey.sections.map((sec, sIdx) => (
                <div key={`${sec.title}-${sIdx}`} className="space-y-2">
                  <div className="flex items-baseline justify-between gap-3 border-b border-slate-200 pb-1">
                    <h3 className="text-sm font-semibold text-slate-900">{sec.title}</h3>
                    {sec.totalMarks && (
                      <span className="text-xs font-semibold text-slate-600 tabular-nums whitespace-nowrap shrink-0">
                        {sec.totalMarks}
                      </span>
                    )}
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <th className="py-2 px-3 font-semibold w-16">Q.No.</th>
                          <th className="py-2 px-3 font-semibold">Answer / Marking Steps</th>
                          <th className="py-2 px-3 font-semibold text-right w-20">Marks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {sec.items.map((item, iIdx) => (
                          <tr key={`${item.number}-${iIdx}`} className="align-top">
                            <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                              {item.number}
                            </td>
                            <td className="py-2.5 px-3 text-slate-800 leading-relaxed">
                              <div className="whitespace-pre-wrap">{item.answer}</div>
                              {item.markingSteps && item.markingSteps.length > 0 && (
                                <ul className="mt-1.5 space-y-0.5 pl-4 list-disc text-[11px] text-slate-600">
                                  {item.markingSteps.map((step, stIdx) => (
                                    <li key={stIdx}>{step}</li>
                                  ))}
                                </ul>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-700 text-right whitespace-nowrap tabular-nums">
                              {item.marks || ''}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
            <span>
              {nepaliMode === 'preeti'
                ? 'Exports Nepali answers using Preeti font mapping for MS Word.'
                : 'Exports using Unicode font formatting.'}
            </span>
            {nepaliMode === 'preeti' && (
              <a
                href="/fonts/Preeti.ttf"
                download="Preeti.ttf"
                className="text-indigo-700 hover:text-indigo-800 font-medium underline underline-offset-2 whitespace-nowrap"
              >
                Download Preeti.ttf
              </a>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={!answerKey || isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy Text
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={!answerKey || isLoading || isExporting}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  Exporting...
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Download Answer Key (.docx)
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
