/**
 * Unicode Devanagari -> Legacy Preeti font converter (for MS Word .docx export).
 * Leaves ASCII English text, math symbols, and punctuation untouched when called via splitByScript().
 */

const HALANT = '\u094d';
const I_MATRA = '\u093f'; // ि (choto ikar — placed before consonant cluster in Preeti)
const RA = '\u0930'; // र

const DIRECT_CONJUNCTS: Array<[string, string]> = [
  ['क्ष', 'If'],
  ['त्र', 'q'],
  ['ज्ञ', '1'],
  ['श्र', '>'],
  ['द्ध', '4'],
  ['द्व', 'å'],
  ['त्त', 'Q'],
  ['ट्ट', '§'],
  ['ठ्ठ', '¶'],
  ['ड्ढ', '9'],
  ['क्र', 'qm'],
  ['प्र', 'k|'],
  ['भ्र', 'e|'],
  ['ग्र', 'u|'],
  ['द्र', 'b|'],
  ['व्र', 'j|'],
  ['स्र', ';|'],
  ['ह्र', 'x|'],
  ['म्र', 'd|'],
  ['ध्र', 'w|'],
  ['घ्र', '3|'],
  ['छ्र', '5|'],
  ['झ्र', 'em|'],
  ['रु', '?'],
  ['रू', '¿'],
  ['हृ', 'X'],
  ['ह्य', 'X'],
  ['द्य', 'B'],
  ['क्त', 'Qm'],
  ['न्न', 'Gg'],
  ['ट्ट', '§'],
  ['ञ्च', 'Â'],
  ['ङ्क', 'Í'],
  ['ङ्ग', 'Ë'],
  ['ङ्घ', 'Ì'],
  ['ण्ड', '08'],
  ['न्त', 'Gt'],
];

const HALF_CONSONANTS: Record<string, string> = {
  क: 'S',
  ख: 'v',
  ग: 'u',
  घ: '3',
  ङ: 'ª\\',
  च: 'r',
  छ: '5\\',
  ज: 'h',
  झ: 'em',
  ञ: '`',
  ट: '6\\',
  ठ: '7\\',
  ड: '8\\',
  ढ: '9\\',
  ण: '0',
  त: 't',
  थ: 'y',
  द: 'b\\',
  ध: 'w',
  न: 'g',
  प: 'k',
  फ: 'km',
  ब: 'a',
  भ: 'e',
  म: 'd',
  य: 'o',
  र: '{',
  ल: 'n',
  व: 'j',
  श: 'z',
  ष: 'i',
  स: ';',
  ह: 'x\\',
};

const FULL_CONSONANTS: Record<string, string> = {
  क: 's',
  ख: 'v',
  ग: 'u',
  घ: '3',
  ङ: 'ª',
  च: 'r',
  छ: '5',
  ज: 'h',
  झ: 'em',
  ञ: '`',
  ट: '6',
  ठ: '7',
  ड: '8',
  ढ: '9',
  ण: '0f',
  त: 't',
  थ: 'y',
  द: 'b',
  ध: 'w',
  न: 'g',
  प: 'k',
  फ: 'km',
  ब: 'a',
  भ: 'e',
  म: 'd',
  य: 'o',
  र: '/',
  ल: 'n',
  व: 'j',
  श: 'z',
  ष: 'i',
  स: ';',
  ह: 'x',
  क्ष: 'If',
  त्र: 'q',
  ज्ञ: '1',
};

// In Preeti, most half-consonants reuse the base key or add a vertical-bar-drop ('f' is added for full form!)
const HALF_FORM_WITH_KANA: Record<string, string> = {
  ख: 'V',
  ग: 'U',
  घ: '£',
  ण: '0',
  त: 'T',
  थ: 'Y',
  ध: 'W',
  न: 'G',
  प: 'K',
  ब: 'A',
  भ: 'E',
  म: 'D',
  ल: 'N',
  व: 'J',
  श: 'Z',
  ष: 'I',
  स: ':',
  च: 'R',
  ज: 'H',
  क: 'S',
};

const INDEPENDENT_VOWELS: Record<string, string> = {
  अ: 'c',
  आ: 'cf',
  इ: 'O',
  ई: 'O{',
  उ: 'p',
  ऊ: 'pm',
  ऋ: 'C',
  ए: 'P',
  ऐ: 'P]',
  ओ: 'cf]',
  औ: 'cf}',
  अं: 'c+',
  अः: 'cM',
};

const MATRAS: Record<string, string> = {
  '\u093e': 'f', // ा
  '\u093f': 'l', // ि (handled with reordering)
  '\u0940': 'L', // ी
  '\u0941': "'", // ु
  '\u0942': '"', // ू
  '\u0943': '[', // ृ
  '\u0947': ']', // े
  '\u0948': '}', // ै
  '\u094b': 'f]', // ो
  '\u094c': 'f}', // ौ
  '\u0902': '+', // ं (anusvara)
  '\u0901': 'F', // ँ (chandrabindu)
  '\u0903': 'M', // ः (visarga)
  '\u094d': '\\', // ् (explicit halant)
  '\u0964': '.', // । (danda)
  '\u0965': '..', // ॥ (double danda)
};

const DIGITS_TO_PREETI: Record<string, string> = {
  '०': ')',
  '१': '!',
  '२': '@',
  '३': '#',
  '४': '$',
  '५': '%',
  '६': '^',
  '७': '&',
  '८': '*',
  '९': '(',
};

function isConsonant(ch: string): boolean {
  return ch in FULL_CONSONANTS;
}

function isMatraOrModifier(ch: string): boolean {
  return ch in MATRAS;
}

/**
 * Reorder Devanagari syllable clusters for Preeti layout:
 * 1. Move short-i matra (ि) before its owning consonant/conjunct cluster.
 * 2. Move reph (र् before consonant) after the consonant/matra cluster using a marker '\uE000'.
 */
const REPH_MARKER = '\uE000';

function reorderForPreeti(input: string): string {
  const chars = Array.from(input);
  const out: string[] = [];
  let i = 0;

  while (i < chars.length) {
    // Handle reph: र + ् + consonant... (except र + ् + र or end)
    if (
      chars[i] === RA &&
      chars[i + 1] === HALANT &&
      chars[i + 2] &&
      isConsonant(chars[i + 2]) &&
      chars[i + 2] !== '\u200d'
    ) {
      i += 2; // consume र ्
      // Read the target consonant cluster (with any halant-linked consonants)
      const cluster: string[] = [];
      let hasShortI = false;
      while (i < chars.length && isConsonant(chars[i])) {
        cluster.push(chars[i]);
        i += 1;
        if (chars[i] === HALANT && chars[i + 1] && isConsonant(chars[i + 1])) {
          cluster.push(chars[i]);
          i += 1;
        } else {
          break;
        }
      }
      // Attach trailing vowel matras and anusvara/chandrabindu
      const trailing: string[] = [];
      while (i < chars.length && isMatraOrModifier(chars[i]) && chars[i] !== HALANT) {
        if (chars[i] === I_MATRA) {
          hasShortI = true;
        } else {
          trailing.push(chars[i]);
        }
        i += 1;
      }
      if (hasShortI) out.push(I_MATRA);
      out.push(...cluster, ...trailing, REPH_MARKER);
      continue;
    }

    // Handle regular consonant cluster + possible short-i matra
    if (isConsonant(chars[i])) {
      const cluster: string[] = [];
      while (i < chars.length && isConsonant(chars[i])) {
        cluster.push(chars[i]);
        i += 1;
        if (chars[i] === HALANT && chars[i + 1] && isConsonant(chars[i + 1])) {
          cluster.push(chars[i]);
          i += 1;
        } else {
          break;
        }
      }
      if (chars[i] === I_MATRA) {
        out.push(I_MATRA, ...cluster);
        i += 1;
      } else {
        out.push(...cluster);
      }
      continue;
    }

    out.push(chars[i]);
    i += 1;
  }

  return out.join('');
}

export function unicodeToPreeti(unicodeText: string): string {
  if (!/[\u0900-\u097F]/.test(unicodeText)) {
    return unicodeText;
  }

  let text = unicodeText.normalize('NFC');
  text = reorderForPreeti(text);

  // Convert common direct conjuncts/ligatures first
  // Note: avoid replacing trailing halant sequences prematurely
  for (const [src, target] of DIRECT_CONJUNCTS) {
    if (text.includes(src)) {
      text = text.split(src).join(target);
    }
  }

  let result = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1];

    if (ch === REPH_MARKER) {
      result += '{';
      i += 1;
      continue;
    }

    if (ch in DIGITS_TO_PREETI) {
      result += DIGITS_TO_PREETI[ch];
      i += 1;
      continue;
    }

    // Handle two-char independent vowels (अं, अः)
    const pair = ch + (next ?? '');
    if (pair in INDEPENDENT_VOWELS) {
      result += INDEPENDENT_VOWELS[pair];
      i += 2;
      continue;
    }

    if (ch in INDEPENDENT_VOWELS) {
      result += INDEPENDENT_VOWELS[ch];
      i += 1;
      continue;
    }

    // Half consonant followed by another consonant (e.g., क् + त, स् + थ, त् + र)
    if (ch in FULL_CONSONANTS && next === HALANT) {
      const afterHalant = text[i + 2];
      if (afterHalant && (afterHalant in FULL_CONSONANTS || /[A-Za-z0-9]/.test(afterHalant))) {
        if (ch in HALF_FORM_WITH_KANA) {
          result += HALF_FORM_WITH_KANA[ch];
        } else {
          result += HALF_CONSONANTS[ch] ?? FULL_CONSONANTS[ch] + '\\';
        }
        i += 2;
        continue;
      }
      // Standalone explicit halant at word end (e.g., छन् -> Qg\)
      result += FULL_CONSONANTS[ch] + '\\';
      i += 2;
      continue;
    }

    if (ch in FULL_CONSONANTS) {
      result += FULL_CONSONANTS[ch];
      i += 1;
      continue;
    }

    if (ch in MATRAS) {
      result += MATRAS[ch];
      i += 1;
      continue;
    }

    result += ch;
    i += 1;
  }

  return result;
}

export interface ScriptSegment {
  text: string;
  isDevanagari: boolean;
}

/**
 * Splits text into contiguous Devanagari vs non-Devanagari segments so English text,
 * numbers, and math symbols keep their Latin font while Devanagari uses Preeti.
 */
export function splitByScript(text: string): ScriptSegment[] {
  const regex = /([\u0900-\u097F]+(?:\s*[\u0900-\u097F]+)*)/g;
  const segments: ScriptSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        text: text.slice(lastIndex, match.index),
        isDevanagari: false,
      });
    }
    segments.push({
      text: match[0],
      isDevanagari: true,
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push({
      text: text.slice(lastIndex),
      isDevanagari: false,
    });
  }

  return segments;
}

export function containsDevanagari(text: string): boolean {
  return /[\u0900-\u097F]/.test(text);
}
