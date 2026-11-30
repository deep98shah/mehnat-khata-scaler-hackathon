import type { Employer, KhataRecord, Lang } from '../types';
import { byEmployer, inPeriod, summarize, type Period } from '../data/ledger';
import { dateLabel, empName, money } from './format';
import * as L from './lexicon';
import { M } from './messages';
import { matchKnownEmployer, type Parsed } from './parser';

export type Metric = 'days' | 'hours' | 'shifts' | 'earnings' | 'received' | 'balance' | 'lastPayment' | 'advance' | 'deduction' | 'summary' | 'unknown';

const s = (...w: string[]) => new Set(w);
const LAST = s('पिछली', 'पिछला', 'आखिरी', 'आखरी', 'last', 'latest', 'recent', 'previous', 'છેલ્લે', 'છેલ્લી', 'છેલ્લો', 'છેલ્લા');
const BAL = s('बाकी', 'बकाया', 'बचे', 'बचा', 'लेने', 'लेना', 'देने', 'देना', 'due', 'owe', 'owes', 'owed', 'pending', 'balance',
  'remaining', 'left', 'outstanding', 'baki', 'બાકી', 'લેવાના', 'લેણા', 'લેણું');
const EARN = s('कमाई', 'कमाया', 'कमाए', 'कमाता', 'कमाइ', 'earn', 'earned', 'earnings', 'income', 'kamai', 'કમાણી', 'કમાયા', 'કમાયો');
const SUMMARY = s('हिसाब', 'hisaab', 'hisab', 'account', 'summary', 'ledger', 'હિસાબ', 'खाता', 'ખાતું');
const MONTH = s('महीने', 'महीना', 'month', 'મહિને', 'મહિના', 'મહિનામાં', 'mahine');
const WEEK = s('हफ्ते', 'हफ्ता', 'सप्ताह', 'week', 'અઠવાડિયે', 'અઠવાડિયા', 'અઠવાડિયામાં', 'hafte');
const PREV = s('पिछले', 'पिछला', 'last', 'previous', 'ગયા', 'ગયે', 'છેલ્લા');
const TODAY = s('आज', 'today', 'આજે', 'aaj');

export function detectPeriod(tokens: string[]): Period {
  for (let i = 0; i < tokens.length; i++) {
    if (MONTH.has(tokens[i])) return PREV.has(tokens[i - 1]) ? 'lastMonth' : 'month';
    if (WEEK.has(tokens[i])) return 'week';
  }
  return tokens.some((t) => TODAY.has(t)) ? 'today' : 'all';
}

export function detectMetric(tokens: string[]): Metric {
  const has = (set: Set<string>) => tokens.some((t) => set.has(t));
  const lastIdx = tokens.findIndex((t) => LAST.has(t));
  if (lastIdx >= 0 && !MONTH.has(tokens[lastIdx + 1]) && !WEEK.has(tokens[lastIdx + 1])) return 'lastPayment';
  if (has(L.UNIT_WORDS.hour)) return 'hours';
  if (has(L.UNIT_WORDS.shift)) return 'shifts';
  if (has(L.ADVANCE_WORDS)) return 'advance';
  if (has(L.DEDUCTION_WORDS)) return 'deduction';
  if (has(BAL)) return 'balance';
  if (has(EARN)) return 'earnings';
  if (has(L.PAY_WORDS)) return 'received';
  if (has(L.UNIT_WORDS.day)) return 'days';
  if (has(SUMMARY) || has(L.TOTAL_WORDS) || has(MONTH) || has(WEEK)) return 'summary';
  return 'unknown';
}

export interface QueryContext {
  lang: Lang;
  employers: Employer[];
  records: KhataRecord[];
  today: Date;
}

export function answerQuery(p: Parsed, ctx: QueryContext): string {
  const { lang, today } = ctx;
  const m = M[lang];
  const metric = detectMetric(p.tokens);
  const period = metric === 'balance' || metric === 'lastPayment' ? 'all' : detectPeriod(p.tokens);
  const emp = matchKnownEmployer(p.text, ctx.employers);
  if (!emp && p.employer && !p.employer.id) return m.unknownEmp(p.employer.name);
  const name = emp ? empName(emp, lang) : '';
  const recs = ctx.records.filter((r) => (!emp || r.employerId === emp.id) && inPeriod(r.date, period, today));
  const sum = summarize(recs);
  const P = [m.period[period], emp ? m.at(name) : ''].filter(Boolean).join(' ');
  const ded = sum.deductions ? ` ${m.dedNote(money(sum.deductions))}` : '';

  if (metric === 'unknown' && !emp) return m.notUnderstood;
  if (!recs.length) return emp && period === 'all' ? m.noRecords(m.at(name)) : m.noRecords(P);
  switch (metric) {
    case 'days':
      return sum.days || sum.hours || sum.shifts ? m.qDays(P, sum) : m.noRecords(P);
    case 'hours':
      return sum.hours ? m.qHours(P, sum) : m.noRecords(P);
    case 'shifts':
      return sum.shifts ? m.qShifts(P, sum) : m.noRecords(P);
    case 'earnings':
      return (sum.earned ? m.qEarn(P, sum, money) : m.noRecords(P)) + ded;
    case 'received':
      return sum.received ? m.qRecv(P, sum, money) : m.qNoPay;
    case 'advance':
      return m.qAdvance(P, money(sum.advances));
    case 'deduction':
      return m.qDeduction(P, money(sum.deductions));
    case 'lastPayment': {
      const last = recs.filter((r) => r.kind === 'payment' || r.kind === 'advance')
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0];
      if (!last) return m.qNoPay;
      const e = ctx.employers.find((x) => x.id === last.employerId);
      return m.qLast(dateLabel(last.date, lang, today), empName(e, lang), last.kind as 'payment', money(last.amount));
    }
    case 'balance': {
      let text = m.qBalance(emp ? m.from(name) : '', sum, money);
      if (!emp) {
        const top = byEmployer(recs, ctx.employers).filter((x) => x.summary.outstanding > 0).slice(0, 3)
          .map((x) => `${empName(x.employer, lang)} ${money(x.summary.outstanding)}`);
        if (top.length) text += ` ${m.qBalanceTop(top.join(', '))}`;
      }
      return text + ded;
    }
    default:
      return m.qSummary(P || m.period.all, sum, money) + ded;
  }
}
