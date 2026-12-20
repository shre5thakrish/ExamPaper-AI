import { useRef, useState } from 'react';
import { Camera, FileText, Trash2, Upload } from 'lucide-react';
import type { UploadedFilePayload } from '../types/exam';

interface FileDropBoxProps {
  label: string;
  helperText: string;
  files: UploadedFilePayload[];
  onFilesChange: (files: UploadedFilePayload[]) => void;
  rawText: string;
  onRawTextChange: (text: string) => void;
  textPlaceholder: string;
  multiple?: boolean;
  showCameraButton?: boolean;
  maxFiles?: number;
}

const ACCEPTED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);
const MAX_BYTES = 10 * 1024 * 1024; // 10 MB per file

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

const MAX_IMAGE_DIM = 1600;
const COMPRESS_THRESHOLD_BYTES = 450 * 1024;

function compressImageIfNeeded(
  file: File,
  mimeType: string
): Promise<{ base64Data: string; mimeType: string; size: number }> {
  return new Promise((resolve, reject) => {
    // Only compress images larger than threshold or high-res photos
    if (!mimeType.startsWith('image/')) {
      readFileAsBase64(file)
        .then((base64Data) => resolve({ base64Data, mimeType, size: file.size }))
        .catch(reject);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const { naturalWidth: w, naturalHeight: h } = img;
      const needsResize = w > MAX_IMAGE_DIM || h > MAX_IMAGE_DIM;
      const needsCompress = file.size > COMPRESS_THRESHOLD_BYTES;

      if (!needsResize && !needsCompress) {
        readFileAsBase64(file)
          .then((base64Data) => resolve({ base64Data, mimeType, size: file.size }))
          .catch(reject);
        return;
      }

      const scale = needsResize ? Math.min(MAX_IMAGE_DIM / w, MAX_IMAGE_DIM / h) : 1;
      const targetW = Math.max(1, Math.round(w * scale));
      const targetH = Math.max(1, Math.round(h * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        readFileAsBase64(file)
          .then((base64Data) => resolve({ base64Data, mimeType, size: file.size }))
          .catch(reject);
        return;
      }

      // White background ensures transparent PNGs remain crisp dark-on-white for OCR
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      const commaIdx = dataUrl.indexOf(',');
      const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      const approxBytes = Math.round((base64Data.length * 3) / 4);

      if (approxBytes < file.size || needsResize) {
        resolve({ base64Data, mimeType: 'image/jpeg', size: approxBytes });
      } else {
        readFileAsBase64(file)
          .then((raw) => resolve({ base64Data: raw, mimeType, size: file.size }))
          .catch(reject);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      readFileAsBase64(file)
        .then((base64Data) => resolve({ base64Data, mimeType, size: file.size }))
        .catch(reject);
    };
    img.src = objectUrl;
  });
}

function inferMimeType(file: File): string {
  if (file.type) return file.type.toLowerCase();
  const ext = file.name.toLowerCase().split('.').pop() || '';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'pdf') return 'application/pdf';
  return '';
}

export function FileDropBox({
  label,
  helperText,
  files,
  onFilesChange,
  rawText,
  onRawTextChange,
  textPlaceholder,
  multiple = true,
  showCameraButton = false,
  maxFiles = 8,
}: FileDropBoxProps) {
  const [inputMode, setInputMode] = useState<'file' | 'text'>('file');
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handleFileList = async (selected: FileList | null) => {
    if (!selected || selected.length === 0) return;
    setUploadError(null);
    const incoming = Array.from(selected);
    const nextFiles: UploadedFilePayload[] = multiple ? [...files] : [];

    for (const file of incoming) {
      if (nextFiles.length >= maxFiles) {
        setUploadError(`Maximum ${maxFiles} files allowed.`);
        break;
      }
      const mimeType = inferMimeType(file);
      if (!ACCEPTED_TYPES.has(mimeType)) {
        setUploadError(
          `Skipped "${file.name}" — only JPG, PNG, WEBP, and PDF files are supported.`
        );
        continue;
      }
      if (file.size > MAX_BYTES) {
        setUploadError(`Skipped "${file.name}" — exceeds 10 MB limit.`);
        continue;
      }
      try {
        const processed = await compressImageIfNeeded(file, mimeType);
        const previewUrl = processed.mimeType.startsWith('image/')
          ? URL.createObjectURL(file)
          : undefined;
        nextFiles.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          mimeType: processed.mimeType,
          base64Data: processed.base64Data,
          size: processed.size,
          previewUrl,
        });
      } catch {
        setUploadError(`Failed to read "${file.name}".`);
      }
    }

    onFilesChange(nextFiles);
  };

  const removeFile = (id: string) => {
    const target = files.find((f) => f.id === id);
    if (target?.previewUrl) {
      URL.revokeObjectURL(target.previewUrl);
    }
    onFilesChange(files.filter((f) => f.id !== id));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">{label}</h3>
        <div
          className="inline-flex rounded-md bg-slate-100 p-0.5 border border-slate-200"
          role="tablist"
          aria-label={`${label} input mode`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === 'file'}
            onClick={() => setInputMode('file')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              inputMode === 'file'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Files / PDF
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === 'text'}
            onClick={() => setInputMode('text')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              inputMode === 'text'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Paste Text
          </button>
        </div>
      </div>

      {inputMode === 'file' ? (
        <div className="space-y-2.5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              void handleFileList(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex flex-col items-center justify-center text-center rounded-lg border border-dashed px-4 py-5 transition-colors cursor-pointer ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50/70'
                : 'border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-indigo-50/30'
            }`}
          >
            <Upload className="w-5 h-5 text-indigo-600 mb-2" aria-hidden="true" />
            <p className="text-xs font-medium text-slate-800">
              Drop files here or <span className="text-indigo-600 underline underline-offset-2">browse</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-1">{helperText}</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              multiple={multiple}
              className="hidden"
              onChange={(e) => {
                void handleFileList(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          {showCameraButton && (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                Snap Photo with Camera
              </button>
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  void handleFileList(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>
          )}

          {uploadError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-2.5 py-1.5">
              {uploadError}
            </p>
          )}

          {files.length > 0 && (
            <ul className="space-y-1.5" aria-label={`Uploaded files for ${label}`}>
              {files.map((file) => (
                <li
                  key={file.id}
                  className="flex items-center gap-2.5 p-2 bg-white border border-slate-200 rounded-md"
                >
                  {file.previewUrl ? (
                    <img
                      src={file.previewUrl}
                      alt={file.name}
                      className="w-9 h-9 rounded object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4 text-slate-600" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-900 truncate">{file.name}</p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {file.mimeType === 'application/pdf' ? 'PDF' : 'Image'} · {formatBytes(file.size)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFile(file.id)}
                    aria-label={`Remove ${file.name}`}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="space-y-1.5">
          <textarea
            value={rawText}
            onChange={(e) => onRawTextChange(e.target.value)}
            placeholder={textPlaceholder}
            rows={5}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 resize-y font-sans leading-relaxed"
          />
          {rawText.length > 0 && (
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="tabular-nums">{rawText.length.toLocaleString()} characters</span>
              <button
                type="button"
                onClick={() => onRawTextChange('')}
                className="text-slate-600 hover:text-red-600 transition-colors cursor-pointer"
              >
                Clear text
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
