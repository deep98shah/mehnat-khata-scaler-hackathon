import type { Arrangement, Employer, Method, PayKind } from '../types';
import { isNum, normalize, normAlias } from './normalize';
import * as L from './lexicon';
import type { UnitCat } from './lexicon';

export interface EmployerRef {
  id?: string;
  name: string;
}
export interface WorkDraft {
  employer?: EmployerRef;
  date?: string;
  arrangement?: Arrangement;
  quantity?: number;
  rate?: number;
  total?: number;
  workType?: string;
  location?: string;
  qtyDefaulted?: boolean;
}
export interface PayDraft {
  kind: PayKind;
  amount?: number;
  inferred?: boolean;
  employer?: EmployerRef;
  noEmployer?: boolean;
  date?: string;
  method?: Method;
}
export interface Parsed {
  tokens: string[];
  text: string;
  work?: WorkDraft;
  pays: PayDraft[];
  date?: string;
  dateGroups: DateGroup[];
  employer?: EmployerRef;
  numbers: number[];
  yes: boolean;
  no: boolean;
  isQuery: boolean;
}

export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

const TODAY = new Set(['आज', 'today', 'aaj', 'આજે', 'આજ']);
const YESTERDAY = new Set(['कल', 'yesterday', 'kal', 'ગઈકાલે', 'કાલે', 'ગઇકાલે', 'ગઈકાલ', 'ગઈકાલના', 'ગઈકાલની', 'ગઈકાલનો', 'કાલના']);
const DAY_BEFORE = new Set(['परसों', 'परसो', 'પરમદિવસે', 'પરમ']);
const AGO = new Set(['पहले', 'ago', 'પહેલા', 'પહેલાં']);
const DATE_WORDS = new Set(['तारीख', 'तारीक', 'तारीखों', 'तारीखें', 'तारीखे', 'tarikhen', 'tarikh', 'તારીખે', 'તારીખ', 'th', 'st', 'nd', 'rd', 'date', 'dates']);
const SPLIT = new Set(['|', 'और', 'तथा', 'फिर', 'लेकिन', 'and', 'then', 'but', 'અને', 'પછી', 'પરંતુ']);
const GENERIC_VERBS = new Set(['किया', 'કર્યું']);
const PLACE_STOP = new Set(['महीने', 'हफ्ते', 'दिन', 'दिनों', 'साल', 'घंटे', 'शिफ्ट', 'घर', 'साइट', 'फैक्ट्री', 'समय', 'खाते',
  'the', 'morning', 'evening', 'night', 'cash', 'total']);

const HI_POST = [['के', 'यहां'], ['के', 'यहा'], ['के', 'घर'], ['के', 'साथ'], ['के', 'पास'], ['के', 'लिए'], ['के', 'खेत'],
  ['की', 'साइट'], ['की', 'फैक्ट्री'], ['के', 'काम'], ['के', 'ठेके'], ['ने'], ['से'], ['वाले'],
  ['ને', 'ત્યાં'], ['ના', 'ત્યાં'], ['ને', 'ત્યા'], ['ત્યાં'], ['ના', 'ઘરે'], ['ને', 'ઘરે'], ['પાસેથી'], ['પાસે'], ['સાથે'],
  ['એ'], ['ની', 'સાઇટ'], ['ના', 'ખેતરે'], ['ની', 'ફેક્ટરી'], ['માટે'], ['paid'], ['gave'], ['owes']];
const EN_PRE = new Set(['at', 'for', 'from', 'with', 'by']);

const badName = (t?: string) =>
  !t || isNum(t) || L.STOP.has(t) || L.CURRENCY.has(t) || L.PAY_WORDS.has(t) || L.STRONG_WORK.has(t) ||
  L.QUESTION_WORDS.has(t) || !!L.unitOf(t) || SPLIT.has(t) || t.length < 2;

const pretty = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

// Endings that may be joined to a name: "रमेशजी", "રમેશભાઈએ", "રમેશે". Anything else ("रमेशलाल") is a different person.
const NAME_SUFFIX = ['', 'जी', 'भाई', 'ji', 'bhai', 'ભાઈ', 'જી', 'ે', 'એ', 'ને', 'ના', 'ની', 'નો', 'નું', 'ભાઈએ', 'ભાઈને', 'ભાઈના', 'ભાઈની', 'ભાઈનો', 'જીએ', 'જીને', 'જીના'];

const LAST_WORD = new Set(['आखिरी', 'आखरी', 'पिछली', 'पिछला', 'last', 'છેલ્લે', 'છેલ્લી', 'છેલ્લો']);
const PAYMENT_NOUN = new Set(['पेमेंट', 'पेमेन्ट', 'एमेंट', 'payment', 'भुगतान', 'પેમેન્ટ', 'ચુકવણી']);

function hasName(tokens: string[], name: string[], suffixes = NAME_SUFFIX): boolean {
  for (let i = 0; i + name.length <= tokens.length; i++) {
    const last = name.length - 1;
    if (!name.slice(0, last).every((w, k) => tokens[i + k] === w)) continue;
    const t = tokens[i + last];
    if (t.startsWith(name[last]) && suffixes.includes(t.slice(name[last].length))) return true;
  }
  return false;
}

// Spellings speech recognisers mix up in names: श/ष/स, ब/व, ण/न, short/long vowels, halant. "रमेस" = "रमेश", "सर्मा" = "शर्मा".
// Only these sound-alike swaps are folded; "वर्मा" and "शर्मा" stay different people.
// प/ब/व: recognisers swap the lip sounds ("वर्मा जी" was heard as "परमाजी").
const fold = (w: string) => w.replace(/[शष]/g, 'स').replace(/[वप]/g, 'ब').replace(/ण/g, 'न').replace(/ी/g, 'ि').replace(/ू/g, 'ु')
  .replace(/्/g, '').replace(/ं/g, 'न');
const FOLDED_SUFFIX = NAME_SUFFIX.map(fold);

function soundsLike(tokens: string[], name: string[]): boolean {
  if (name.join('').length < 3) return false;
  return hasName(tokens.map(fold), name.map(fold), FOLDED_SUFFIX);
}

// Matches whole words only; the longest known name wins ("गुप्ता बिल्डर्स" over "गुप्ता").
// If nothing matches exactly, a sound-alike spelling of exactly one known employer is accepted.
export function matchKnownEmployer(text: string, employers: Employer[]): Employer | undefined {
  const exact = matchExact(text, employers);
  if (exact) return exact;
  const tokens = text.split(' ').filter(Boolean);
  const hits = employers.filter((e) => [e.name, ...e.aliases, ...Object.values(e.names ?? {})]
    .some((a) => soundsLike(tokens, normAlias(a ?? '').replace(/\s*\|\s*/g, ' ').trim().split(' '))));
  return hits.length === 1 ? hits[0] : undefined;
}

function matchExact(text: string, employers: Employer[]): Employer | undefined {
  const tokens = text.split(' ').filter(Boolean);
  let best: Employer | undefined;
  let bestLen = 0;
  for (const e of employers) {
    for (const a of [e.name, ...e.aliases, ...Object.values(e.names ?? {})]) {
      const n = normAlias(a ?? '').replace(/\s*\|\s*/g, ' ').trim();
      if (n.length >= 2 && n.length > bestLen && hasName(tokens, n.split(' '))) {
        best = e;
        bestLen = n.length;
      }
    }
  }
  return best;
}

function nameBefore(tokens: string[], i: number): string | undefined {
  let j = i - 1;
  const parts: string[] = [];
  if (L.TITLES.has(tokens[j])) parts.unshift(tokens[j--]);
  if (badName(tokens[j]) || L.TITLES.has(tokens[j])) return undefined;
  parts.unshift(tokens[j]);
  return parts.join(' ');
}

function extractName(tokens: string[], hasPay: boolean): string | undefined {
  for (let i = 0; i < tokens.length; i++) {
    for (const m of HI_POST) {
      if (m.every((w, k) => tokens[i + k] === w)) {
        const n = nameBefore(tokens, i);
        if (n) return n;
      }
    }
    if (EN_PRE.has(tokens[i]) && !badName(tokens[i + 1])) {
      return L.TITLES.has(tokens[i + 2]) ? `${tokens[i + 1]} ${tokens[i + 2]}` : tokens[i + 1];
    }
  }
  if (hasPay) {
    for (const t of tokens) {
      const m = t.match(/^(.{2,}?)(એ|ે)$/);
      if (m && !badName(t) && !badName(m[1]) && /[\u0A80-\u0AFF]/.test(t)) return m[1];
    }
  }
  return undefined;
}

export function resolveEmployer(text: string, tokens: string[], employers: Employer[], hasPay = false): EmployerRef | undefined {
  const known = matchKnownEmployer(text, employers);
  if (known) return { id: known.id, name: known.name };
  const n = extractName(tokens, hasPay);
  return n ? { name: pretty(n) } : undefined;
}

const LINK = new Set(['और', 'and', '|', 'અને', 'तथा', 'व', 'or']);
const RANGE = new Set(['से', 'to', 'થી', 'till', 'तक', 'સુધી']);
const FOR_MARK = new Set(['के', 'का', 'की', 'वाले', 'वाला', 'वाली', 'ના', 'નો', 'ની', 'નું', 'માટે', 'wale', 'ka', 'ke']);
const DATE_SUFFIX = /^(તારીખના|તારીખની|તારીખનો|તારીખનું)$/;

export interface DateGroup { dates: string[]; start: number; end: number; forWork: boolean }

export function dayOfMonth(n: number, today: Date): string {
  let d = new Date(today.getFullYear(), today.getMonth(), n);
  if (d > today) d = new Date(today.getFullYear(), today.getMonth() - 1, n);
  return iso(d);
}

const isDom = (t?: string) => !!t && isNum(t) && Number.isInteger(parseFloat(t)) && parseFloat(t) >= 1 && parseFloat(t) <= 31;

function singleGroup(tokens: string[], i: number, today: Date): { dates: string[]; end: number; nums: number[] } | undefined {
  const t = tokens[i];
  if (TODAY.has(t)) return { dates: [iso(today)], end: i, nums: [] };
  if (t === 'ગઈ' && tokens[i + 1] === 'કાલે') return { dates: [iso(addDays(today, -1))], end: i + 1, nums: [] };
  if (YESTERDAY.has(t)) return { dates: [iso(addDays(today, -1))], end: i, nums: [] };
  if (DAY_BEFORE.has(t)) return { dates: [iso(addDays(today, -2))], end: i, nums: [] };
  if (isNum(t) && L.UNIT_WORDS.day.has(tokens[i + 1]) && AGO.has(tokens[i + 2])) {
    return { dates: [iso(addDays(today, -Math.round(parseFloat(t))))], end: i + 2, nums: [i] };
  }
  if (!isDom(t)) return undefined;
  const nums = [i];
  const vals = [parseInt(t, 10)];
  const ranges: boolean[] = [];
  let j = i;
  while ((LINK.has(tokens[j + 1]) || RANGE.has(tokens[j + 1])) && isDom(tokens[j + 2])) {
    ranges.push(RANGE.has(tokens[j + 1]));
    vals.push(parseInt(tokens[j + 2], 10));
    nums.push(j + 2);
    j += 2;
  }
  let end = j;
  if (DATE_WORDS.has(tokens[j + 1]) || DATE_SUFFIX.test(tokens[j + 1] ?? '')) end = j + 1;
  else if (!(DATE_WORDS.has(tokens[i - 1]) || tokens[i - 1] === 'on')) return undefined;
  const dates: string[] = [];
  vals.forEach((v, k) => {
    if (k > 0 && ranges[k - 1] && v > vals[k - 1] && v - vals[k - 1] <= 15) {
      for (let x = vals[k - 1] + 1; x <= v; x++) dates.push(dayOfMonth(x, today));
    } else dates.push(dayOfMonth(v, today));
  });
  return { dates, end, nums };
}

// Finds every spoken date ("आज", "कल और परसों", "12 और 13 तारीख", "10 से 13 तारीख") and whether it names the work day it pays for.
export function parseDates(tokens: string[], today: Date, used: Set<number>): DateGroup[] {
  const groups: DateGroup[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const g = singleGroup(tokens, i, today);
    if (!g) continue;
    g.nums.forEach((n) => used.add(n));
    groups.push({ dates: g.dates, start: i, end: g.end, forWork: false });
    i = g.end;
  }
  const merged: DateGroup[] = [];
  for (const g of groups) {
    const prev = merged[merged.length - 1];
    if (prev && g.start === prev.end + 2 && (LINK.has(tokens[prev.end + 1]) || RANGE.has(tokens[prev.end + 1]))) {
      prev.dates.push(...g.dates);
      prev.end = g.end;
    } else merged.push({ ...g, dates: [...g.dates] });
  }
  for (const g of merged) {
    let k = g.end + 1;
    if (tokens[k] === 'तक' || tokens[k] === 'સુધી') k++;
    // "तारीखें" is how recognisers often write a fused "तारीख के".
    g.forWork = FOR_MARK.has(tokens[k]) || tokens[g.start - 1] === 'for' || /^तारीखे[ं]?$/.test(tokens[g.end] ?? '') || DATE_SUFFIX.test(tokens[g.end] ?? '') ||
      /(ના|ની|નો)$/.test(tokens[g.end] ?? '') && !TODAY.has(tokens[g.end]);
    g.dates = Array.from(new Set(g.dates)).sort();
  }
  return merged;
}

interface Amt { value: number; idx: number; clause: number; role: 'rate' | 'total' | PayKind | 'unknown'; unit?: UnitCat; inferred?: boolean }

const unitNear = (tokens: string[], from: number, to: number): UnitCat | undefined => {
  for (let j = Math.max(0, from); j <= Math.min(tokens.length - 1, to); j++) {
    const u = L.unitOf(tokens[j]);
    if (u) return u;
  }
  return undefined;
};

function localRate(tokens: string[], i: number): { rate: boolean; unit?: UnitCat } {
  let a = i + 1;
  if (L.CURRENCY.has(tokens[a])) a++;
  const after = L.unitOf(tokens[a]);
  if (after) return { rate: true, unit: after };
  if (L.PER_LINK.has(tokens[a]) && L.unitOf(tokens[a + 1])) return { rate: true, unit: L.unitOf(tokens[a + 1]) };
  if (L.DAY_RATE_HINT.has(tokens[a])) return { rate: true, unit: 'day' };
  let b = i - 1;
  if (tokens[b] === '₹') b--;
  if (L.PER_LINK.has(tokens[b]) && L.unitOf(tokens[b - 1])) return { rate: true, unit: L.unitOf(tokens[b - 1]) };
  const u = L.unitOf(tokens[b]);
  if (u && /ના|ની|નો$/.test(tokens[b])) return { rate: true, unit: u };
  for (let j = i - 3; j <= i + 3; j++) {
    if (j !== i && L.RATE_MARKERS.has(tokens[j]) && !L.PER_LINK.has(tokens[j])) {
      return { rate: true, unit: L.DAY_RATE_HINT.has(tokens[j]) ? 'day' : unitNear(tokens, i - 3, i + 3) };
    }
  }
  return { rate: false };
}

function detectMethod(tokens: string[]): Method | undefined {
  if (tokens.some((t) => L.UPI.has(t))) return 'upi';
  if (tokens.some((t) => L.BANK.has(t))) return 'bank';
  if (tokens.some((t) => L.CASH.has(t))) return 'cash';
  return undefined;
}

function detectWorkType(tokens: string[], lang: 'hi' | 'gu' | 'en'): string | undefined {
  for (const [keys, label] of L.WORK_TYPES) {
    if (tokens.some((t) => keys.some((k) => t === k || (k.length >= 3 && t.startsWith(k))))) return label[lang];
  }
  return undefined;
}

function detectLocation(tokens: string[], employerName?: string): string | undefined {
  const emp = employerName ? normAlias(employerName) : '';
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'में' && !badName(tokens[i - 1]) && !PLACE_STOP.has(tokens[i - 1]) && !emp.includes(tokens[i - 1])) return tokens[i - 1];
    if (t === 'in' && !badName(tokens[i + 1]) && !PLACE_STOP.has(tokens[i + 1])) return pretty(tokens[i + 1]);
    const g = t.match(/^(.{2,})માં$/);
    if (g && !['મહિના', 'અઠવાડિયા', 'ઘર', 'ખાતા'].includes(g[1])) return g[1];
  }
  return undefined;
}

export function parseUtterance(input: string, employers: Employer[], lang: 'hi' | 'gu' | 'en', today = new Date()): Parsed {
  const { tokens, text, isQuestion } = normalize(input);
  const used = new Set<number>();
  const dateGroups = parseDates(tokens, today, used);
  const date = dateGroups[0]?.dates[0];
  const has = (s: Set<string>, from = 0, to = tokens.length) => tokens.slice(from, to).some((t) => s.has(t));

  // Clause boundaries
  const clauseOf: number[] = [];
  const bounds: [number, number][] = [];
  let c = 0;
  let start = 0;
  tokens.forEach((t, i) => {
    if (SPLIT.has(t)) {
      bounds.push([start, i]);
      c++;
      start = i + 1;
    }
    clauseOf[i] = c;
  });
  bounds.push([start, tokens.length]);

  const flags = bounds.map(([s, e]) => {
    const pay = has(L.PAY_WORDS, s, e);
    const adv = has(L.ADVANCE_WORDS, s, e);
    const ded = has(L.DEDUCTION_WORDS, s, e);
    const strongWork = tokens.slice(s, e).some((t) => L.STRONG_WORK.has(t) && !GENERIC_VERBS.has(t));
    const genericWork = has(GENERIC_VERBS, s, e) && !pay && !adv && !ded;
    return {
      pay, adv, ded,
      rate: tokens.slice(s, e).some((t) => L.RATE_MARKERS.has(t) && !L.PER_LINK.has(t)),
      total: has(L.TOTAL_WORDS, s, e),
      work: strongWork || genericWork,
      employer: resolveEmployer(tokens.slice(s, e).join(' '), tokens.slice(s, e), employers, pay || adv),
    };
  });

  // Quantities and amounts
  const qtys: { value: number; unit: UnitCat; clause: number }[] = [];
  const amts: Amt[] = [];
  const numbers: number[] = [];
  tokens.forEach((t, i) => {
    if (!isNum(t)) return;
    const v = parseFloat(t);
    numbers.push(v);
    if (used.has(i)) return;
    const currency = L.CURRENCY.has(tokens[i + 1]) || tokens[i - 1] === '₹';
    const unit = L.unitOf(tokens[i + 1]);
    if (unit && !currency) {
      qtys.push({ value: v, unit, clause: clauseOf[i] });
      return;
    }
    if (!currency && v < 50) return;
    const f = flags[clauseOf[i]];
    const lr = localRate(tokens, i);
    let role: Amt['role'] = 'unknown';
    if (f.ded) role = 'deduction';
    else if (f.adv) role = 'advance';
    else if (lr.rate || (f.rate && !f.pay)) role = 'rate';
    else if (f.total && !f.pay) role = 'total';
    else if (f.pay) role = 'payment';
    else if (f.work) role = 'rate';
    const [s, e] = bounds[clauseOf[i]];
    amts.push({ value: v, idx: i, clause: clauseOf[i], role, unit: lr.unit ?? (role === 'rate' ? unitNear(tokens, s, e - 1) : undefined) });
  });

  const workPresent = flags.some((f) => f.work) || qtys.length > 0 || amts.some((a) => a.role === 'rate' || a.role === 'total') ||
    tokens.some((t) => L.UNIT_WORDS.shift.has(t) && !flags[0].pay);
  const payClause = flags.find((f) => f.pay || f.adv || f.ded);
  for (const a of amts) {
    if (a.role !== 'unknown') continue;
    if (payClause) a.role = payClause.ded ? 'deduction' : payClause.adv ? 'advance' : 'payment';
    else {
      a.role = workPresent && !amts.some((x) => x.role === 'rate') ? 'rate' : 'payment';
      a.inferred = true;
    }
  }

  const employer = flags.find((f) => f.employer)?.employer;
  const method = detectMethod(tokens);
  const pays: PayDraft[] = [];
  for (const a of amts) {
    if (a.role === 'payment' || a.role === 'advance' || a.role === 'deduction') {
      pays.push({ kind: a.role, amount: a.value, employer: flags[a.clause].employer ?? employer, date, method, inferred: a.inferred });
    }
  }
  flags.forEach((f, ci) => {
    if ((f.pay || f.adv || f.ded) && !amts.some((a) => a.clause === ci) && !(f.work && !f.adv && !f.ded)) {
      pays.push({ kind: f.ded ? 'deduction' : f.adv ? 'advance' : 'payment', employer: f.employer ?? employer, date, method });
    }
  });

  let work: WorkDraft | undefined;
  if (workPresent) {
    const wf = flags.findIndex((f) => f.work);
    const q = qtys[0];
    const rateAmt = amts.find((a) => a.role === 'rate');
    const totalAmt = amts.find((a) => a.role === 'total');
    const unitToArr: Record<UnitCat, Arrangement> = { day: 'daily', hour: 'hourly', shift: 'shift', piece: 'piece' };
    work = { employer: (wf >= 0 ? flags[wf].employer : undefined) ?? employer, date };
    if (q) {
      if (q.unit === 'day' && q.value === 0.5) {
        work.arrangement = 'half_day';
        work.quantity = 1;
      } else {
        work.arrangement = unitToArr[q.unit];
        work.quantity = q.value;
      }
    } else if (rateAmt?.unit) work.arrangement = unitToArr[rateAmt.unit];
    else if (tokens.some((t) => L.UNIT_WORDS.shift.has(t))) work.arrangement = 'shift';
    if (rateAmt) {
      const rUnit = rateAmt.unit ?? 'day';
      const arr = work.arrangement ?? unitToArr[rUnit];
      if (arr === 'half_day' && rUnit === 'day' && !tokens.includes('0.5')) work.rate = rateAmt.value / 2;
      else if (arr === unitToArr[rUnit] || (arr === 'half_day' && rUnit === 'day')) work.rate = rateAmt.value;
      work.arrangement = arr;
    }
    if (totalAmt) {
      work.total = totalAmt.value;
      if (work.quantity) work.rate = Math.round((totalAmt.value / work.quantity) * 100) / 100;
    }
    work.workType = detectWorkType(tokens, lang);
    work.location = detectLocation(tokens, work.employer?.name);
  }

  // "आखिरी पेमेंट (कब) मिला": the question word is often lost ("अब", "कम"), but "last payment" with no amount is still a question.
  const lastPayAsk = amts.length === 0 && tokens.some((t, i) => LAST_WORD.has(t) && PAYMENT_NOUN.has(tokens[i + 1]));
  const qWords = has(L.QUESTION_WORDS) || lastPayAsk;
  const short = tokens.length <= 4;
  const first = tokens[0];
  return {
    tokens,
    work,
    pays,
    date,
    dateGroups,
    employer,
    numbers,
    yes: (short && has(L.YES_WORDS)) || L.YES_WORDS.has(first) || first === 'जी' || first === '1',
    no: (short && has(L.NO_WORDS)) || L.NO_WORDS.has(first) || first === '2',
    isQuery: qWords || (isQuestion && amts.length === 0),
    text,
  };
}
