import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_DOC_MIME = new Set(['application/pdf']);
const ALLOWED_PRESETS = new Set(['school-term', 'mcq-objective', 'college-exam']);
const MAX_FILES_PER_BUCKET = 8;
const MAX_BASE64_LENGTH = 14 * 1024 * 1024; // ~10 MB binary
const MAX_TEXT_LENGTH = 60000;

const PRESET_INSTRUCTIONS: Record<string, string> = {
  'school-term': `Follow a classic "School Term Exam" format:
- Centered header with School Name, Address, Exam Name, Subject, Class/Grade, Time Allowed, Full Marks, Pass Marks.
- Brief general instructions (e.g., neat handwriting, marks indicated against each question).
- Group A: Objective Questions (Multiple Choice / Fill in the Blanks / True or False / Match the Following) if objective items exist.
- Group B: Very Short / Short Answer Questions.
- Group C: Long Answer / Analytical Questions.`,
  'mcq-objective': `Follow a "Multiple Choice / Objective Test" format:
- Centered header with Institution Name, Test Name, Subject, Class/Grade, Time Allowed, Full Marks, Pass Marks.
- Clear instruction explaining how to choose/mark the single best option.
- Organize into clean numbered parts (e.g., Part I: Multiple Choice Questions with (a), (b), (c), (d) options; Part II: Fill in the Blanks / True or False / Matching if present).
- Keep all four options clearly separated and labeled consistently.`,
  'college-exam': `Follow a formal "College Mid-Term / Final Exam" format:
- Formal centered academic header with College/University Name, Address, Examination Title, Course/Subject, Level/Semester, Time Allowed, Full Marks, Pass Marks.
- General instructions covering attempt count and equal/right-margin mark allocation.
- Formal Section A (Short / Brief Questions), Section B (Descriptive / Problem-Solving Questions), Section C (Comprehensive / Case Study / Long Questions) matching the source questions.`,
};

const EXAM_PAPER_SCHEMA = {
  type: 'object',
  properties: {
    header: {
      type: 'object',
      properties: {
        schoolName: { type: 'string' },
        address: { type: 'string' },
        examName: { type: 'string' },
        subject: { type: 'string' },
        classGrade: { type: 'string' },
        timeAllowed: { type: 'string' },
        fullMarks: { type: 'string' },
        passMarks: { type: 'string' },
      },
      required: [
        'schoolName',
        'address',
        'examName',
        'subject',
        'classGrade',
        'timeAllowed',
        'fullMarks',
        'passMarks',
      ],
    },
    generalInstructions: {
      type: 'array',
      items: { type: 'string' },
      description: 'Short general candidate instructions at the top of the exam paper.',
    },
    sections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: 'Section heading, e.g. Group A: Objective Questions',
          },
          instruction: {
            type: 'string',
            description: 'Optional sub-instruction such as Attempt all questions.',
          },
          marksLabel: {
            type: 'string',
            description: 'Right-aligned section mark breakdown, e.g. [5 × 1 = 5]',
          },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                number: {
                  type: 'string',
                  description: 'Question number or label, e.g. 1., 2., a)',
                },
                text: {
                  type: 'string',
                  description:
                    'Question stem or statement. Preserve exact math symbols, Unicode Devanagari/Nepali, and flag unclear words with [Check: word].',
                },
                marks: {
                  type: 'string',
                  description: 'Right-aligned marks string, e.g. [2] or [1+2=3]',
                },
                options: {
                  type: 'array',
                  items: { type: 'string' },
                  description:
                    'MCQ choices labeled cleanly like (a) ..., (b) ..., (c) ..., (d) ... if applicable.',
                },
                subQuestions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      label: { type: 'string' },
                      text: { type: 'string' },
                      marks: { type: 'string' },
                    },
                    required: ['label', 'text'],
                  },
                },
                table: {
                  type: 'object',
                  properties: {
                    headers: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                    rows: {
                      type: 'array',
                      items: {
                        type: 'array',
                        items: { type: 'string' },
                      },
                    },
                  },
                  required: ['headers', 'rows'],
                },
                isNote: {
                  type: 'boolean',
                  description: 'True if this item is an inline OR divider, passage note, or instruction.',
                },
              },
              required: ['text'],
            },
          },
        },
        required: ['title', 'items'],
      },
    },
    footerNote: {
      type: 'string',
      description: 'Closing mark line such as Best of Luck or End of Question Paper.',
    },
  },
  required: ['header', 'generalInstructions', 'sections'],
};

interface RawUploadFile {
  name?: unknown;
  mimeType?: unknown;
  base64Data?: unknown;
}

interface SanitizedUploadFile {
  name: string;
  mimeType: string;
  base64Data: string;
}

function validationError(message: string): Error & { status: number } {
  const err = new Error(message) as Error & { status: number };
  err.status = 400;
  return err;
}

function sanitizeFiles(raw: unknown, label: string): SanitizedUploadFile[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    throw validationError(`${label} must be an array.`);
  }
  if (raw.length > MAX_FILES_PER_BUCKET) {
    throw validationError(`Maximum ${MAX_FILES_PER_BUCKET} files allowed for ${label}.`);
  }
  const result: SanitizedUploadFile[] = [];
  for (const entry of raw as RawUploadFile[]) {
    if (!entry || typeof entry !== 'object') {
      throw validationError(`Invalid file item in ${label}.`);
    }
    const mimeType = typeof entry.mimeType === 'string' ? entry.mimeType.toLowerCase().trim() : '';
    if (!ALLOWED_IMAGE_MIME.has(mimeType) && !ALLOWED_DOC_MIME.has(mimeType)) {
      throw validationError(
        `Unsupported file type "${mimeType || 'unknown'}" in ${label}. Use JPG, PNG, WEBP, or PDF.`
      );
    }
    const rawBase64 = typeof entry.base64Data === 'string' ? entry.base64Data.trim() : '';
    const cleaned = rawBase64.replace(/^data:[^;]+;base64,/, '');
    if (!cleaned || cleaned.length > MAX_BASE64_LENGTH) {
      throw validationError(`File in ${label} is empty or exceeds the 10 MB limit.`);
    }
    if (!/^[A-Za-z0-9+/=\s]+$/.test(cleaned)) {
      throw validationError(`Invalid file encoding in ${label}.`);
    }
    const name =
      typeof entry.name === 'string' && entry.name.trim()
        ? entry.name.trim().slice(0, 120)
        : 'upload';
    result.push({ name, mimeType, base64Data: cleaned.replace(/\s+/g, '') });
  }
  return result;
}

function sanitizeString(value: unknown, maxLen = 400): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function buildInputBlockForFile(file: SanitizedUploadFile) {
  if (ALLOWED_DOC_MIME.has(file.mimeType)) {
    return {
      type: 'document' as const,
      mime_type: file.mimeType,
      data: file.base64Data,
    };
  }
  return {
    type: 'image' as const,
    mime_type: file.mimeType,
    data: file.base64Data,
  };
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const errorObj = err as {
    status?: number;
    statusCode?: number;
    message?: string;
    code?: string;
  };
  const msg = typeof errorObj?.message === 'string' ? errorObj.message : 'Unexpected server error.';
  const status = errorObj?.status || errorObj?.statusCode || 500;

  if (
    status === 400 &&
    (msg.includes('API_KEY_INVALID') || msg.toLowerCase().includes('api key'))
  ) {
    return {
      status: 400,
      message:
        'Your Gemini API key appears invalid. Please check Settings > Secrets and try again.',
    };
  }
  if (status === 403 || msg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message:
        'Access to the Gemini API was denied. Please verify your API key in Settings > Secrets.',
    };
  }
  if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Rate limit or quota reached for the Gemini API. Please wait a moment or check your billing key in Settings > Secrets.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: msg,
  };
}

async function callGeminiWithRetry(
  ai: GoogleGenAI,
  payload: Parameters<GoogleGenAI['interactions']['create']>[0],
  maxAttempts = 2
) {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.interactions.create(payload);
    } catch (err) {
      lastError = err;
      const info = extractGeminiError(err);
      const retryable = info.status === 429 || info.status === 503 || info.status === 500;
      if (!retryable || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 900 * attempt));
    }
  }
  throw lastError;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets to enable AI transcription.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '40mb' }));

  app.post('/api/extract-paper', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const questionFiles = sanitizeFiles(body.questionFiles, 'question papers');
      const templateFiles = sanitizeFiles(body.templateFiles, 'format template');
      const questionText = sanitizeString(body.questionText, MAX_TEXT_LENGTH);
      const templateText = sanitizeString(body.templateText, MAX_TEXT_LENGTH);
      const templateMode = body.templateMode === 'custom' ? 'custom' : 'preset';
      const rawPresetId = typeof body.presetId === 'string' ? body.presetId : 'school-term';
      const presetId = ALLOWED_PRESETS.has(rawPresetId) ? rawPresetId : 'school-term';
      const preserveDevanagari = Boolean(body.preserveDevanagari);
      const flagUnclear = body.flagUnclear === true;

      if (questionFiles.length === 0 && !questionText) {
        res.status(400).json({
          error:
            'Please upload at least one question paper image/PDF or paste raw question text first.',
        });
        return;
      }

      const rawHeader =
        body.headerOverride && typeof body.headerOverride === 'object'
          ? (body.headerOverride as Record<string, unknown>)
          : {};

      const headerOverride = {
        schoolName: sanitizeString(rawHeader.schoolName, 200),
        address: sanitizeString(rawHeader.address, 240),
        examName: sanitizeString(rawHeader.examName, 200),
        subject: sanitizeString(rawHeader.subject, 160),
        classGrade: sanitizeString(rawHeader.classGrade, 100),
        timeAllowed: sanitizeString(rawHeader.timeAllowed, 80),
        fullMarks: sanitizeString(rawHeader.fullMarks, 40),
        passMarks: sanitizeString(rawHeader.passMarks, 40),
      };

      const systemInstruction = [
        'You are ExamPaper AI, an expert academic typesetter, educator, and OCR transcription specialist.',
        'Your job is to transcribe handwritten or printed exam question papers with extreme accuracy and structure them into a clean, print-ready exam paper JSON format.',
        'Core rules:',
        '1. Transcribe EVERY question, sub-question (a, b, i, ii), option, table, matching column, mathematical symbol (×, ÷, ±, √, ≤, ≥, ≠, π, θ, °, fractions, superscripts/subscripts like x², H₂O), and mark allocation accurately. Never skip or summarize questions.',
        '2. Keep original numbering and logical grouping intact, while adapting section headers and formatting to match the requested template or preset.',
        preserveDevanagari
          ? '3. CRITICAL: Preserve all Unicode Devanagari (Nepali/Hindi) text accurately—keep exact matras, conjuncts, halants, and Devanagari numerals (१, २, ३...) where written. Do NOT transliterate or translate Devanagari text into English.'
          : '3. Preserve the original language and script used in the uploaded question paper without translating.',
        flagUnclear
          ? '4. Carefully infer the most likely intended spelling from context, grammar, and subject terminology. When a word or symbol is still genuinely unreadable, wrap your best suggested correction in [Check: suggested_word] so the teacher can review it.'
          : '4. CRITICAL AUTO-CORRECTION: If any handwritten word, spelling, matra, letter, or phrase is unclear, messy, incomplete, or misspelled, think carefully using the surrounding sentence, grammar, grade level, and academic subject (Science, Math, English, Social Studies, Nepali, etc.) to determine the intended correct word and write the properly spelled word directly. Fix obvious handwriting slips and spelling mistakes cleanly without adding any [Check: ...] tags or brackets.',
        '5. If the user provides manual header overrides, those non-empty override values take highest priority over any header detected in the image.',
        '6. Use clean mark notation like [2], [1×5=5], or [4+4=8] on items and [5 × 1 = 5] on section marksLabel when appropriate.',
        '7. Format "Match the Following" and structured data grids using the item "table" object with clean headers and rows arrays.',
        '8. For Multiple Choice Questions, put the stem in "text" and each choice in "options" as "(a) ...", "(b) ...", "(c) ...", "(d) ...".',
        '9. Keep "OR" alternatives clearly marked using isNote: true with text: "OR" (or inside the same section right between the two alternative questions).',
      ].join('\n');

      const inputBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'document'; mime_type: string; data: string }
      > = [];

      inputBlocks.push({
        type: 'text',
        text: 'SOURCE QUESTION PAPER TO TRANSCRIBE:',
      });

      for (const file of questionFiles) {
        inputBlocks.push({
          type: 'text',
          text: `Source file: ${file.name}`,
        });
        inputBlocks.push(buildInputBlockForFile(file));
      }

      if (questionText) {
        inputBlocks.push({
          type: 'text',
          text: `Raw pasted question paper text:\n"""\n${questionText}\n"""`,
        });
      }

      if (templateMode === 'custom' && (templateFiles.length > 0 || templateText)) {
        inputBlocks.push({
          type: 'text',
          text: 'DESIRED FORMAT / LAYOUT TEMPLATE (mirror this exact structure, section naming, instruction style, and header order — do NOT copy its unrelated questions, only its layout):',
        });
        for (const tFile of templateFiles) {
          inputBlocks.push({
            type: 'text',
            text: `Template file: ${tFile.name}`,
          });
          inputBlocks.push(buildInputBlockForFile(tFile));
        }
        if (templateText) {
          inputBlocks.push({
            type: 'text',
            text: `Template text sample:\n"""\n${templateText}\n"""`,
          });
        }
      } else {
        inputBlocks.push({
          type: 'text',
          text: `SELECTED LAYOUT PRESET:\n${PRESET_INSTRUCTIONS[presetId]}`,
        });
      }

      const providedOverrides = Object.entries(headerOverride).filter(
        ([, v]) => v.length > 0
      );
      if (providedOverrides.length > 0) {
        inputBlocks.push({
          type: 'text',
          text:
            'MANUAL HEADER OVERRIDES (use these exact values for the corresponding header fields):\n' +
            JSON.stringify(Object.fromEntries(providedOverrides), null, 2),
        });
      } else {
        inputBlocks.push({
          type: 'text',
          text: 'Extract header details (school name, address, exam name, subject, class, time, full marks, pass marks) strictly from the source paper if visible. Leave any missing field as an empty string "" — do NOT invent or guess values.',
        });
      }

      inputBlocks.push({
        type: 'text',
        text: 'Return the complete, cleanly structured exam paper matching the JSON schema.',
      });

      const ai = getAiClient();
      const startedAt = Date.now();
      const interaction = await callGeminiWithRetry(ai, {
        model: 'gemini-3.5-flash-lite',
        system_instruction: systemInstruction,
        input: inputBlocks,
        generation_config: { thinking_level: 'minimal' },
        store: false,
        stream: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: EXAM_PAPER_SCHEMA,
        },
      });
      console.log(`extract-paper completed in ${Date.now() - startedAt}ms`);

      const rawJson =
        'output_text' in interaction && typeof interaction.output_text === 'string'
          ? interaction.output_text.trim()
          : '';
      if (!rawJson) {
        res.status(502).json({
          error: 'Gemini returned an empty response. Please try again with clearer images.',
        });
        return;
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        const cleaned = rawJson.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
        parsed = JSON.parse(cleaned);
      }

      // Enforce manual header overrides deterministically server-side
      const parsedHeader =
        parsed.header && typeof parsed.header === 'object'
          ? (parsed.header as Record<string, string>)
          : {};
      parsed.header = {
        schoolName: headerOverride.schoolName || parsedHeader.schoolName || '',
        address: headerOverride.address || parsedHeader.address || '',
        examName: headerOverride.examName || parsedHeader.examName || '',
        subject: headerOverride.subject || parsedHeader.subject || '',
        classGrade: headerOverride.classGrade || parsedHeader.classGrade || '',
        timeAllowed: headerOverride.timeAllowed || parsedHeader.timeAllowed || '',
        fullMarks: headerOverride.fullMarks || parsedHeader.fullMarks || '',
        passMarks: headerOverride.passMarks || parsedHeader.passMarks || '',
      };

      res.json({ paper: parsed });
    } catch (err) {
      const info = extractGeminiError(err);
      console.error('Extract paper error:', info.message);
      res.status(info.status).json({ error: info.message });
    }
  });

  const ANSWER_KEY_SCHEMA = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      subject: { type: 'string' },
      classGrade: { type: 'string' },
      fullMarks: { type: 'string' },
      notes: {
        type: 'array',
        items: { type: 'string' },
      },
      sections: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            totalMarks: { type: 'string' },
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  number: { type: 'string' },
                  answer: { type: 'string' },
                  markingSteps: {
                    type: 'array',
                    items: { type: 'string' },
                  },
                  marks: { type: 'string' },
                },
                required: ['number', 'answer'],
              },
            },
          },
          required: ['title', 'items'],
        },
      },
    },
    required: ['title', 'subject', 'classGrade', 'fullMarks', 'sections'],
  };

  app.post('/api/generate-answer-key', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const paperText = sanitizeString(body.paperText, MAX_TEXT_LENGTH);
      const subject = sanitizeString(body.subject, 160);
      const classGrade = sanitizeString(body.classGrade, 100);
      const fullMarks = sanitizeString(body.fullMarks, 40);
      const examName = sanitizeString(body.examName, 200);

      if (!paperText) {
        res.status(400).json({
          error: 'Your exam paper is empty. Add or convert questions before generating an answer key.',
        });
        return;
      }

      const systemInstruction = [
        'You are ExamPaper AI, an experienced teacher and academic examiner.',
        'Generate a concise, accurate, ready-to-use Answer Key & Marking Scheme strictly matching the finalized exam paper provided.',
        'Rules:',
        '1. Follow the exact section headings and question numbers from the exam paper.',
        '2. For MCQs, True/False, Fill in the Blanks, and Matching questions: give the exact correct option/word/pair concisely.',
        '3. For Short Answer, Numerical, and Long Answer questions: give a crisp model answer and include step-by-step "markingSteps" showing how marks are awarded (e.g., "Formula: 1 mark", "Substitution & calculation: 2 marks", "Final answer with SI unit: 1 mark").',
        '4. For OR alternative questions, provide marking guidance for both alternatives clearly labeled.',
        '5. If any question is in Unicode Devanagari / Nepali, write its answer and marking scheme in accurate Unicode Devanagari / Nepali as well.',
        '6. Keep math symbols and formulas cleanly formatted (×, ÷, √, ², H₂O, →).',
      ].join('\n');

      const ai = getAiClient();
      const startedAt = Date.now();
      const interaction = await callGeminiWithRetry(ai, {
        model: 'gemini-3.5-flash-lite',
        system_instruction: systemInstruction,
        input: [
          {
            type: 'text',
            text: `EXAM METADATA:\nExam: ${examName || 'Exam'}\nSubject: ${subject || 'General'}\nClass/Grade: ${classGrade || ''}\nFull Marks: ${fullMarks || ''}\n\nFINALIZED QUESTION PAPER:\n"""\n${paperText}\n"""\n\nGenerate the complete Answer Key & Marking Scheme JSON matching the schema.`,
          },
        ],
        generation_config: { thinking_level: 'minimal' },
        store: false,
        stream: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ANSWER_KEY_SCHEMA,
        },
      });
      console.log(`generate-answer-key completed in ${Date.now() - startedAt}ms`);

      const rawJson =
        'output_text' in interaction && typeof interaction.output_text === 'string'
          ? interaction.output_text.trim()
          : '';
      if (!rawJson) {
        res.status(502).json({
          error: 'Gemini returned an empty answer key. Please try again.',
        });
        return;
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        const cleaned = rawJson.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
        parsed = JSON.parse(cleaned);
      }

      res.json({ answerKey: parsed });
    } catch (err) {
      const info = extractGeminiError(err);
      console.error('Answer key generation error:', info.message);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ExamPaper AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
