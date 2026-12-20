# ExamPaper AI

Convert handwritten or printed question papers into clean, print-ready, editable **MS Word (`.docx`)** exam papers using the Gemini API.

Built for teachers, schools, and colleges—with automatic spelling correction, **English & Nepali (Unicode Devanagari + legacy Preeti)** support, a live A4 Word-style editor, marks validation, multi-layout printing, and one-click Answer Key generation.

---

## Features

- **Dual Upload & Mobile Camera Support**
  - Upload multiple question paper photos (`JPG`, `PNG`, `WEBP`), `PDF` files, or raw pasted text.
  - Snap photos directly from a mobile phone camera.
  - Large photos are automatically resized and compressed client-side (up to `1600px` wide) for faster uploads and crisp OCR.
  - Choose a built-in format preset (*School Term Exam*, *Multiple Choice / Objective Test*, *College Mid-Term / Final*) or upload a custom sample layout.
  - Optional header override form for School/College Name, Address, Exam Name, Subject, Class/Grade, Time Allowed, Full Marks, and Pass Marks.

- **Fast AI Transcription & Auto-Correction**
  - Uses the Gemini API (`@google/genai` Interactions API) server-side to transcribe questions, sub-questions, MCQs, tables, math symbols, and marks accurately.
  - Automatically infers unclear handwriting and fixes spelling mistakes from context by default (with an optional toggle to mark uncertain guesses with `[Check: word]` for manual review).
  - Preserves **Unicode Devanagari / Nepali** text accurately without transliterating.

- **Live Editable A4 Paper Preview**
  - Realistic A4 sheet with centered header, metadata row, bold section headings, bordered tables, and right-aligned marks.
  - Rich-text toolbar with **Undo / Redo** (`Ctrl+Z` / `Ctrl+Y`), Bold, Italic, Underline, Font Size, Alignment, Bullet/Numbered Lists, and Insert/Add/Remove Table Rows.
  - Font selector supporting *Times New Roman*, *Arial*, *Calibri*, and *Noto Sans Devanagari*.
  - **Spacing Slider** (*Compact* / *Normal* / *Spacious*) reflected in both the live sheet and `.docx` export.
  - **Auto-Sum Marks Checker** that parses marks (`[2]`, `(5)`, `4x1=4`, `5×2=10`, and Devanagari digits, skipping duplicate `OR` alternatives) and compares the total against **Full Marks**.
  - Automatic `localStorage` draft saving and a **Load Sample** button for instant testing.

- **Native MS Word (`.docx`) & Print Layouts**
  - Export directly to `.docx` using the [`docx`](https://docx.js.org/) library with intact margins, borders, tables, bolding, and right-aligned marks.
  - Three layout modes for both printing (`@media print` / PDF) and `.docx` export:
    - **Standard A4** (Portrait full page)
    - **2-Up Half-Page** (Landscape A4 with two identical copies side-by-side and a dashed cut line)
    - **2-Column Exam Paper** (Single A4 split into two compact columns)
  - **Nepali `.docx` Export:** Defaults to **Preeti Font (Legacy MS Word)** with a built-in **Download `Preeti.ttf`** button, while keeping English text, numbers, and symbols in your chosen Latin font. Switch back to **Unicode (Noto Sans Devanagari)** anytime.

- **One-Click Answer Key & Marking Scheme**
  - Generates a separate structured Answer Key & Marking Scheme from your finalized edited exam paper.
  - Includes MCQ keys, concise answers, step-by-step mark allocations, Nepali support, **Copy Text**, and **Download Answer Key (`.docx`)**.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, `lucide-react`
- **Backend:** Express (`server.ts`), `@google/genai` (server-side API routes only)
- **Document & Security Utilities:** `docx`, `dompurify`
- **Fonts:** Plus Jakarta Sans, Tinos, IBM Plex Mono, Noto Sans Devanagari, bundled `public/fonts/Preeti.ttf`

---

## Project Structure

```text
├── public/
│   ├── favicon.ico
│   └── fonts/
│       └── Preeti.ttf              # Bundled legacy Nepali font for direct download
├── src/
│   ├── components/
│   │   ├── AnswerKeyModal.tsx      # Answer Key preview, copy & .docx export modal
│   │   ├── FileDropBox.tsx         # Drag-and-drop, camera snap & client-side image compression
│   │   ├── PaperEditor.tsx         # Live A4 contentEditable editor, toolbar & marks badge
│   │   └── UploadPanel.tsx         # Question/template uploads, presets & header overrides
│   ├── data/
│   │   └── presets.ts              # Built-in exam format presets & sample paper data
│   ├── types/
│   │   └── exam.ts                 # Shared TypeScript interfaces
│   ├── utils/
│   │   ├── docxExport.ts           # Native .docx generator (Standard / 2-Up / 2-Col / Preeti)
│   │   ├── marksChecker.ts         # Auto-Sum marks parser & Full Marks validator
│   │   ├── paperHtml.ts            # Structured paper JSON <-> sanitized A4 HTML converter
│   │   └── unicodeToPreeti.ts      # Unicode Devanagari -> legacy Preeti encoding mapper
│   ├── App.tsx                     # Main split-screen workspace & draft persistence
│   ├── index.css                   # Tailwind theme, A4 sheet & print media rules
│   └── main.tsx                    # React entry point
├── server.ts                       # Express server + Gemini API endpoints
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Getting Started

### Prerequisites

- **Node.js 22+** (required for running `node server.ts` in production)
- A **Gemini API key**

### Local Development

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and add your Gemini API key:
   ```bash
   cp .env.example .env
   ```
   ```env
   GEMINI_API_KEY="your_gemini_api_key_here"
   ```

3. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Runs Express + Vite middleware in development mode on port `3000` |
| `npm run build` | Builds the production frontend bundle into `dist/` |
| `NODE_ENV=production npm start` | Starts the production Express server (`node server.ts`) serving `dist/` and `/api/*` |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |

---

## API Endpoints

- **`POST /api/extract-paper`** — Accepts uploaded base64 images/PDFs or raw text, template preset/sample, optional header overrides, and Devanagari/flagging options. Returns structured `ExamPaperData` JSON.
- **`POST /api/generate-answer-key`** — Accepts finalized exam paper text and metadata. Returns structured `AnswerKeyData` JSON with answers and step-by-step marking schemes.
- **`GET /api/health`** — Basic server health check returning `{ "status": "ok" }`.

> All Gemini API calls run exclusively on the server; `GEMINI_API_KEY` is never exposed to the browser.

---

## Installing `Preeti.ttf` (Optional, for Legacy MS Word Export)

When exporting Nepali text in **Preeti Font** mode:
1. Click **Download Preeti.ttf** in the app's toolbar notice bar (or inside the Answer Key modal).
2. **Windows:** Right-click `Preeti.ttf` → **Install** (or *Install for all users*).
3. **macOS:** Double-click `Preeti.ttf` → **Install Font**.
4. Open the downloaded `.docx` file in Microsoft Word.

If you prefer Nepali text to render automatically everywhere without installing fonts, switch **Nepali .docx** to **Unicode (Noto Sans Devanagari)**.

---

## Deployment

Because ExamPaper AI uses Express API routes alongside the React frontend, deploy it to a **Node.js 22+ host** (such as Google Cloud Run, Render, Railway, or Fly.io):

- **Build command:** `npm install && npm run build`
- **Start command:** `NODE_ENV=production npm start`
- **Environment variable:** `GEMINI_API_KEY` (`PORT` defaults to `3000`)

If deploying behind a reverse proxy (Nginx, Caddy, etc.), allow request bodies up to `40MB` to support multi-page photo/PDF uploads.

---

## Security Notes

- Keep `GEMINI_API_KEY` in server environment variables or your host's secrets manager—never commit `.env` to Git.
- Uploaded files are validated on both client and server for allowed MIME types (`JPG`, `PNG`, `WEBP`, `PDF`), file count, and size limits.
- Editable HTML content is sanitized with `DOMPurify` before rendering or saving to `localStorage`.
