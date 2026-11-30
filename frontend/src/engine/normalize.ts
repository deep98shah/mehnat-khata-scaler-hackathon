// Text normalisation shared by parser and query engine: digits, number words, punctuation, script quirks.
const DIGIT_MAP: Record<string, string> = {};
'०१२३४५६७८९'.split('').forEach((d, i) => (DIGIT_MAP[d] = String(i)));
'૦૧૨૩૪૫૬૭૮૯'.split('').forEach((d, i) => (DIGIT_MAP[d] = String(i)));

const UNITS: Record<string, number> = {
  // Hindi
  एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाच: 5, छह: 6, छः: 6, छे: 6, सात: 7, आठ: 8, नौ: 9, दस: 10,
  ग्यारह: 11, बारह: 12, तेरह: 13, चौदह: 14, पंद्रह: 15, पन्द्रह: 15, सोलह: 16, सत्रह: 17, अठारह: 18,
  उन्नीस: 19, बीस: 20, पच्चीस: 25, तीस: 30, चालीस: 40, पचास: 50, साठ: 60, सत्तर: 70, अस्सी: 80, नब्बे: 90,
  // Gujarati
  એક: 1, બે: 2, ત્રણ: 3, ચાર: 4, પાંચ: 5, છ: 6, સાત: 7, આઠ: 8, નવ: 9, દસ: 10, અગિયાર: 11, બાર: 12,
  પંદર: 15, વીસ: 20, પચીસ: 25, ત્રીસ: 30, ચાલીસ: 40, પચાસ: 50, સાઠ: 60, સિત્તેર: 70, એંસી: 80, નેવું: 90,
  // English + common romanised Hindi
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90, ek: 1, teen: 3, paanch: 5, das: 10,
};
const MULTIPLIERS: Record<string, number> = {
  सौ: 100, hundred: 100, સો: 100, sau: 100, हजार: 1000, thousand: 1000, હજાર: 1000, hazar: 1000, hazaar: 1000,
  लाख: 100000, lakh: 100000, લાખ: 100000,
};
const FRACTIONS: Record<string, number> = {
  आधा: 0.5, आधे: 0.5, आधी: 0.5, हाफ: 0.5, half: 0.5, અડધો: 0.5, અડધા: 0.5, અડધી: 0.5, હાફ: 0.5,
  डेढ: 1.5, ढाई: 2.5, દોઢ: 1.5, અઢી: 2.5,
};
const SADHE = new Set(['साढे', 'સાડા']);

export const isNum = (t: string) => /^\d+(\.\d+)?$/.test(t);

function wordsToNumbers(tokens: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    const startsNumber = isNum(t) || t in UNITS || t in MULTIPLIERS || t in FRACTIONS || SADHE.has(t);
    if (!startsNumber) {
      out.push(t);
      i++;
      continue;
    }
    let total = 0;
    let current = 0;
    let plusHalf = 0;
    let consumed = false;
    while (i < tokens.length) {
      const w = tokens[i];
      if (SADHE.has(w)) plusHalf = 0.5;
      else if (isNum(w)) {
        if (consumed && current > 0 && !(MULTIPLIERS[tokens[i - 1]] ?? 0)) break;
        current += parseFloat(w);
      } else if (w in UNITS) {
        if (consumed && current > 0 && !(MULTIPLIERS[tokens[i - 1]] ?? 0) && UNITS[w] >= current) break;
        current += UNITS[w];
      } else if (w in FRACTIONS) {
        if (consumed) break;
        current += FRACTIONS[w];
      } else if (w in MULTIPLIERS) {
        const m = MULTIPLIERS[w];
        current = (current || 1) * m;
        if (m >= 1000) {
          total += current;
          current = 0;
        }
      } else break;
      consumed = true;
      i++;
    }
    out.push(String(total + current + plusHalf));
  }
  return out;
}

export interface Normalized {
  tokens: string[];
  text: string;
  isQuestion: boolean;
}

export function normalize(input: string): Normalized {
  let s = input.normalize('NFD').replace(/[०-९૦-૯]/g, (d) => DIGIT_MAP[d]);
  const isQuestion = /\?/.test(s);
  s = s
    .toLowerCase()
    .replace(/[\u200c\u200d]/g, '')
    .replace(/ँ/g, 'ं')
    .replace(/\u093c/g, '')
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/(\d)\.(\d)/g, '$1_$2')
    .replace(/(\d)\s*\/-/g, '$1 ₹')
    .replace(/₹/g, ' ₹ ')
    .replace(/'s\b/g, '')
    .replace(/[?!।.,;:|]+/g, ' | ')
    .replace(/[-–—'"“”‘’()]/g, ' ')
    .replace(/(\d)([^\d\s_])/g, '$1 $2')
    .replace(/([^\d\s_|])(\d)/g, '$1 $2');
  const tokens = wordsToNumbers(s.split(/\s+/).filter(Boolean).map((t) => t.replace(/^(\d+)_(\d+)$/, '$1.$2')));
  return { tokens, text: tokens.join(' '), isQuestion };
}

export const normAlias = (s: string) => normalize(s).text;
