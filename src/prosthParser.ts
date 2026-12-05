// Offline, rule-based parser for one spoken Arabic sentence about a prosthetics case.
// No network, no AI key. Written for Egyptian colloquial speech-to-text output.
// Works on tokens so the name and lab keep their original spelling.

export interface ProsthParseResult {
  name: string;
  phone: string;
  workType: string;
  lab: string;
  heard: string;
  missing: string[];
}

export const WORK_TYPES = [
  'تاج',
  'كوبري',
  'بورسلين',
  'زيركونيا',
  'وحدات',
  'طقم جزئي',
  'طقم كامل',
  'طقم',
  'عدسات',
  'زرعة',
];

export function normalizeArabic(input: string): string {
  return (input || '')
    .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}+\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Number words as spoken in Egypt. Keys are already normalised.
const NUM_WORDS: Record<string, string> = {
  'صفر': '0',
  'واحد': '1', 'واحده': '1',
  'اتنين': '2', 'اثنين': '2', 'تنين': '2', 'اتنتين': '2', 'اثنتين': '2',
  'تلاته': '3', 'ثلاثه': '3', 'تلات': '3', 'ثلاث': '3',
  'اربعه': '4', 'اربع': '4',
  'خمسه': '5', 'خمس': '5',
  'سته': '6', 'ست': '6',
  'سبعه': '7', 'سبع': '7',
  'تمانيه': '8', 'ثمانيه': '8', 'تمان': '8',
  'تسعه': '9', 'تسع': '9',
  'عشره': '10', 'عشر': '10',
  'حداشر': '11', 'احداشر': '11', 'حدعشر': '11',
  'اتناشر': '12', 'اثناشر': '12', 'اتناعشر': '12', 'اثناعشر': '12',
  'عشرين': '20', 'تلاتين': '30', 'ثلاثين': '30', 'اربعين': '40',
  'خمسين': '50', 'ستين': '60', 'سبعين': '70', 'تمانين': '80', 'ثمانين': '80',
  'تسعين': '90', 'ميه': '100', 'ميتين': '200',
};

// Patterns are written against the normalised text (ة→ه, ئ→ي, أ→ا).
const WORK_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /طقم\s+جزيي/, label: 'طقم جزئي' },
  { re: /طقم\s+كامل/, label: 'طقم كامل' },
  { re: /طقم/, label: 'طقم' },
  { re: /كوبري|كبري|جسر/, label: 'كوبري' },
  { re: /زيركونيا|زركونيا|زيركون|زركون/, label: 'زيركونيا' },
  { re: /بورسلين|بورسلان/, label: 'بورسلين' },
  { re: /عدسات|فينير|فينيرز|لومينير/, label: 'عدسات' },
  { re: /زرعه|امبلانت|implant/, label: 'زرعة' },
  { re: /وحدات|وحده/, label: 'وحدات' },
  { re: /تاج|تيجان|طربوش/, label: 'تاج' },
];

const LAB_WORDS = ['معمل', 'المعمل', 'لاب', 'مختبر'];
const PHONE_WORDS = ['رقم', 'تليفون', 'تلفون', 'موبايل', 'موبيل', 'واتس', 'واتساب', 'فون', 'نمره'];
const CUT_WORDS = [...PHONE_WORDS, ...LAB_WORDS];

const NAME_FILLERS = [
  'اعمل', 'اضيف', 'ضيف', 'اضف', 'سجل', 'كارت', 'كرت', 'حاله', 'مريض', 'مريضه',
  'اسمه', 'اسم', 'بتاع', 'تركيب', 'جديد', 'جديده', 'عايز', 'عاوز', 'عندي', 'مع',
  'حضرتك', 'لو', 'سمحت', 'من', 'فضلك', 'ده', 'دي', 'اللي', 'اضافه', 'عمل',
];

// Names that legitimately start with "ل" - never strip that letter from them.
const L_NAMES = ['لطفي', 'لطيفه', 'ليلي', 'لبني', 'لؤي', 'لمياء', 'لينا', 'لوجي', 'لما'];

interface Tok {
  orig: string;
  norm: string;
  digits: string; // number words and digit runs as digits, else ''
}

function tokenize(input: string): Tok[] {
  return (input || '')
    .split(/\s+/)
    .filter(Boolean)
    .map(orig => {
      const norm = normalizeArabic(orig);
      const wordNum = NUM_WORDS[norm];
      const plain = orig.replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660)).replace(/[^\d]/g, '');
      let digits = '';
      if (wordNum !== undefined) digits = wordNum;
      else if (plain) digits = plain;
      return { orig, norm, digits };
    });
}

export function cleanPhone(raw: string): string {
  let digits = (raw || '').replace(/[^\d]/g, '');
  if (digits.startsWith('0020')) digits = digits.slice(2);
  if (digits.startsWith('20') && digits.length === 12) digits = '0' + digits.slice(2);
  return digits;
}

export function phoneLooksValid(phone: string): boolean {
  return /^01\d{9}$/.test(cleanPhone(phone));
}

function findWorkHits(text: string): { label: string; index: number; length: number }[] {
  const hits: { label: string; index: number; length: number }[] = [];
  for (const p of WORK_PATTERNS) {
    const re = new RegExp(p.re.source, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      hits.push({ label: p.label, index: m.index, length: m[0].length });
      if (m.index === re.lastIndex) re.lastIndex++;
    }
  }
  hits.sort((a, b) => a.index - b.index || b.length - a.length);
  const kept: typeof hits = [];
  for (const h of hits) {
    const inside = kept.some(k => h.index >= k.index && h.index + h.length <= k.index + k.length);
    if (!inside) kept.push(h);
  }
  return kept;
}

export function parseProsthVoice(input: string): ProsthParseResult {
  const heard = (input || '').trim();
  const toks = tokenize(heard);
  const used = new Array(toks.length).fill(false);

  // Character span of each token in the joined normalised string, so work-type
  // patterns (which may cover two words) can be mapped back to tokens.
  const spans: { start: number; end: number }[] = [];
  let joined = '';
  toks.forEach((t, i) => {
    if (i) joined += ' ';
    const start = joined.length;
    joined += t.norm;
    spans.push({ start, end: joined.length });
  });

  const tokenIndexAt = (charIndex: number) => {
    for (let i = 0; i < spans.length; i++) {
      if (charIndex >= spans[i].start && charIndex < spans[i].end) return i;
    }
    return -1;
  };

  // 1. Work type: the first one spoken wins (تاج زيركونيا -> تاج); all are removed.
  let workType = '';
  const hits = findWorkHits(joined);
  if (hits.length) {
    workType = hits[0].label;
    for (const h of hits) {
      const from = tokenIndexAt(h.index);
      const to = tokenIndexAt(h.index + h.length - 1);
      for (let i = from; i >= 0 && i <= to; i++) used[i] = true;
    }
  }

  // 2. Phone: after a marker word, else any run of digits long enough.
  let phone = '';
  const markerIdx = toks.findIndex((t, i) => !used[i] && PHONE_WORDS.includes(t.norm));
  if (markerIdx >= 0) {
    used[markerIdx] = true;
    let acc = '';
    for (let i = markerIdx + 1; i < toks.length; i++) {
      if (used[i]) continue;
      if (!toks[i].digits) break;
      acc += toks[i].digits;
      used[i] = true;
    }
    phone = cleanPhone(acc);
  }
  if (!phone) {
    let best = '';
    let run = '';
    const runIdx: number[] = [];
    let bestIdx: number[] = [];
    for (let i = 0; i < toks.length; i++) {
      if (!used[i] && toks[i].digits) {
        run += toks[i].digits;
        runIdx.push(i);
      } else {
        if (run.length > best.length) { best = run; bestIdx = [...runIdx]; }
        run = '';
        runIdx.length = 0;
      }
    }
    if (run.length > best.length) { best = run; bestIdx = [...runIdx]; }
    if (best.length >= 8) {
      phone = cleanPhone(best);
      bestIdx.forEach(i => { used[i] = true; });
    }
  }

  // 3. Lab: everything after the lab marker, up to a cut word.
  let lab = '';
  const labIdx = toks.findIndex((t, i) => !used[i] && LAB_WORDS.includes(t.norm));
  if (labIdx >= 0) {
    used[labIdx] = true;
    const words: string[] = [];
    for (let i = labIdx + 1; i < toks.length; i++) {
      if (used[i]) continue;
      if (CUT_WORDS.includes(toks[i].norm)) break;
      words.push(toks[i].orig);
      used[i] = true;
    }
    lab = words.join(' ').trim();
  }

  // 4. Whatever is left is the name.
  let nameTokens = toks.filter((_, i) => !used[i]).map(t => t.orig);
  // Drop filler words.
  nameTokens = nameTokens.filter(w => !NAME_FILLERS.includes(normalizeArabic(w)));
  // "كارت لـمحمد" -> "محمد"
  if (nameTokens.length) {
    const first = normalizeArabic(nameTokens[0]);
    if (first.startsWith('ل') && first.length >= 4 && !L_NAMES.includes(first)) {
      nameTokens[0] = nameTokens[0].replace(/^ل/, '');
    }
  }
  const name = nameTokens.join(' ').trim();

  const missing: string[] = [];
  if (!name) missing.push('الاسم');
  if (!phoneLooksValid(phone)) missing.push('رقم صحيح');
  if (!workType) missing.push('نوع التركيبة');
  if (!lab) missing.push('المعمل');

  return { name, phone, workType, lab, heard, missing };
}
