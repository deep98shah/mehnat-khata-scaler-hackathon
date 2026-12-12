import type { Employer, KhataRecord, Lang } from '../types';
import { byEmployer, summarize, type Period } from '../data/ledger';
import { dateLabel, datesLabel, empName, money } from './format';
import * as L from './lexicon';
import { M } from './messages';
import { matchKnownEmployer, type Parsed } from './parser';

export type Metric = 'days' | 'hours' | 'earnings' | 'received' | 'balance' | 'lastPayment' | 'summary' | 'unknown';

const s = (...w: string[]) => new Set(w);
const LAST = s('पिछली', 'पिछला', 'आखिरी', 'आखरी', 'last', 'latest', 'recent', 'previous', 'છેલ્લે', 'છેલ્લી', 'છેલ્લો', 'છેલ્લા');
export const BAL = s('बाकी', 'बकाया', 'बचे', 'बचा', 'लेने', 'लेना', 'देने', 'देना', 'due', 'owe', 'owes', 'owed', 'pending', 'balance',
  'remaining', 'left', 'outstanding', 'baki', 'unpaid', 'બાકી', 'લેવાના', 'લેણા', 'લેણું');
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
  if (has(L.UNIT_WORDS.hour) || has(L.UNIT_WORDS.shift)) return 'hours';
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
  if (metric === 'unknown' && !emp) return m.notUnderstood;
  const name = emp ? empName(emp, lang) : '';
  const recs = ctx.records.filter((r) => !emp || r.employerId === emp.id);
  const sum = summarize(recs, period, today);
  const P = [m.period[period], emp ? m.at(name) : ''].filter(Boolean).join(' ');
  if (!sum.days && !sum.payCount) return emp && period === 'all' ? m.noRecords(m.at(name)) : m.noRecords(P);

  switch (metric) {
    case 'days':
      return sum.days ? m.qDays(P, sum) : m.noRecords(P);
    case 'hours':
      return m.qHoursNA(P, sum);
    case 'earnings':
      return sum.earned ? m.qEarn(P, sum, money) : m.noRecords(P);
    case 'received':
      return sum.received ? m.qRecv(P, sum, money) : m.qNoPay;
    case 'lastPayment': {
      const last = recs.filter((r) => r.kind === 'payment')
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0];
      if (!last) return m.qNoPay;
      const e = ctx.employers.find((x) => x.id === last.employerId);
      return m.qLast(dateLabel(last.date, lang, today), empName(e, lang), money(last.amount),
        last.forDates?.length ? datesLabel(last.forDates, lang, today) : null);
    }
    case 'balance': {
      // Oldest pending days first: those are the ones most at risk of being forgotten.
      const shown = sum.pendingDates.slice(0, 6);
      const more = sum.pendingDates.length > shown.length ? m.moreDays(sum.pendingDates.length - shown.length) : '';
      let text = m.qBalance(emp ? m.from(name) : '', sum, money, datesLabel(shown, lang, today) + more);
      if (!emp) {
        const top = byEmployer(recs, ctx.employers).filter((x) => x.summary.pending > 0).slice(0, 3)
          .map((x) => `${empName(x.employer, lang)} ${money(x.summary.pending)}`);
        if (top.length > 1) text += ` ${m.qBalanceTop(top.join(', '))}`;
      }
      return text;
    }
    default:
      return m.qSummary(P || m.period.all, sum, money);
  }
}
