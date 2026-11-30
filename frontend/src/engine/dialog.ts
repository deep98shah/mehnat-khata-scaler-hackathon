import type { Employer, KhataRecord, L10n, Lang, Method } from '../types';
import { summarize } from '../data/ledger';
import { dateLabel, datesLabel, empName, money } from './format';
import { M, type AskField } from './messages';
import { addDays, iso, matchKnownEmployer, parseUtterance, type EmployerRef, type Parsed } from './parser';
import { answerQuery, BAL } from './query';
import * as Lx from './lexicon';
import { isNum } from './normalize';

// Conversation state machine for the two daily-wage intents: "I worked" and "I got paid" (plus questions).
export type Field = AskField;
export interface WorkD { employer?: EmployerRef; dates?: string[]; count?: number; rate?: number; paid?: 'received' | 'pending'; paidAmount?: number; fromPayment?: boolean }
export interface PayD { employer?: EmployerRef; payDate?: string; askWhen?: boolean; amount?: number; forDates?: string[]; method?: Method }
export interface Draft { mode: 'work' | 'payment'; work: WorkD; pay: PayD }
export interface Awaiting { field?: Field; confirm?: boolean; changing?: boolean; offer?: 'cancel' | 'unlinked' | 'addWork' }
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
  unlinked: T('किसी तारीख से नहीं जुड़े', 'કોઈ તારીખ સાથે નહીં', 'Not linked to a date'),
  unlogged: T('काम दर्ज नहीं', 'કામ નોંધાયું નથી', 'Work not logged'),
  method: T('कैसे मिला', 'કેવી રીતે', 'Method'),
  workTitle: T('काम', 'કામ', 'Work'),
  payTitle: T('पैसे मिले', 'પૈસા મળ્યા', 'Payment received'),
};
const MONEY_WORD = T('पैसे', 'પૈસા', 'money');
const YN: Record<Lang, [string, string]> = { hi: ['हाँ', 'नहीं'], gu: ['હા', 'ના'], en: ['yes', 'no'] };
const METHOD: Record<Method, L10n> = { cash: T('नकद', 'રોકડા', 'Cash'), upi: T('UPI/ऑनलाइन', 'UPI/ઓનલાઇન', 'UPI/Online'), bank: T('बैंक', 'બેંક', 'Bank') };
export const RECEIVED_VALUE = '__received__';
export const PENDING_VALUE = '__pending__';

export const toSpeech = (text: string, lang: Lang) =>
  text
    .replace(/₹\s?([\d,.]+)/g, (_m, n) => `${n} ${({ hi: 'रुपये', gu: 'રૂપિયા', en: 'rupees' } as L10n)[lang]}`)
    .replace(/ – /g, ({ hi: ' से ', gu: ' થી ', en: ' to ' } as L10n)[lang])
    .replace(/\//g, ' ');

const uid = () => (typeof globalThis.crypto?.randomUUID === 'function' && globalThis.isSecureContext !== false ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`);
const clone = (d: Draft): Draft => ({ mode: d.mode, work: { ...d.work, dates: d.work.dates && [...d.work.dates] }, pay: { ...d.pay, forDates: d.pay.forDates && [...d.pay.forDates] } });
const refName = (ref: EmployerRef | undefined, ctx: Ctx) => (ref?.id ? empName(ctx.employers.find((e) => e.id === ref.id), ctx.lang) : ref?.name ?? '');
const earnOf = (w: WorkD) => (w.rate ?? 0) * (w.dates?.length ?? 0);
const has = (p: Parsed, s: Set<string>) => p.tokens.some((t) => s.has(t));
const amountsIn = (p: Parsed) => p.numbers.filter((n) => n > 0);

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

function nextMissing(d: Draft): Field | undefined {
  if (d.mode === 'work') {
    const w = d.work;
    if (!w.employer) return 'employer';
    if (!w.dates?.length) return 'dates';
    if (w.rate == null) return 'rate';
    if (w.fromPayment) return undefined;
    if (!w.paid) return 'paid';
    if (w.paid === 'received' && w.paidAmount == null) return 'paidAmount';
    return undefined;
  }
  const x = d.pay;
  if (!x.employer) return 'employer';
  if (!x.payDate) return 'payDate';
  if (x.amount == null) return 'amount';
  if (!x.forDates) return 'forDates';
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
    const r = p.work?.rate ?? p.pays[0]?.amount ?? amountsIn(p)[0];
    if (r == null || r <= 0) return false;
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
      const a = p.pays[0]?.amount ?? amountsIn(p)[0];
      if (a) w.paidAmount = a;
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
    const a = p.pays[0]?.amount ?? amountsIn(p)[0];
    if (!a) return false;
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
    const a = p.pays[0]?.amount ?? amountsIn(p)[0];
    if (!a) return false;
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
    const payAmt = p.pays.find((x) => x.amount != null)?.amount;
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
  const a = p.pays.find((y) => y.amount != null)?.amount ?? bare[0];
  if (a) x.amount = a;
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
    default:
      return { q: m.askForDates, choices: [] };
  }
}

function ivrKeys(text: string, choices: Choice[], yesNo: boolean | undefined, ctx: Ctx, field?: Field): string {
  if (ctx.channel !== 'ivr') return text;
  const m = M[ctx.lang];
  if (field === 'dates' || field === 'forDates' || (field === 'payDate' && !yesNo)) return `${text} ${m.ivrDigits.date}`;
  if (field === 'rate' || field === 'amount' || field === 'paidAmount') return `${text} ${m.ivrDigits.amount}`;
  if (choices.length) return `${text} ${choices.map((c, i) => m.press(c.label, i + 1)).join(', ')}.`;
  if (yesNo) return `${text} ${m.press(YN[ctx.lang][0], 1)}, ${m.press(YN[ctx.lang][1], 2)}.`;
  return text;
}

function ask(d: Draft, field: Field, ctx: Ctx, stack: Draft[], prefix = '', example = false): TurnResult {
  const { q, choices, yesNo } = question(d, field, ctx);
  const ex = example ? ` (${M[ctx.lang].example[field]})` : '';
  const text = ivrKeys(`${prefix ? `${prefix} ` : ''}${q}${ex}`, choices, yesNo, ctx, field);
  return { session: { draft: d, awaiting: { field }, stack }, type: 'ask', text, choices, yesNo, field };
}

function offer(d: Draft, kind: 'cancel' | 'unlinked', field: Field, ctx: Ctx, stack: Draft[]): TurnResult {
  const m = M[ctx.lang];
  const text = ivrKeys(kind === 'cancel' ? m.needed : m.unlinkedOffer, [], true, ctx);
  return { session: { draft: d, awaiting: { offer: kind, field }, stack }, type: 'ask', text, yesNo: true, field };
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
    if (!w.fromPayment) {
      lines.push([LBL.got[lang], money(got)]);
      lines.push([LBL.left[lang], money(left)]);
    }
    const sentence = `${m.work(name, dl, w.dates!.length, money(w.rate!), money(earn))} ${m.workPaid(got ? money(got) : null, got && left ? money(left) : null, w.fromPayment)}`;
    return { cards: [{ kind: 'work', title: LBL.workTitle[lang], isNew: !w.employer?.id, lines, amount: earn }], sentence };
  }
  const x = d.pay;
  const name = refName(x.employer, ctx);
  const fl = x.forDates?.length ? datesLabel(x.forDates, lang, today) : null;
  const lines: [string, string][] = [
    [LBL.amount[lang], money(x.amount!)],
    [LBL.employer[lang], name + (x.employer?.id ? '' : ` (${m.newEmp})`)],
    [LBL.payDate[lang], dateLabel(x.payDate!, lang, today)],
    [LBL.forDates[lang], fl ?? LBL.unlinked[lang]],
  ];
  const unl = unloggedOf(d, ctx);
  if (unl.length) lines.push([LBL.unlogged[lang], datesLabel(unl, lang, today)]);
  if (x.method) lines.push([LBL.method[lang], METHOD[x.method][lang]]);
  return {
    cards: [{ kind: 'payment', title: LBL.payTitle[lang], isNew: !x.employer?.id, lines, amount: x.amount! }],
    sentence: m.pay(name, dateLabel(x.payDate!, lang, today), money(x.amount!), fl),
  };
}

function proceed(d: Draft, ctx: Ctx, stack: Draft[], prefix = ''): TurnResult {
  const miss = nextMissing(d);
  if (miss) return ask(d, miss, ctx, stack, prefix);
  const { cards, sentence } = buildSummary(d, ctx);
  const m = M[ctx.lang];
  return {
    session: { draft: d, awaiting: { confirm: true }, stack },
    type: 'confirm',
    text: `${prefix ? `${prefix} ` : ''}${sentence} ${ctx.channel === 'ivr' ? m.confirmIvr : m.confirmApp}`,
    summary: cards,
  };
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
  let empId: string;
  if (d.mode === 'work') {
    const w = d.work;
    empId = idFor(w.employer!);
    for (const date of w.dates!) {
      records.push({ ...base, id: uid(), kind: 'work', employerId: empId, date, amount: w.rate!, work: { arrangement: 'daily', quantity: 1, rate: w.rate! } });
    }
    if (w.paid === 'received' && w.paidAmount) {
      records.push({ ...base, id: uid(), kind: 'payment', employerId: empId, date: w.dates![w.dates!.length - 1], amount: w.paidAmount, forDates: [...w.dates!] });
    }
  } else {
    const x = d.pay;
    empId = idFor(x.employer!);
    records.push({ ...base, id: uid(), kind: 'payment', employerId: empId, date: x.payDate!, amount: x.amount!, forDates: x.forDates ?? [], method: x.method });
  }
  const all = [...ctx.employers, ...newEmployers];
  const s = summarize([...ctx.records, ...records].filter((r) => r.employerId === empId));
  const ename = empName(all.find((e) => e.id === empId), lang);
  let text = `${m.saved} ${m.balanceAfter(ename, s.pending ? money(s.pending) : null, datesLabel(s.pendingDates.slice(-4), lang, today), s.extra ? money(s.extra) : null)}`;
  const save = { records, employers: newEmployers };
  const unl = d.mode === 'payment' ? unloggedOf({ ...d, pay: { ...d.pay, employer: { id: empId, name: ename } } }, ctx) : [];
  if (unl.length) {
    text = ivrKeys(`${text} ${m.unloggedNote(datesLabel(unl, lang, today))}`, [], true, ctx);
    const next: Draft = { mode: 'work', work: { employer: { id: empId, name: ename }, dates: unl, fromPayment: true }, pay: {} };
    return { session: { draft: next, awaiting: { offer: 'addWork' }, stack: [] }, type: 'saved', text, save, yesNo: true };
  }
  return { session: {}, type: 'saved', text, save };
}

function reprompt(session: Session, ctx: Ctx, prefix = ''): TurnResult {
  const d = session.draft!;
  const aw = session.awaiting!;
  const stack = session.stack ?? [];
  if (aw.offer === 'cancel' || aw.offer === 'unlinked') return { ...offer(d, aw.offer, aw.field!, ctx, stack), text: `${prefix} ${offer(d, aw.offer, aw.field!, ctx, stack).text}`.trim() };
  if (aw.offer === 'addWork') return { session, type: 'ask', yesNo: true, text: `${prefix} ${ivrKeys(M[ctx.lang].unloggedNote(datesLabel(d.work.dates!, ctx.lang, ctx.today)), [], true, ctx)}`.trim() };
  if (aw.changing) return { session, type: 'ask', text: `${prefix} ${M[ctx.lang].changeWhat}`.trim() };
  if (aw.field) return ask(d, aw.field, ctx, stack, prefix, !!prefix && prefix !== M[ctx.lang].back);
  return proceed(d, ctx, stack, prefix);
}

function midFlow(session: Session, input: string, p: Parsed, ctx: Ctx): TurnResult {
  const m = M[ctx.lang];
  const d = session.draft!;
  const aw = session.awaiting!;
  const stack = session.stack ?? [];
  const raw = `${input.toLowerCase()} ${p.text}`;
  if (aw.offer === 'addWork') {
    if (p.yes && !p.no) return proceed(d, ctx, []);
    if (p.no) return { session: {}, type: 'answer', text: m.noThanks };
    return fresh(input, p, ctx);
  }
  if (CANCEL.test(raw)) return { session: {}, type: 'cancel', text: m.cancelled };
  if (REPEAT.test(raw)) return reprompt(session, ctx);
  if (BACK.test(raw)) {
    if (!stack.length) return reprompt(session, ctx, m.back);
    const prev = stack[stack.length - 1];
    const f = nextMissing(prev);
    return f ? ask(prev, f, ctx, stack.slice(0, -1), m.back) : proceed(prev, ctx, stack.slice(0, -1), m.back);
  }
  if (aw.offer === 'cancel') {
    if (p.yes && !p.no) return { session: {}, type: 'cancel', text: m.cancelled };
    return ask(d, aw.field!, ctx, stack);
  }
  if (aw.offer === 'unlinked') {
    if (p.yes && !p.no) {
      const n = clone(d);
      n.pay.forDates = [];
      return proceed(n, ctx, [...stack, d]);
    }
    return ask(d, 'forDates', ctx, stack);
  }
  if (aw.confirm) {
    const hasInfo = !!(p.work || p.pays.length || p.dateGroups.length || p.employer || amountsIn(p).some((n) => n > 2) || saysPending(p));
    if (p.yes && !p.no) return commit(d, ctx);
    if (!hasInfo) {
      if (p.no || aw.changing) return { session: { draft: d, awaiting: { confirm: true, changing: true }, stack }, type: 'ask', text: m.changeWhat };
      return reprompt(session, ctx, m.retry);
    }
    return proceed(correct(d, input, p, ctx), ctx, stack);
  }
  const field = aw.field!;
  if (SKIP.test(raw)) {
    if (field === 'paid' || field === 'paidAmount') {
      const n = clone(d);
      n.work.paid = 'pending';
      n.work.paidAmount = undefined;
      return proceed(n, ctx, [...stack, d]);
    }
    return offer(d, field === 'forDates' ? 'unlinked' : 'cancel', field, ctx, stack);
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

export function handleTurn(session: Session, input: string, ctx: TurnContext): TurnResult {
  const c: Ctx = { ...ctx, today: ctx.today ?? new Date() };
  const p = parseUtterance(input, ctx.employers, ctx.lang, c.today);
  if (session.draft && session.awaiting) return midFlow(session, input, p, c);
  return fresh(input, p, c);
}
