// Text normalisation shared by parser and query engine: digits, number words, punctuation, script quirks.
const DIGIT_MAP: Record<string, string> = {};
'०१२३४५६७८९'.split('').forEach((d, i) => (DIGIT_MAP[d] = String(i)));
'૦૧૨૩૪૫૬૭૮૯'.split('').forEach((d, i) => (DIGIT_MAP[d] = String(i)));

// Number words are stored in the same normalised form the input gets (nukta removed, ँ→ं).
const key = (w: string) => w.normalize('NFD').replace(/ँ/g, 'ं').replace(/\u093c/g, '');
const words = (list: string) => list.trim().split(/\s+/).map((w, i) => [key(w), i + 1] as const);

// 1–99 in order, so a word's position is its value.
export const HI_1_99 = `एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस
  इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस
  इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरेपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ
  इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी
  इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पंचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे`;
const GU_1_99 = `એક બે ત્રણ ચાર પાંચ છ સાત આઠ નવ દસ અગિયાર બાર તેર ચૌદ પંદર સોળ સત્તર અઢાર ઓગણીસ વીસ
  એકવીસ બાવીસ ત્રેવીસ ચોવીસ પચ્ચીસ છવ્વીસ સત્તાવીસ અઠ્ઠાવીસ ઓગણત્રીસ ત્રીસ એકત્રીસ બત્રીસ તેત્રીસ ચોત્રીસ પાંત્રીસ છત્રીસ સાડત્રીસ આડત્રીસ ઓગણચાલીસ ચાલીસ
  એકતાલીસ બેતાલીસ તેતાલીસ ચુંમાલીસ પિસ્તાલીસ છેતાલીસ સુડતાલીસ અડતાલીસ ઓગણપચાસ પચાસ એકાવન બાવન ત્રેપન ચોપન પંચાવન છપ્પન સત્તાવન અઠ્ઠાવન ઓગણસાઠ સાઠ
  એકસઠ બાસઠ ત્રેસઠ ચોસઠ પાંસઠ છાસઠ સડસઠ અડસઠ અગણોસિત્તેર સિત્તેર એકોતેર બોતેર તોતેર ચુમોતેર પંચોતેર છોતેર સિત્યોતેર ઇઠ્યોતેર ઓગણાએંસી એંસી
  એક્યાસી બ્યાસી ત્યાસી ચોર્યાસી પંચ્યાસી છ્યાસી સિત્યાસી અઠ્યાસી નેવ્યાસી નેવું એકાણું બાણું ત્રાણું ચોરાણું પંચાણું છન્નું સત્તાણું અઠ્ઠાણું નવ્વાણું`;

const UNITS: Record<string, number> = {
  ...Object.fromEntries(words(HI_1_99)),
  ...Object.fromEntries(words(GU_1_99)),
  // Common variant spellings (also as speech recognisers write them)
  पाच: 5, छः: 6, छे: 6, पन्द्रह: 15, પચીસ: 25, अट्ठारह: 18, अठ्ठारह: 18, अट्ठाराह: 18, नव: 9, उन्नीस: 19,
  // English + common romanised Hindi
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  ek: 1, teen: 3, char: 4, paanch: 5, panch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, terah: 13,
  chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18, bees: 20, pachaas: 50, pachas: 50,
};
const MULTIPLIERS: Record<string, number> = {
  सो: 100, सौ: 100, hundred: 100, સો: 100, sau: 100, हजार: 1000, thousand: 1000, હજાર: 1000, hazar: 1000, hazaar: 1000,
  लाख: 100000, lakh: 100000, લાખ: 100000,
};
const FRACTIONS: Record<string, number> = {
  आधा: 0.5, आधे: 0.5, आधी: 0.5, हाफ: 0.5, half: 0.5, અડધો: 0.5, અડધા: 0.5, અડધી: 0.5, હાફ: 0.5,
  डेढ: 1.5, ढाई: 2.5, દોઢ: 1.5, અઢી: 2.5,
};
// "साढ़े आठ सौ" = 850, "सवा सौ" = 125, "पौने दो सौ" = 175: the fraction applies before the multiplier.
const PREFIX: Record<string, number> = { साढे: 0.5, સાડા: 0.5, sadhe: 0.5, saade: 0.5, सवा: 0.25, સવા: 0.25, sawa: 0.25, पौने: -0.25, પોણા: -0.25, paune: -0.25 };

// "આઠસો", "आठसौ", "બારસો" → two tokens.
function splitFused(t: string): string[] {
  for (const m of ['सौ', 'સો', 'हजार', 'હજાર']) {
    const head = t.slice(0, -m.length);
    if (t.length > m.length && t.endsWith(m) && head in UNITS) return [head, m];
  }
  return [t];
}

export const isNum = (t: string) => /^\d+(\.\d+)?$/.test(t);

const isNumberWord = (t?: string) => !!t && (isNum(t) || t in UNITS || t in MULTIPLIERS || t in FRACTIONS || t in PREFIX);
const isMultiplier = (t?: string) => !!t && (t in MULTIPLIERS || t === 'sir' || t === 'सर');
// Words speech recognisers write for "रोज़" (daily) in this app's sentences.
const ROZ_HEARD = new Set(['रूस', 'russia', 'rows', 'roz', 'roj', 'रोस']);

/**
 * Repairs mishearings seen when Hindi speech recognisers transcribe wage sentences. Each rule only fires
 * where the result is unambiguous, so real words keep their meaning ("आज सौ रुपये मिले" stays "today ₹100"):
 *   "रोज के आज सौ" → "आठ सौ", "नौ सर" → "नौ सौ", "बारे और 13 तारीख" → "बारह …", "रूस के 800" → "रोज के 800".
 * Repairs that depend on what was just asked ("no sir" as an amount) live in the dialog.
 */
function fixMisheard(tokens: string[]): string[] {
  return tokens.map((t, i) => {
    const next = tokens[i + 1];
    const prev = tokens[i - 1];
    if (t === 'आज' && isMultiplier(next) && (prev === 'के' || prev === 'का')) return 'आठ';
    if ((t === 'sir' || t === 'सर') && isNumberWord(prev) && !isNum(prev ?? '')) return 'सौ';
    if (t === 'बारे' && (next === 'तारीख' || ((next === 'और' || next === 'से') && isNumberWord(tokens[i + 2])))) return 'बारह';
    if (ROZ_HEARD.has(t) && (next === 'के' || next === 'का' || isNumberWord(next))) return 'रोज';
    return t;
  });
}

function wordsToNumbers(input: string[]): string[] {
  const tokens = input.flatMap(splitFused);
  const out: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    const startsNumber = isNum(t) || t in UNITS || t in MULTIPLIERS || t in FRACTIONS || t in PREFIX;
    if (!startsNumber) {
      out.push(t);
      i++;
      continue;
    }
    let total = 0;
    let current = 0;
    let frac = 0;
    let consumed = false;
    while (i < tokens.length) {
      const w = tokens[i];
      if (w in PREFIX) {
        if (consumed) break;
        frac = PREFIX[w];
      } else if (isNum(w)) {
        if (consumed && current > 0 && !(MULTIPLIERS[tokens[i - 1]] ?? 0)) break;
        current += parseFloat(w);
      } else if (w in UNITS) {
        if (consumed && current > 0 && !(MULTIPLIERS[tokens[i - 1]] ?? 0) && UNITS[w] >= current) break;
        current += UNITS[w];
      } else if (w in FRACTIONS) {
        if (consumed && !frac) break;
        current += FRACTIONS[w];
      } else if (w in MULTIPLIERS) {
        const m = MULTIPLIERS[w];
        current = ((current || 1) + frac) * m;
        frac = 0;
        if (m >= 1000) {
          total += current;
          current = 0;
        }
      } else break;
      consumed = true;
      i++;
    }
    const value = total + current + frac;
    out.push(String(Math.round(value * 100) / 100));
  }
  return out;
}

export interface Normalized {
  tokens: string[];
  text: string;
  isQuestion: boolean;
}

const EN_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
function dmy(all: string, pre: string, d: string, mo: string, y?: string): string {
  const day = Number(d);
  const month = Number(mo);
  if (day < 1 || day > 31 || month < 1 || month > 12) return all;
  const year = y ? (y.length === 2 ? `20${y}` : y) : '';
  return `${pre} ${day} ${EN_MONTHS[month - 1]} ${year} `;
}

export function normalize(input: string): Normalized {
  let s = input.normalize('NFD').replace(/[०-९૦-૯]/g, (d) => DIGIT_MAP[d]);
  const isQuestion = /\?/.test(s);
  s = s
    .toLowerCase()
    .replace(/[\u200c\u200d]/g, '')
    .replace(/ँ/g, 'ं')
    .replace(/\u093c/g, '')
    // "11/12", "11/12/2025", "11-12-2025", "11.12.25": day and month, written as "11 december 2025".
    .replace(/(^|[^\d.\/-])(\d{1,2})([\/.-])(\d{1,2})\3(\d{4}|\d{2})(?![\d.\/-])/g, (all, pre, d, _s, mo, y) => dmy(all, pre, d, mo, y))
    .replace(/(^|[^\d.\/-])(\d{1,2})\/(\d{1,2})(?![\d.\/-])/g, (all, pre, d, mo) => dmy(all, pre, d, mo))
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/(\d)\.(\d)/g, '$1_$2')
    .replace(/(\d)\s*\/-/g, '$1 ₹')
    .replace(/₹/g, ' ₹ ')
    .replace(/'s\b/g, '')
    .replace(/[?!।.,;:|]+/g, ' | ')
    .replace(/[-–—'"“”‘’()]/g, ' ')
    .replace(/(\d)([^\d\s_])/g, '$1 $2')
    .replace(/([^\d\s_|])(\d)/g, '$1 $2');
  const tokens = wordsToNumbers(fixMisheard(s.split(/\s+/).filter(Boolean).map((t) => t.replace(/^(\d+)_(\d+)$/, '$1.$2'))));
  return { tokens, text: tokens.join(' '), isQuestion };
}

export const normAlias = (s: string) => normalize(s).text;
