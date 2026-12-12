import type { Employer, KhataRecord, L10n, Lang, Method } from '../types';
import { allocate, allocatePayment, findWorkday, isMoney, summarize } from '../data/ledger';
import { dateLabel, datesLabel, empName, money, STATUS_LABEL } from './format';
import { M, type AskField } from './messages';
import { addDays, iso, matchKnownEmployer, parseUtterance, type EmployerRef, type Parsed } from './parser';
import { answerQuery, BAL } from './query';
import * as Lx from './lexicon';
import { isNum } from './normalize';

// Conversation state machine for the two daily-wage intents: "I worked" and "I got paid" (plus questions).
export type Field = AskField;
export interface WorkD { employer?: EmployerRef; dates?: string[]; count?: number; rate?: number; paid?: 'received' | 'pending'; paidAmount?: number }
// newRate: wage for stated dates that have no logged work (asked in the same conversation); skipNew: worker didn't know it.
export interface PayD { employer?: EmployerRef; payDate?: string; askWhen?: boolean; amount?: number; forDates?: string[]; method?: Method; newRate?: number; skipNew?: boolean; skips?: number }
// okAmounts: unusual amounts the worker has confirmed hearing correctly (e.g. a ₹60 wage).
export interface Draft { mode: 'work' | 'payment'; work: WorkD; pay: PayD; okAmounts?: number[] }
export interface Awaiting { field?: Field; confirm?: boolean; changing?: boolean; offer?: 'cancel'; check?: number }
export interface Session { draft?: Draft; awaiting?: Awaiting; stack?: Draft[] }
export interface Choice { label: string; value: string }
export interface SummaryCard { kind: 'work' | 'payment'; title: string; isNew: boolean; lines: [string, string][]; amount: number }
export interface TurnContext {
  lang: Lang;
  workerId: string;
  employers: Employer[];
  records: KhataRecord[];
  channel: 'app' | 'ivr';
  today?: Date;
}
export interface TurnResult {
  session: Session;
  type: 'ask' | 'confirm' | 'saved' | 'answer' | 'cancel' | 'unknown';
  text: string;
  summary?: SummaryCard[];
  choices?: Choice[];
  yesNo?: boolean;
  field?: Field;
  save?: { records: KhataRecord[]; employers: Employer[] };
}
type Ctx = TurnContext & { today: Date };

const CANCEL = /(रद्द|कैंसल|cancel|रहने दो|बंद करो|રદ|રહેવા દો)/i;
const REPEAT = /(दोबारा|फिर से बोल|फिर से बता|फिर बोलो|क्या कहा|repeat|say again|again|ફરીથી|ફરી બોલો)/i;
const BACK = /(पीछे|वापस जाओ|पिछला सवाल|go back|^back$|પાછળ|પાછા જાઓ)/i;
const SKIP = /(पता नहीं|नहीं पता|मालूम नहीं|याद नहीं|बाद में|छोडो|छोड़ो|skip|later|don'?t know|not sure|ખબર નથી|યાદ નથી|પછી|છોડો)/i;
const ALL_PENDING = /(सब|सारे|सभी|all|બધા|બધું)/i;

const T = (hi: string, gu: string, en: string): L10n => ({ hi, gu, en });
const LBL = {
  employer: T('मालिक/ठेकेदार', 'માલિક/કોન્ટ્રાક્ટર', 'Employer'),
  dates: T('काम के दिन', 'કામના દિવસ', 'Work days'),
  days: T('कितने दिन', 'કેટલા દિવસ', 'Days'),
  rate: T('रोज़ की मज़दूरी', 'રોજની મજૂરી', 'Daily wage'),
  earn: T('कमाई', 'કમાણી', 'Earnings'),
  got: T('मिले', 'મળ્યા', 'Received'),
  left: T('बाकी', 'બાકી', 'Pending'),
  amount: T('राशि', 'રકમ', 'Amount'),
  payDate: T('पैसे मिले', 'પૈસા મળ્યા', 'Received on'),
  forDates: T('किस दिन के काम के', 'કયા દિવસના કામના', 'For work on'),
  unlogged: T('काम दर्ज नहीं', 'કામ નોંધાયું નથી', 'Work not logged'),
  method: T('कैसे मिला', 'કેવી રીતે', 'Method'),
  workTitle: T('काम', 'કામ', 'Work'),
  payTitle: T('पैसे मिले', 'પૈસા મળ્યા', 'Payment received'),
  newWorkTitle: T('काम भी जुड़ेगा', 'કામ પણ ઉમેરાશે', 'Work to be added'),
};
const MONEY_WORD = T('पैसे', 'પૈસા', 'money');
const YN: Record<Lang, [string, string]> = { hi: ['हाँ', 'नहीं'], gu: ['હા', 'ના'], en: ['yes', 'no'] };
const METHOD: Record<Method, L10n> = { cash: T('नकद', 'રોકડા', 'Cash'), upi: T('UPI/ऑनलाइन', 'UPI/ઓનલાઇન', 'UPI/Online'), bank: T('बैंक', 'બેંક', 'Bank') };
export const RECEIVED_VALUE = '__received__';
export const PENDING_VALUE = '__pending__';

export { toSpeech } from './spoken';

const uid = () => (typeof globalThis.crypto?.randomUUID === 'function' && globalThis.isSecureContext !== false ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`);
const clone = (d: Draft): Draft => ({ mode: d.mode, work: { ...d.work, dates: d.work.dates && [...d.work.dates] }, pay: { ...d.pay, forDates: d.pay.forDates && [...d.pay.forDates] }, okAmounts: d.okAmounts && [...d.okAmounts] });
const refName = (ref: EmployerRef | undefined, ctx: Ctx) => (ref?.id ? empName(ctx.employers.find((e) => e.id === ref.id), ctx.lang) : ref?.name ?? '');
const earnOf = (w: WorkD) => (w.rate ?? 0) * (w.dates?.length ?? 0);
const has = (p: Parsed, s: Set<string>) => p.tokens.some((t) => s.has(t));
const amountsIn = (p: Parsed) => p.numbers.filter((n) => n > 0);
const DUP_WINDOW_MS = 10 * 60 * 1000;

// Amounts outside these ranges are read back as a question before they are used (a misheard "अठारह सौ" → 18).
const AMOUNT_FIELDS = ['rate', 'unloggedRate', 'paidAmount', 'amount'] as const;
type AmountField = (typeof AMOUNT_FIELDS)[number];
const PLAUSIBLE: Record<AmountField, [number, number]> = { rate: [100, 5000], unloggedRate: [100, 5000], paidAmount: [100, 100000], amount: [100, 100000] };
export const isAmountField = (f?: Field): f is AmountField => !!f && (AMOUNT_FIELDS as readonly string[]).includes(f);

// Short replies that speech recognisers produce for "हाँ" ("यहाँ", "हा", "haan"). Used only when a yes/no answer is expected.
const HEARD_YES = new Set(['यहां', 'हा', 'हां', 'हान', 'हम', 'हम्म', 'haan', 'han', 'ha', 'yes', 'yeah', 'ok', 'okay', 'जी', 'जी हां', 'हां जी', 'ठीक है', 'हा जी']);
const heardYes = (p: Parsed) => !p.no && HEARD_YES.has(p.text.replace(/\s*\|\s*/g, ' ').trim());

// After the app has asked for an amount, a bare "no sir" / "आज सौ" is a misheard "नौ सौ" / "आठ सौ".
function amountContext(input: string): string {
  return input
    .replace(/^\s*(no|नो)\s+(sir|सर|sau|सौ)\b/i, 'नौ सौ')
    .replace(/^\s*आज\s+(सौ|हज़ार|हजार)/, 'आठ $1');
}

function getAmount(d: Draft, f: AmountField): number | undefined {
  return f === 'rate' ? d.work.rate : f === 'paidAmount' ? d.work.paidAmount : f === 'amount' ? d.pay.amount : d.pay.newRate;
}
function setAmount(d: Draft, f: AmountField, v: number | undefined) {
  if (f === 'rate') d.work.rate = v;
  else if (f === 'paidAmount') d.work.paidAmount = v;
  else if (f === 'amount') d.pay.amount = v;
  else d.pay.newRate = v;
}

function implausible(d: Draft): { field: AmountField; value: number } | undefined {
  const fields: AmountField[] = d.mode === 'work' ? ['rate', ...(d.work.paid === 'received' ? ['paidAmount' as const] : [])] : ['amount', 'unloggedRate'];
  for (const field of fields) {
    const value = getAmount(d, field);
    const [lo, hi] = PLAUSIBLE[field];
    if (value != null && !d.okAmounts?.includes(value) && (value < lo || value > hi)) return { field, value };
  }
  return undefined;
}

// The amount the worker meant. "800 नहीं 900" → 900 (the corrected, later one).
function pickAmount(p: Parsed, preferRate = false): number | undefined {
  const nums = amountsIn(p).filter((n) => !p.dateGroups.length || n > 31);
  if (nums.length > 1 && has(p, Lx.NO_WORDS)) return nums[nums.length - 1];
  return (preferRate ? p.work?.rate : undefined) ?? p.pays.find((x) => x.amount != null)?.amount ?? nums[0] ?? amountsIn(p)[0];
}

function lastDaysEnding(end: string, n: number): string[] {
  const [y, mo, d] = end.split('-').map(Number);
  const e = new Date(y, mo - 1, d);
  return Array.from({ length: n }, (_, i) => iso(addDays(e, i - n + 1)));
}

function datesFrom(input: string, p: Parsed, ctx: Ctx): string[] {
  let groups = p.dateGroups;
  if (!groups.length) groups = parseUtterance(`${input} तारीख`, ctx.employers, ctx.lang, ctx.today).dateGroups;
  const future = iso(ctx.today);
  return Array.from(new Set(groups.flatMap((g) => g.dates))).filter((x) => x <= future).sort();
}

const saysPending = (p: Parsed) => has(p, BAL) || (has(p, Lx.PAY_WORDS) && has(p, Lx.NO_WORDS)) || /कुछ नहीं|nothing|કંઈ નહીં/.test(p.text);
const saysReceived = (p: Parsed) => !saysPending(p) && (has(p, Lx.PAY_WORDS) || p.yes);

function fallbackName(tokens: string[]): string | undefined {
  const skip = new Set(['के', 'यहां', 'ने', 'से', 'जी', 'ને', 'ના', 'ત્યાં', 'પાસેથી', 'at', 'from', 'for', 'is', 'है', 'था', 'छे', 'છે', '|']);
  const words = tokens.filter((t) => !skip.has(t) && !Lx.STOP.has(t) && !Lx.CURRENCY.has(t) && !isNum(t) &&
    !Lx.PAY_WORDS.has(t) && !Lx.STRONG_WORK.has(t) && !Lx.YES_WORDS.has(t) && !Lx.NO_WORDS.has(t)).slice(0, 3);
  const joined = words.join(' ');
  return joined ? joined.replace(/\b[a-z]/g, (c) => c.toUpperCase()) : undefined;
}

function employerFrom(p: Parsed, ctx: Ctx, loose: boolean): EmployerRef | undefined {
  const known = matchKnownEmployer(p.text, ctx.employers);
  if (known) return { id: known.id, name: known.name };
  const name = p.employer?.name ?? (loose ? fallbackName(p.tokens) : undefined);
  return name ? { name } : undefined;
}

function pendingDatesOf(ref: EmployerRef | undefined, ctx: Ctx): string[] {
  if (!ref?.id) return [];
  return summarize(ctx.records.filter((r) => r.employerId === ref.id)).pendingDates;
}

function unloggedOf(d: Draft, ctx: Ctx): string[] {
  const id = d.pay.employer?.id;
  const logged = new Set(ctx.records.filter((r) => r.kind === 'work' && id && r.employerId === id).map((r) => r.date));
  return (d.pay.forDates ?? []).filter((x) => !logged.has(x));
}

function nextMissing(d: Draft, ctx: Ctx): Field | undefined {
  if (d.mode === 'work') {
    const w = d.work;
    if (!w.employer) return 'employer';
    if (!w.dates?.length) return 'dates';
    if (w.rate == null) return 'rate';
    if (!w.paid) return 'paid';
    if (w.paid === 'received' && w.paidAmount == null) return 'paidAmount';
    return undefined;
  }
  const x = d.pay;
  if (!x.employer) return 'employer';
  if (!x.payDate) return 'payDate';
  if (x.amount == null) return 'amount';
  if (!x.forDates?.length) return 'forDates';
  if (x.newRate == null && !x.skipNew && unloggedOf(d, ctx).length) return 'unloggedRate';
  return undefined;
}
// Turns a fresh utterance into a draft; undefined = not understood.
function fromParsed(input: string, p: Parsed, ctx: Ctx): Draft | 'unsupported' | undefined {
  if (p.pays.some((x) => x.kind !== 'payment') || (p.work?.arrangement && p.work.arrangement !== 'daily')) return 'unsupported';
  const allDates = Array.from(new Set(p.dateGroups.flatMap((g) => g.dates))).sort();
  if (p.work) {
    const w = p.work;
    const count = w.quantity && w.quantity >= 1 ? Math.round(w.quantity) : undefined;
    const work: WorkD = { employer: w.employer ?? p.employer, count, rate: w.rate ?? (w.total && count ? w.total / count : undefined) };
    if (allDates.length === 1 && count && count > 1) work.dates = lastDaysEnding(allDates[0], count);
    else if (allDates.length) work.dates = allDates;
    const amts = p.pays.filter((x) => x.amount != null);
    if (amts.length) {
      work.paid = 'received';
      work.paidAmount = amts.reduce((a, x) => a + (x.amount ?? 0), 0);
    } else if (p.pays.length) work.paid = 'received';
    if (saysPending(p) && !amts.length) work.paid = 'pending';
    return { mode: 'work', work, pay: {} };
  }
  if (p.pays.length) {
    const first = p.pays.find((x) => x.amount != null) ?? p.pays[0];
    const forG = p.dateGroups.filter((g) => g.forWork);
    const payG = p.dateGroups.filter((g) => !g.forWork);
    return {
      mode: 'payment', work: {},
      pay: { employer: first.employer ?? p.employer, amount: first.amount, method: first.method, payDate: payG[0]?.dates[0],
        forDates: forG.length ? forG.flatMap((g) => g.dates).sort() : undefined },
    };
  }
  return undefined;
}

function fill(d: Draft, field: Field, input: string, p: Parsed, ctx: Ctx): boolean {
  const w = d.work;
  const x = d.pay;
  if (field === 'employer') {
    const ref = employerFrom(p, ctx, true);
    if (!ref) return false;
    if (d.mode === 'work') w.employer = ref;
    else x.employer = ref;
    return true;
  }
  if (field === 'dates') {
    const ds = datesFrom(input, p, ctx);
    if (!ds.length) return false;
    w.dates = ds.length === 1 && w.count && w.count > 1 ? lastDaysEnding(ds[0], w.count) : ds;
    if (p.work?.rate) w.rate = p.work.rate;
    return true;
  }
  if (field === 'rate') {
    const r = pickAmount(p, true);
    if (!isMoney(r)) return false;
    w.rate = r;
    return true;
  }
  if (field === 'paid') {
    if (input === PENDING_VALUE || saysPending(p)) {
      w.paid = 'pending';
      w.paidAmount = undefined;
      return true;
    }
    if (input === RECEIVED_VALUE || saysReceived(p)) {
      w.paid = 'received';
      const a = pickAmount(p);
      if (isMoney(a)) w.paidAmount = a;
      return true;
    }
    return false;
  }
  if (field === 'paidAmount') {
    if (saysPending(p)) {
      w.paid = 'pending';
      w.paidAmount = undefined;
      return true;
    }
    const a = pickAmount(p);
    if (!isMoney(a)) return false;
    w.paidAmount = a;
    return true;
  }
  if (field === 'payDate') {
    const ds = p.dateGroups.flatMap((g) => g.dates);
    if (ds.length) {
      x.payDate = ds[0];
      return true;
    }
    if (p.yes && !p.no) {
      x.payDate = iso(ctx.today);
      return true;
    }
    if (p.no && !x.askWhen) {
      x.askWhen = true;
      return true;
    }
    const again = datesFrom(input, p, ctx);
    if (!again.length) return false;
    x.payDate = again[0];
    return true;
  }
  if (field === 'amount') {
    const a = pickAmount(p);
    if (!isMoney(a)) return false;
    x.amount = a;
    if (p.pays[0]?.method) x.method = p.pays[0].method;
    return true;
  }
  if (field === 'forDates') {
    if (ALL_PENDING.test(input) && (has(p, BAL) || /(सब|सारे|सभी|all|બધા)/i.test(input))) {
      const pend = pendingDatesOf(x.employer, ctx);
      if (pend.length) {
        x.forDates = pend;
        return true;
      }
    }
    const ds = datesFrom(input, p, ctx);
    if (!ds.length) return false;
    x.forDates = ds;
    return true;
  }
  if (field === 'unloggedRate') {
    if (p.no && !amountsIn(p).length) {
      x.skipNew = true;
      return true;
    }
    const r = pickAmount(p, true);
    if (!isMoney(r)) return false;
    x.newRate = r;
    return true;
  }
  return false;
}

// Applies a single correction spoken at the confirmation step ("नहीं, तारीख कल की", "मज़दूरी 900").
function correct(src: Draft, input: string, p: Parsed, ctx: Ctx): Draft {
  const d = clone(src);
  const emp = employerFrom(p, ctx, false);
  const bare = amountsIn(p).filter((n) => !p.dateGroups.length || n > 31);
  if (d.mode === 'work') {
    const w = d.work;
    if (emp) w.employer = emp;
    const ds = Array.from(new Set(p.dateGroups.flatMap((g) => g.dates))).sort();
    if (ds.length) w.dates = ds.length === 1 && (w.dates?.length ?? 0) > 1 ? lastDaysEnding(ds[0], w.dates!.length) : ds;
    // A bare number at the summary of a work entry is the wage; only an explicit "मिले/दिए" amount is money received.
    const payAmt = p.pays.find((x) => x.amount != null && !x.inferred)?.amount;
    if (p.work?.rate) w.rate = p.work.rate;
    if (payAmt != null && !p.work?.rate) {
      w.paid = 'received';
      w.paidAmount = payAmt;
    } else if (saysPending(p)) {
      w.paid = 'pending';
      w.paidAmount = undefined;
    } else if (!p.work?.rate && bare.length && payAmt == null) w.rate = bare[0];
    return d;
  }
  const x = d.pay;
  if (emp) x.employer = emp;
  for (const g of p.dateGroups) {
    if (g.forWork || /काम|work|કામ/.test(p.text)) x.forDates = g.dates;
    else x.payDate = g.dates[0];
  }
  if (p.work?.rate && x.newRate != null) {
    x.newRate = p.work.rate;
    return d;
  }
  const a = p.pays.find((y) => y.amount != null)?.amount ?? bare[0];
  if (isMoney(a)) x.amount = a;
  return d;
}

function question(d: Draft, field: Field, ctx: Ctx): { q: string; choices: Choice[]; yesNo?: boolean } {
  const m = M[ctx.lang];
  const empChoices = ctx.employers.slice(0, 5).map((e) => ({ label: empName(e, ctx.lang), value: empName(e, ctx.lang) }));
  switch (field) {
    case 'employer':
      return { q: d.mode === 'work' ? m.askEmployerWork : m.askEmployerPay(d.pay.amount ? money(d.pay.amount) : MONEY_WORD[ctx.lang]), choices: empChoices };
    case 'dates':
      return { q: m.askWorkDates(d.work.count), choices: [] };
    case 'rate':
      return { q: m.askRate, choices: [] };
    case 'paid':
      return { q: m.askPaid, choices: [{ label: m.receivedLbl, value: RECEIVED_VALUE }, { label: m.pendingLbl, value: PENDING_VALUE }] };
    case 'paidAmount':
      return { q: m.askPaidAmount, choices: [] };
    case 'payDate':
      return d.pay.askWhen ? { q: m.askPayDateWhen, choices: [] } : { q: m.askPayDate, choices: [], yesNo: true };
    case 'amount':
      return { q: m.askAmount, choices: [] };
    case 'unloggedRate':
      return { q: m.askUnloggedRate(datesLabel(unloggedOf(d, ctx), ctx.lang, ctx.today)), choices: [] };
    default:
      return { q: d.pay.skips ? m.askForDatesAgain : m.askForDates, choices: [] };
  }
}

function ivrKeys(text: string, choices: Choice[], yesNo: boolean | undefined, ctx: Ctx, field?: Field): string {
  if (ctx.channel !== 'ivr') return text;
  const m = M[ctx.lang];
  if (field === 'dates' || field === 'forDates' || (field === 'payDate' && !yesNo)) return `${text} ${m.ivrDigits.date}`;
  if (field === 'rate' || field === 'amount' || field === 'paidAmount' || field === 'unloggedRate') return `${text} ${m.ivrDigits.amount}`;
  if (choices.length) return `${text} ${choices.map((c, i) => m.press(c.label, i + 1)).join(', ')}.`;
  if (yesNo) return `${text} ${m.press(YN[ctx.lang][0], 1)}, ${m.press(YN[ctx.lang][1], 2)}.`;
  return text;
}

// Reads an unusual amount back: "मैंने ₹18 सुना। ₹18 या ₹1,800?" The worker picks, confirms or says it again.
function checkAmount(d: Draft, field: AmountField, value: number, ctx: Ctx, stack: Draft[], prefix = ''): TurnResult {
  const [lo, hi] = PLAUSIBLE[field];
  const alt = value < lo && value * 100 >= lo && value * 100 <= hi ? value * 100 : null;
  const choices: Choice[] = [{ label: money(value), value: String(value) }, ...(alt ? [{ label: money(alt), value: String(alt) }] : [])];
  const text = ivrKeys(`${prefix ? `${prefix} ` : ''}${M[ctx.lang].checkAmount(money(value), alt ? money(alt) : null)}`, alt ? choices : [], !alt, ctx);
  return { session: { draft: d, awaiting: { field, check: value }, stack }, type: 'ask', text, choices: alt ? choices : [], yesNo: !alt, field };
}

function ask(d: Draft, field: Field, ctx: Ctx, stack: Draft[], prefix = '', example = false): TurnResult {
  const { q, choices, yesNo } = question(d, field, ctx);
  const ex = example ? ` (${M[ctx.lang].example[field]})` : '';
  const text = ivrKeys(`${prefix ? `${prefix} ` : ''}${q}${ex}`, choices, yesNo, ctx, field);
  return { session: { draft: d, awaiting: { field }, stack }, type: 'ask', text, choices, yesNo, field };
}

function offer(d: Draft, field: Field, ctx: Ctx, stack: Draft[]): TurnResult {
  const text = ivrKeys(M[ctx.lang].needed, [], true, ctx);
  return { session: { draft: d, awaiting: { offer: 'cancel', field }, stack }, type: 'ask', text, yesNo: true, field };
}
function buildSummary(d: Draft, ctx: Ctx): { cards: SummaryCard[]; sentence: string } {
  const { lang, today } = ctx;
  const m = M[lang];
  if (d.mode === 'work') {
    const w = d.work;
    const name = refName(w.employer, ctx);
    const earn = earnOf(w);
    const got = w.paid === 'received' ? w.paidAmount ?? 0 : 0;
    const left = Math.max(0, earn - got);
    const dl = datesLabel(w.dates!, lang, today);
    const lines: [string, string][] = [
      [LBL.employer[lang], name + (w.employer?.id ? '' : ` (${m.newEmp})`)],
      [LBL.dates[lang], dl],
      [LBL.days[lang], String(w.dates!.length)],
      [LBL.rate[lang], money(w.rate!)],
      [LBL.earn[lang], money(earn)],
    ];
    lines.push([LBL.got[lang], money(got)]);
    lines.push([LBL.left[lang], money(left)]);
    const sentence = `${m.work(name, dl, w.dates!.length, money(w.rate!), money(earn))} ${m.workPaid(got ? money(got) : null, got && left ? money(left) : null)}`;
    return { cards: [{ kind: 'work', title: LBL.workTitle[lang], isNew: !w.employer?.id, lines, amount: earn }], sentence };
  }
  const x = d.pay;
  const name = refName(x.employer, ctx);
  const fl = x.forDates?.length ? datesLabel(x.forDates, lang, today) : null;
  const lines: [string, string][] = [
    [LBL.amount[lang], money(x.amount!)],
    [LBL.employer[lang], name + (x.employer?.id ? '' : ` (${m.newEmp})`)],
    [LBL.payDate[lang], dateLabel(x.payDate!, lang, today)],
    [LBL.forDates[lang], fl ?? ''],
  ];
  const unl = unloggedOf(d, ctx);
  const ul = datesLabel(unl, lang, today);
  if (unl.length && x.skipNew) lines.push([LBL.unlogged[lang], ul]);
  if (x.method) lines.push([LBL.method[lang], METHOD[x.method][lang]]);
  const cards: SummaryCard[] = [{ kind: 'payment', title: LBL.payTitle[lang], isNew: !x.employer?.id, lines, amount: x.amount! }];
  let extra = '';
  if (unl.length && x.newRate != null) {
    cards.push({ kind: 'work', title: LBL.newWorkTitle[lang], isNew: false, amount: x.newRate * unl.length, lines: [
      [LBL.dates[lang], ul], [LBL.days[lang], String(unl.length)], [LBL.rate[lang], money(x.newRate)], [LBL.earn[lang], money(x.newRate * unl.length)],
    ] });
    extra = ` ${m.payNewWork(ul, money(x.newRate))}`;
  } else if (unl.length) extra = ` ${m.payUnlinked(ul)}`;
  return { cards, sentence: `${m.pay(name, dateLabel(x.payDate!, lang, today), money(x.amount!), fl)}${extra}` };
}

// Drops work dates already saved for this employer (one workday = one date + one employer) and says so.
function dropDuplicates(d: Draft, ctx: Ctx): { draft?: Draft; note: string; result?: TurnResult } {
  const w = d.work;
  const id = w.employer?.id;
  if (d.mode !== 'work' || !id || !w.dates?.length) return { draft: d, note: '' };
  const dup = w.dates.filter((x) => findWorkday(ctx.records, id, x));
  if (!dup.length) return { draft: d, note: '' };
  const m = M[ctx.lang];
  const name = refName(w.employer, ctx);
  const { days } = allocate(ctx.records.filter((r) => r.employerId === id));
  const detail = dup.map((x) => {
    const row = days.find((r) => r.record.date === x)!;
    return `${dateLabel(x, ctx.lang, ctx.today)}: ${money(row.wage)}, ${STATUS_LABEL[row.status][ctx.lang]}`;
  }).join('; ');
  const note = `${m.alreadyLogged(name, datesLabel(dup, ctx.lang, ctx.today))} (${detail})`;
  const rest = w.dates.filter((x) => !dup.includes(x));
  if (rest.length) {
    const n = clone(d);
    n.work.dates = rest;
    n.work.count = undefined;
    return { draft: n, note };
  }
  // Every day is already logged. Money mentioned with it is still a payment for those days.
  if (w.paid === 'received' && w.paidAmount) {
    const pay: PayD = { employer: w.employer, payDate: w.dates[w.dates.length - 1], amount: w.paidAmount, forDates: [...w.dates] };
    return { draft: { mode: 'payment', work: {}, pay }, note };
  }
  return { note, result: { session: {}, type: 'answer', text: note } };
}

function proceed(src: Draft, ctx: Ctx, stack: Draft[], prefix = ''): TurnResult {
  const dd = dropDuplicates(src, ctx);
  if (dd.result) return { ...dd.result, text: `${prefix ? `${prefix} ` : ''}${dd.result.text}` };
  let d = dd.draft!;
  const pre = [prefix, dd.note].filter(Boolean).join(' ');
  const odd = implausible(d);
  if (odd) {
    d = clone(d);
    setAmount(d, odd.field, undefined);
    return checkAmount(d, odd.field, odd.value, ctx, stack, pre);
  }
  const miss = nextMissing(d, ctx);
  if (miss) return ask(d, miss, ctx, stack, pre);
  const { cards, sentence } = buildSummary(d, ctx);
  const m = M[ctx.lang];
  return {
    session: { draft: d, awaiting: { confirm: true }, stack },
    type: 'confirm',
    text: `${pre ? `${pre} ` : ''}${sentence} ${ctx.channel === 'ivr' ? m.confirmIvr : m.confirmApp}`,
    summary: cards,
  };
}
// Same payment (employer, date, amount, work dates) saved moments ago: a repeated sentence or a recognition restart.
function isRepeatPayment(p: KhataRecord, ctx: Ctx): boolean {
  const key = (r: KhataRecord) => [r.employerId, r.date, r.amount, [...(r.forDates ?? [])].sort().join(',')].join('|');
  const now = Date.now();
  return ctx.records.some((r) => r.kind === 'payment' && key(r) === key(p) && now - Date.parse(r.createdAt) < DUP_WINDOW_MS);
}

function commit(d: Draft, ctx: Ctx): TurnResult {
  const now = new Date().toISOString();
  const { lang, today } = ctx;
  const m = M[lang];
  const newEmployers: Employer[] = [];
  const idFor = (ref: EmployerRef): string => {
    if (ref.id) return ref.id;
    const e: Employer = { id: uid(), workerId: ctx.workerId, name: ref.name, aliases: [ref.name] };
    newEmployers.push(e);
    return e.id;
  };
  const base = { workerId: ctx.workerId, source: ctx.channel, createdAt: now } as const;
  const records: KhataRecord[] = [];
  const addWork = (employerId: string, dates: string[], rate: number) => {
    for (const date of dates) {
      records.push({ ...base, id: uid(), kind: 'work', employerId, date, amount: rate, work: { arrangement: 'daily', quantity: 1, rate } });
    }
  };
  // Allocation is decided now, against what exists now (including work saved in this same turn), and stored.
  const addPayment = (p: Pick<KhataRecord, 'employerId' | 'date' | 'amount' | 'forDates' | 'method'>): boolean => {
    const rec: KhataRecord = { ...base, id: uid(), kind: 'payment', ...p };
    if (isRepeatPayment(rec, ctx)) return false;
    records.push({ ...rec, ...allocatePayment(rec, [...ctx.records, ...records], now) });
    return true;
  };
  let empId: string;
  if (d.mode === 'work') {
    const w = d.work;
    empId = idFor(w.employer!);
    addWork(empId, w.dates!, w.rate!);
    if (w.paid === 'received' && w.paidAmount) addPayment({ employerId: empId, date: w.dates![w.dates!.length - 1], amount: w.paidAmount, forDates: [...w.dates!] });
  } else {
    const x = d.pay;
    const unl = unloggedOf(d, ctx);
    empId = idFor(x.employer!);
    if (x.newRate != null && unl.length) addWork(empId, unl, x.newRate);
    if (!addPayment({ employerId: empId, date: x.payDate!, amount: x.amount!, forDates: [...x.forDates!], method: x.method })) {
      return { session: {}, type: 'answer', text: m.dupPayment };
    }
  }
  const all = [...ctx.employers, ...newEmployers];
  const s = summarize([...ctx.records, ...records].filter((r) => r.employerId === empId));
  const ename = empName(all.find((e) => e.id === empId), lang);
  const shown = s.pendingDates.slice(0, 4);
  const more = s.pendingDates.length > shown.length ? m.moreDays(s.pendingDates.length - shown.length) : '';
  const text = `${m.saved} ${m.balanceAfter(ename, s.pending ? money(s.pending) : null, datesLabel(shown, lang, today) + more, s.extra ? money(s.extra) : null)}`;
  return { session: {}, type: 'saved', text, save: { records, employers: newEmployers } };
}
function reprompt(session: Session, ctx: Ctx, prefix = ''): TurnResult {
  const d = session.draft!;
  const aw = session.awaiting!;
  const stack = session.stack ?? [];
  if (aw.offer === 'cancel') {
    const o = offer(d, aw.field!, ctx, stack);
    return { ...o, text: `${prefix} ${o.text}`.trim() };
  }
  if (aw.changing) return { session, type: 'ask', text: `${prefix} ${M[ctx.lang].changeWhat}`.trim() };
  if (aw.field) return ask(d, aw.field, ctx, stack, prefix, !!prefix && prefix !== M[ctx.lang].back);
  return proceed(d, ctx, stack, prefix);
}
function midFlow(session: Session, input: string, parsed: Parsed, ctx: Ctx): TurnResult {
  let p = parsed;
  const m = M[ctx.lang];
  const d = session.draft!;
  const aw = session.awaiting!;
  const stack = session.stack ?? [];
  const raw = `${input.toLowerCase()} ${p.text}`;
  const expectsYesNo = !!(aw.confirm || aw.offer || aw.check != null || (aw.field === 'payDate' && !d.pay.askWhen));
  if (expectsYesNo && heardYes(p)) p = { ...p, yes: true };
  if (CANCEL.test(raw)) return { session: {}, type: 'cancel', text: m.cancelled };
  if (REPEAT.test(raw)) return reprompt(session, ctx);
  if (BACK.test(raw)) {
    if (!stack.length) return reprompt(session, ctx, m.back);
    const prev = stack[stack.length - 1];
    const f = nextMissing(prev, ctx);
    return f ? ask(prev, f, ctx, stack.slice(0, -1), m.back) : proceed(prev, ctx, stack.slice(0, -1), m.back);
  }
  if (aw.offer === 'cancel') {
    if (p.yes && !p.no) return { session: {}, type: 'cancel', text: m.cancelled };
    return ask(d, aw.field!, ctx, stack);
  }
  if (aw.check != null && isAmountField(aw.field)) {
    const said = pickAmount(p, true);
    const [lo, hi] = PLAUSIBLE[aw.field];
    const twoOptions = aw.check < lo && aw.check * 100 >= lo && aw.check * 100 <= hi;
    const plainYes = p.yes && !p.no && !amountsIn(p).length;
    // "हाँ" to "₹18 या ₹1,800?" doesn't say which one: ask again.
    if (plainYes && twoOptions) return checkAmount(d, aw.field, aw.check, ctx, stack, m.retry);
    // "हाँ", or the same amount again, or tapping it: the unusual amount is what they meant.
    if (plainYes || said === aw.check) {
      const n = clone(d);
      setAmount(n, aw.field, aw.check);
      n.okAmounts = [...(n.okAmounts ?? []), aw.check];
      return proceed(n, ctx, [...stack, d]);
    }
    if (!isMoney(said)) return ask(d, aw.field, ctx, stack);
  }
  if (aw.confirm) {
    const hasInfo = !!(p.work || p.pays.length || p.dateGroups.length || p.employer || amountsIn(p).some((n) => n > 2) || saysPending(p));
    // Only a plain "yes" saves. "हाँ, लेकिन 900" is a correction and is confirmed again.
    if (!hasInfo) {
      if (p.yes && !p.no) return aw.changing ? proceed(d, ctx, stack) : commit(d, ctx);
      if (p.no || aw.changing) return { session: { draft: d, awaiting: { confirm: true, changing: true }, stack }, type: 'ask', text: m.changeWhat };
      return reprompt(session, ctx, m.retry);
    }
    return proceed(correct(d, input, p, ctx), ctx, stack);
  }
  const field = aw.field!;
  if (SKIP.test(raw)) {
    const n = clone(d);
    if (field === 'paid' || field === 'paidAmount') {
      n.work.paid = 'pending';
      n.work.paidAmount = undefined;
      return proceed(n, ctx, [...stack, d]);
    }
    if (field === 'unloggedRate') {
      n.pay.skipNew = true;
      return proceed(n, ctx, [...stack, d]);
    }
    // Every payment needs its work dates: ask once more with examples, then offer to cancel.
    if (field === 'forDates' && !d.pay.skips) {
      n.pay.skips = 1;
      return ask(n, 'forDates', ctx, stack);
    }
    return offer(d, field, ctx, stack);
  }
  const n = clone(d);
  if (fill(n, field, input, p, ctx)) return proceed(n, ctx, [...stack, d]);
  if (p.isQuery && !amountsIn(p).length) {
    const ans = answerQuery(p, { lang: ctx.lang, employers: ctx.employers, records: ctx.records, today: ctx.today });
    return ask(d, field, ctx, stack, ans);
  }
  return ask(d, field, ctx, stack, m.retry, true);
}
function fresh(input: string, p: Parsed, ctx: Ctx): TurnResult {
  const m = M[ctx.lang];
  if (p.isQuery && !p.pays.some((x) => x.amount && !x.inferred)) {
    return { session: {}, type: 'answer', text: answerQuery(p, { lang: ctx.lang, employers: ctx.employers, records: ctx.records, today: ctx.today }) };
  }
  const d = fromParsed(input, p, ctx);
  if (d === 'unsupported') return { session: {}, type: 'unknown', text: m.unsupported };
  if (!d) return { session: {}, type: 'unknown', text: m.notUnderstood };
  return proceed(d, ctx, []);
}

export function handleTurn(session: Session, raw: string, ctx: TurnContext): TurnResult {
  const c: Ctx = { ...ctx, today: ctx.today ?? new Date() };
  const aw = session.awaiting;
  const input = aw?.field && isAmountField(aw.field) && !aw.confirm ? amountContext(raw) : raw;
  const p = parseUtterance(input, ctx.employers, ctx.lang, c.today);
  // "31 फरवरी" or a day still to come: say so and ask again, keeping what was said before.
  if (p.badDate) {
    if (session.draft && session.awaiting) return reprompt(session, c, M[c.lang].badDate);
    return { session: {}, type: 'unknown', text: M[c.lang].badDate };
  }
  if (session.draft && session.awaiting) return midFlow(session, input, p, c);
  return fresh(input, p, c);
}
