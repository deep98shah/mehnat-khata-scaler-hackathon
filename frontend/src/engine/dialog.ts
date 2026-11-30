import type { Employer, KhataRecord, L10n, Lang, RecordKind } from '../types';
import { round2, summarize } from '../data/ledger';
import { ARR_LABEL, dateLabel, empName, KIND_LABEL, METHOD_LABEL, money, perLabel, qtyLabel } from './format';
import { M } from './messages';
import { addDays, iso, matchKnownEmployer, parseUtterance, type EmployerRef, type Parsed, type PayDraft, type WorkDraft } from './parser';
import { answerQuery } from './query';
import * as Lx from './lexicon';
import { isNum } from './normalize';

// Conversation state machine: one entry point for every utterance (record, clarify, confirm, query).
export interface Draft {
  work?: WorkDraft;
  pays: PayDraft[];
}
export type Field = 'employer' | 'date' | 'quantity' | 'rate' | 'amount';
export interface Awaiting {
  confirm?: boolean;
  field?: Field;
  target?: 'work' | 'all' | number;
}
export interface Session {
  draft?: Draft;
  awaiting?: Awaiting;
}
export interface Choice {
  label: string;
  value: string;
}
export interface SummaryCard {
  kind: RecordKind;
  title: string;
  isNew: boolean;
  lines: [string, string][];
  amount: number;
}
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
  field?: Field;
  save?: { records: KhataRecord[]; employers: Employer[] };
}

export const NONE_VALUE = '__none__';
const NONE_WORDS = /(कोई नहीं|किसी से नहीं|नहीं पता|पता नहीं|none|no one|nobody|કોઈ નહીં|ખબર નથી)/i;

const LBL: Record<string, L10n> = {
  employer: { hi: 'मालिक/ठेकेदार', gu: 'માલિક/કોન્ટ્રાક્ટર', en: 'Employer' },
  date: { hi: 'तारीख', gu: 'તારીખ', en: 'Date' },
  type: { hi: 'काम', gu: 'કામ', en: 'Work type' },
  arr: { hi: 'मज़दूरी का तरीका', gu: 'મજૂરીની રીત', en: 'Pay basis' },
  qty: { hi: 'कितना काम', gu: 'કેટલું કામ', en: 'Worked' },
  rate: { hi: 'तय रेट', gu: 'નક્કી દર', en: 'Agreed rate' },
  earn: { hi: 'कमाई', gu: 'કમાણી', en: 'Earnings' },
  place: { hi: 'जगह', gu: 'જગ્યા', en: 'Location' },
  amount: { hi: 'राशि', gu: 'રકમ', en: 'Amount' },
  method: { hi: 'कैसे मिला', gu: 'કેવી રીતે', en: 'Method' },
};

export const toSpeech = (text: string, lang: Lang) =>
  text
    .replace(/₹\s?([\d,.]+)/g, (_m, n) => `${n} ${({ hi: 'रुपये', gu: 'રૂપિયા', en: 'rupees' } as L10n)[lang]}`)
    .replace(/\//g, ({ hi: ' प्रति ', gu: ' પ્રતિ ', en: ' per ' } as L10n)[lang]);

const uid = () => (typeof globalThis.crypto?.randomUUID === 'function' && globalThis.isSecureContext !== false ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`);

const refName = (ref: EmployerRef | undefined, ctx: TurnContext) =>
  ref?.id ? empName(ctx.employers.find((e) => e.id === ref.id), ctx.lang) : ref?.name ?? '';

const earnings = (w: WorkDraft) => round2((w.quantity ?? 0) * (w.rate ?? 0));

function nextMissing(d: Draft): Awaiting | undefined {
  if (d.work && !d.work.employer) return { field: 'employer', target: 'work' };
  for (let i = 0; i < d.pays.length; i++) if (d.pays[i].amount == null) return { field: 'amount', target: i };
  for (let i = 0; i < d.pays.length; i++) if (!d.pays[i].employer && !d.pays[i].noEmployer) return { field: 'employer', target: i };
  if ((d.work && !d.work.date) || d.pays.some((p) => !p.date)) return { field: 'date', target: 'all' };
  if (d.work && d.work.quantity == null) return { field: 'quantity', target: 'work' };
  if (d.work && d.work.rate == null) return { field: 'rate', target: 'work' };
  return undefined;
}

function fallbackName(tokens: string[]): string | undefined {
  const skip = new Set(['के', 'यहां', 'ने', 'से', 'जी', 'ને', 'ના', 'ત્યાં', 'પાસેથી', 'at', 'from', 'for', 'is', 'है', 'था', 'छे', 'છે', '|']);
  const words = tokens.filter((t) => !skip.has(t) && !Lx.STOP.has(t) && !Lx.CURRENCY.has(t) && !isNum(t) &&
    !Lx.PAY_WORDS.has(t) && !Lx.STRONG_WORK.has(t)).slice(0, 3);
  const joined = words.join(' ');
  return joined ? joined.replace(/\b[a-z]/g, (c) => c.toUpperCase()) : undefined;
}

function fill(d: Draft, aw: Awaiting, input: string, p: Parsed, ctx: TurnContext): boolean {
  const firstNum = p.numbers[0];
  if (aw.field === 'employer') {
    if (typeof aw.target === 'number' && (input === NONE_VALUE || NONE_WORDS.test(input))) {
      d.pays[aw.target].noEmployer = true;
      return true;
    }
    const known = matchKnownEmployer(p.text, ctx.employers);
    const name = known ? undefined : p.employer?.name ?? fallbackName(p.tokens);
    const ref: EmployerRef | undefined = known ? { id: known.id, name: known.name } : name ? { name } : undefined;
    if (!ref) return false;
    if (aw.target === 'work' && d.work) {
      d.work.employer = ref;
      d.pays.forEach((x) => !x.employer && !x.noEmployer && (x.employer = ref));
    } else if (typeof aw.target === 'number') d.pays[aw.target].employer = ref;
    return true;
  }
  if (aw.field === 'date') {
    if (!p.date) return false;
    if (d.work && !d.work.date) d.work.date = p.date;
    d.pays.forEach((x) => !x.date && (x.date = p.date));
    return true;
  }
  if (aw.field === 'quantity' && d.work) {
    const q = p.work?.qtyDefaulted ? firstNum : p.work?.quantity ?? firstNum;
    if (q == null || q <= 0) return false;
    if (p.work?.arrangement && !p.work.qtyDefaulted) d.work.arrangement = p.work.arrangement;
    d.work.arrangement = d.work.arrangement ?? 'daily';
    if (q === 0.5 && d.work.arrangement === 'daily') {
      d.work.arrangement = 'half_day';
      d.work.quantity = 1;
    } else d.work.quantity = q;
    if (p.work?.rate) d.work.rate = p.work.rate;
    if (d.work.total && d.work.rate == null) d.work.rate = round2(d.work.total / d.work.quantity);
    return true;
  }
  if (aw.field === 'rate' && d.work) {
    const r = p.work?.rate ?? (p.work?.total && d.work.quantity ? p.work.total / d.work.quantity : undefined) ?? p.pays[0]?.amount ?? firstNum;
    if (r == null || r <= 0) return false;
    d.work.rate = r;
    return true;
  }
  if (aw.field === 'amount' && typeof aw.target === 'number') {
    const a = p.pays[0]?.amount ?? firstNum;
    if (a == null || a <= 0) return false;
    d.pays[aw.target].amount = a;
    if (p.pays[0]?.method) d.pays[aw.target].method = p.pays[0].method;
    return true;
  }
  return false;
}

function correct(d: Draft, p: Parsed): Draft {
  const out: Draft = { work: d.work ? { ...d.work } : undefined, pays: d.pays.map((x) => ({ ...x })) };
  if (p.work) {
    out.work = out.work ?? {};
    const w = p.work;
    (['employer', 'arrangement', 'rate', 'workType', 'location', 'total'] as const).forEach((k) => {
      if (w[k] != null) (out.work as Record<string, unknown>)[k] = w[k];
    });
    if (w.quantity != null && !w.qtyDefaulted) out.work.quantity = w.quantity;
    if (w.total && out.work.quantity) out.work.rate = round2(w.total / out.work.quantity);
  }
  p.pays.forEach((np, i) => {
    if (np.inferred && out.work && !out.pays.length) {
      out.work.rate = np.amount;
      return;
    }
    if (out.pays[i]) {
      if (np.amount != null) out.pays[i].amount = np.amount;
      if (np.employer) out.pays[i].employer = np.employer;
      if (np.method) out.pays[i].method = np.method;
      if (!np.inferred) out.pays[i].kind = np.kind;
    } else if (!np.inferred) out.pays.push(np);
  });
  if (p.date) {
    if (out.work) out.work.date = p.date;
    out.pays.forEach((x) => (x.date = p.date));
  }
  if (p.employer && !p.work && !p.pays.length) {
    if (out.work) out.work.employer = p.employer;
    else out.pays.forEach((x) => (x.employer = p.employer));
  }
  return out;
}

function lastRate(ctx: TurnContext, w: WorkDraft): number | undefined {
  if (!w.employer?.id) return undefined;
  return ctx.records
    .filter((r) => r.kind === 'work' && r.employerId === w.employer?.id && r.work?.arrangement === (w.arrangement ?? 'daily'))
    .sort((a, b) => b.date.localeCompare(a.date))[0]?.work?.rate;
}

function ask(d: Draft, aw: Awaiting, ctx: TurnContext, prefix = ''): TurnResult {
  const { lang } = ctx;
  const m = M[lang];
  let q = '';
  let choices: Choice[] = [];
  const empChoices = ctx.employers.slice(0, 5).map((e) => ({ label: empName(e, lang), value: empName(e, lang) }));
  if (aw.field === 'employer') {
    if (aw.target === 'work') q = m.askEmployerWork;
    else {
      const pd = d.pays[aw.target as number];
      q = m.askEmployerPay(pd.kind, money(pd.amount ?? 0));
    }
    choices = typeof aw.target === 'number' ? [...empChoices, { label: m.none, value: NONE_VALUE }] : empChoices;
  } else if (aw.field === 'date') {
    q = m.askDate;
    const t = ctx.today ?? new Date();
    choices = [{ label: dateLabel(iso(t), lang, t), value: dateLabel(iso(t), lang, t) },
      { label: dateLabel(iso(addDays(t, -1)), lang, t), value: dateLabel(iso(addDays(t, -1)), lang, t) }];
  } else if (aw.field === 'quantity') {
    const arr = d.work?.arrangement ?? 'daily';
    q = m.askQty(d.work?.arrangement);
    if (arr === 'daily' || arr === 'half_day' || arr === 'shift') {
      choices = [1, 2, 3].map((n) => ({ label: qtyLabel(arr, n, lang), value: String(n) }));
    }
  }
  else if (aw.field === 'rate') {
    q = m.askRate(d.work?.arrangement ?? 'daily');
    const lr = d.work && lastRate(ctx, d.work);
    if (lr) choices = [{ label: `${money(lr)}${perLabel(d.work?.arrangement ?? 'daily', lang)}`, value: String(lr) }];
  } else if (aw.field === 'amount') q = m.askAmount(d.pays[aw.target as number].kind);
  if (ctx.channel === 'ivr' && choices.length) q += ` ${choices.map((c, i) => m.press(c.label, i + 1)).join(', ')}.`;
  return { session: { draft: d, awaiting: aw }, type: 'ask', text: `${prefix ? `${prefix} ` : ''}${q}`, choices, field: aw.field };
}

function buildSummary(d: Draft, ctx: TurnContext): { cards: SummaryCard[]; sentences: string[] } {
  const { lang } = ctx;
  const m = M[lang];
  const t = ctx.today ?? new Date();
  const cards: SummaryCard[] = [];
  const sentences: string[] = [];
  if (d.work) {
    const w = d.work;
    const arr = w.arrangement ?? 'daily';
    const name = refName(w.employer, ctx);
    const earn = earnings(w);
    const lines: [string, string][] = [
      [LBL.employer[lang], name + (w.employer?.id ? '' : ` (${m.newEmp})`)],
      [LBL.date[lang], dateLabel(w.date!, lang, t)],
      [LBL.arr[lang], ARR_LABEL[arr][lang]],
      [LBL.qty[lang], qtyLabel(arr, w.quantity!, lang)],
      [LBL.rate[lang], `${money(w.rate!)}${perLabel(arr, lang)}`],
      [LBL.earn[lang], money(earn)],
    ];
    if (w.workType) lines.splice(2, 0, [LBL.type[lang], w.workType]);
    if (w.location) lines.push([LBL.place[lang], w.location]);
    cards.push({ kind: 'work', title: KIND_LABEL.work[lang], isNew: !w.employer?.id, lines, amount: earn });
    sentences.push(m.work(name, dateLabel(w.date!, lang, t), qtyLabel(arr, w.quantity!, lang), `${money(w.rate!)}${perLabel(arr, lang)}`, money(earn)));
  }
  for (const pd of d.pays) {
    const name = pd.noEmployer ? m.none : refName(pd.employer, ctx);
    const lines: [string, string][] = [
      [LBL.amount[lang], money(pd.amount!)],
      [LBL.employer[lang], name + (pd.employer && !pd.employer.id ? ` (${m.newEmp})` : '')],
      [LBL.date[lang], dateLabel(pd.date!, lang, t)],
    ];
    if (pd.method) lines.push([LBL.method[lang], METHOD_LABEL[pd.method][lang]]);
    cards.push({ kind: pd.kind, title: KIND_LABEL[pd.kind][lang], isNew: !!pd.employer && !pd.employer.id, lines, amount: pd.amount! });
    sentences.push(m.pay(pd.kind, name, dateLabel(pd.date!, lang, t), money(pd.amount!)));
  }
  return { cards, sentences };
}

function proceed(d: Draft, ctx: TurnContext, prefix = ''): TurnResult {
  const miss = nextMissing(d);
  if (miss) return ask(d, miss, ctx, prefix);
  const { cards, sentences } = buildSummary(d, ctx);
  const m = M[ctx.lang];
  return {
    session: { draft: d, awaiting: { confirm: true } },
    type: 'confirm',
    text: `${sentences.join(' ')} ${ctx.channel === 'ivr' ? m.confirmIvr : m.confirmApp}`,
    summary: cards,
  };
}

function commit(d: Draft, ctx: TurnContext): TurnResult {
  const now = new Date().toISOString();
  const newEmployers: Employer[] = [];
  const idFor = (ref?: EmployerRef): string | null => {
    if (!ref) return null;
    if (ref.id) return ref.id;
    const existing = newEmployers.find((e) => e.name.toLowerCase() === ref.name.toLowerCase());
    if (existing) return existing.id;
    const e: Employer = { id: uid(), workerId: ctx.workerId, name: ref.name, aliases: [ref.name] };
    newEmployers.push(e);
    return e.id;
  };
  const base = { workerId: ctx.workerId, source: ctx.channel, createdAt: now } as const;
  const records: KhataRecord[] = [];
  if (d.work) {
    const w = d.work;
    records.push({ ...base, id: uid(), kind: 'work', employerId: idFor(w.employer), date: w.date!, amount: earnings(w),
      work: { arrangement: w.arrangement ?? 'daily', quantity: w.quantity!, rate: w.rate!, workType: w.workType, location: w.location } });
  }
  for (const pd of d.pays) {
    records.push({ ...base, id: uid(), kind: pd.kind, employerId: pd.noEmployer ? null : idFor(pd.employer), date: pd.date!,
      amount: pd.amount!, method: pd.method });
  }
  const m = M[ctx.lang];
  const empId = records.find((r) => r.employerId)?.employerId;
  let text = m.saved;
  if (empId) {
    const all = [...ctx.employers, ...newEmployers];
    const s = summarize([...ctx.records, ...records].filter((r) => r.employerId === empId));
    text += ` ${m.balanceAfter(empName(all.find((e) => e.id === empId), ctx.lang), s.outstanding ? money(s.outstanding) : null, s.credit ? money(s.credit) : null)}`;
  }
  return { session: {}, type: 'saved', text, save: { records, employers: newEmployers } };
}

export function handleTurn(session: Session, input: string, ctx: TurnContext): TurnResult {
  const today = ctx.today ?? new Date();
  const c = { ...ctx, today };
  const m = M[ctx.lang];
  const p = parseUtterance(input, ctx.employers, ctx.lang, today);
  const aw = session.awaiting;

  if (aw?.confirm && session.draft) {
    const hasInfo = !!(p.work || p.pays.length || p.date || p.employer || p.numbers.some((n) => n > 2));
    if (p.yes && !p.no) return commit(session.draft, c);
    if (p.no && !hasInfo) return { session: {}, type: 'cancel', text: m.cancelled };
    if (!hasInfo) return { ...proceed(session.draft, c), text: `${m.retry} ${ctx.channel === 'ivr' ? m.confirmIvr : m.confirmApp}` };
    return proceed(correct(session.draft, p), c);
  }

  if (aw?.field && session.draft) {
    const d: Draft = { work: session.draft.work ? { ...session.draft.work } : undefined, pays: session.draft.pays.map((x) => ({ ...x })) };
    if (!fill(d, aw, input, p, c)) return ask(d, aw, c, m.retry);
    if (p.date) {
      if (d.work && !d.work.date) d.work.date = p.date;
      d.pays.forEach((x) => !x.date && (x.date = p.date));
    }
    return proceed(d, c);
  }

  if (p.isQuery && !p.pays.some((x) => x.amount && !x.inferred)) {
    return { session: {}, type: 'answer', text: answerQuery(p, { lang: ctx.lang, employers: ctx.employers, records: ctx.records, today }) };
  }
  if (!p.work && !p.pays.length) return { session: {}, type: 'unknown', text: m.notUnderstood };
  return proceed({ work: p.work, pays: p.pays }, c);
}
