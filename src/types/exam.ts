export type LayoutMode = 'standard' | 'two-up' | 'two-column';

export type SpacingLevel = 'compact' | 'normal' | 'spacious';

export type NepaliExportMode = 'unicode' | 'preeti';

export type PresetId = 'school-term' | 'mcq-objective' | 'college-exam';

export type PaperFontId =
  | 'Times New Roman'
  | 'Arial'
  | 'Calibri'
  | 'Noto Sans Devanagari';

export interface UploadedFilePayload {
  id: string;
  name: string;
  mimeType: string;
  base64Data: string;
  size: number;
  previewUrl?: string;
}

export interface HeaderDetails {
  schoolName: string;
  address: string;
  examName: string;
  subject: string;
  classGrade: string;
  timeAllowed: string;
  fullMarks: string;
  passMarks: string;
}

export interface ExamItemTable {
  headers: string[];
  rows: string[][];
}

export interface ExamItem {
  number?: string;
  text: string;
  marks?: string;
  options?: string[];
  subQuestions?: Array<{
    label: string;
    text: string;
    marks?: string;
  }>;
  table?: ExamItemTable;
  isNote?: boolean;
}

export interface ExamSection {
  title: string;
  instruction?: string;
  marksLabel?: string;
  items: ExamItem[];
}

export interface ExamPaperData {
  header: HeaderDetails;
  generalInstructions: string[];
  sections: ExamSection[];
  footerNote?: string;
}

export interface AnswerKeyItem {
  number: string;
  answer: string;
  markingSteps?: string[];
  marks?: string;
}

export interface AnswerKeySection {
  title: string;
  totalMarks?: string;
  items: AnswerKeyItem[];
}

export interface AnswerKeyData {
  title: string;
  subject: string;
  classGrade: string;
  fullMarks: string;
  notes?: string[];
  sections: AnswerKeySection[];
}

export interface FormatPreset {
  id: PresetId;
  name: string;
  shortLabel: string;
  description: string;
  structureHint: string;
  defaultHeader: Partial<HeaderDetails>;
}

export interface ExtractPaperRequest {
  questionFiles: Array<{
    name: string;
    mimeType: string;
    base64Data: string;
  }>;
  questionText: string;
  templateMode: 'preset' | 'custom';
  presetId: PresetId;
  templateFiles: Array<{
    name: string;
    mimeType: string;
    base64Data: string;
  }>;
  templateText: string;
  headerOverride: HeaderDetails;
  preserveDevanagari: boolean;
  flagUnclear: boolean;
}
