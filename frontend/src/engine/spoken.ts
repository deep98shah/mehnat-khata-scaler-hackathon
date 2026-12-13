import type { L10n, Lang } from '../types';
import { HI_1_99 } from './normalize';

// Turns a reply written for the screen into text a voice reads naturally.
// The screen keeps digits, ₹ and short months; speech gets words.

const HI_UNITS = ['', ...HI_1_99.trim().split(/\s+/)];

// Whole rupees in Hindi words, the way amounts are said aloud: 1800 → "अठारह सौ", 1850 → "अठारह सौ पचास",
// 12500 → "बारह हज़ार पाँच सौ", 150000 → "एक लाख पचास हज़ार".
export function hindiNumber(n: number): string {
  if (!Number.isInteger(n) || n < 0) return String(n);
  if (n === 0) return 'शून्य';
  const parts: string[] = [];
  const say = (k: number) => HI_UNITS[k];
  let rest = n;
  if (rest >= 10000000) {
    parts.push(`${hindiNumber(Math.floor(rest / 10000000))} करोड़`);
    rest %= 10000000;
  }
  if (rest >= 100000) {
    parts.push(`${say(Math.floor(rest / 100000))} लाख`);
    rest %= 100000;
  }
  // 1100–9999 with hundreds: "अठारह सौ" rather than "एक हज़ार आठ सौ", as workers say it.
  if (rest >= 1100 && rest < 10000 && Math.floor(rest / 100) % 10 !== 0 && parts.length === 0) {
    parts.push(`${say(Math.floor(rest / 100))} सौ`);
    rest %= 100;
  } else {
    if (rest >= 1000) {
      parts.push(`${say(Math.floor(rest / 1000))} हज़ार`);
      rest %= 1000;
    }
    if (rest >= 100) {
      parts.push(`${say(Math.floor(rest / 100))} सौ`);
      rest %= 100;
    }
  }
  if (rest > 0) parts.push(say(rest));
  return parts.join(' ');
}

// Browser short month names ("दिस॰") → full names ("दिसंबर"), built from the same Intl data the screen uses.
let months: [string, string][] | null = null;
function monthPairs(lang: Lang): [string, string][] {
  if (lang !== 'hi') return [];
  if (!months) {
    months = [];
    for (let m = 0; m < 12; m++) {
      const d = new Date(2026, m, 12);
      const short = d.toLocaleDateString('hi-IN', { month: 'short' });
      const long = d.toLocaleDateString('hi-IN', { month: 'long' });
      if (short !== long) months.push([short, long]);
    }
  }
  return months;
}

const RUPEES: L10n = { hi: 'रुपये', gu: 'રૂપિયા', en: 'rupees' };
const TO: L10n = { hi: ' से ', gu: ' થી ', en: ' to ' };

export function toSpeech(text: string, lang: Lang): string {
  let s = text;
  for (const [short, long] of monthPairs(lang)) s = s.split(short).join(long);
  s = s.replace(/₹\s?([\d,]+)/g, (_m, n) => `${n} ${RUPEES[lang]}`)
    .replace(/ – /g, TO[lang])
    .replace(/\//g, ' ');
  if (lang === 'hi') {
    s = s
      // "रमेश (ठेकेदार)": a one-word label in brackets is for the screen only.
      .replace(/\s*\(([^\s()]+)\)/g, '')
      // Longer brackets become their own phrase.
      .replace(/\s*\(([^()]+)\)/g, ', $1')
      .replace(/\s+—\s+/g, ', ')
      .replace(/['‘’"“”]/g, '')
      .replace(/\d[\d,]*/g, (n) => hindiNumber(Number(n.replace(/,/g, ''))));
  }
  return s.replace(/\s+([,।?!])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}

// Splits a reply into sentences so each is spoken as its own short utterance (with a natural pause between).
export function sentences(text: string): string[] {
  return text.split(/(?<=[।?!.])\s+/).map((t) => t.trim()).filter(Boolean);
}
