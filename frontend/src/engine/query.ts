import type { Employer, KhataRecord, Lang } from '../types';
import { byEmployer, summarize, type NamedPeriod, type Period } from '../data/ledger';
import { dateLabel, datesLabel, empName, LOCALE, money } from './format';
import * as L from './lexicon';
import { M } from './messages';
import { addDays, iso, matchKnownEmployer, monthOf, type Parsed } from './parser';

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
const WORK_Q = s('काम', 'work', 'worked', 'kaam', 'કામ');
const YEAR = s('साल', 'वर्ष', 'बरस', 'year', 'saal', 'વર્ષ', 'વરસ', 'વર્ષે');
const RANGE = s('से', 'to', 'થી', 'till', 'तक', 'સુધી', 'from');

export function detectPeriod(tokens: string[]): NamedPeriod {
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
  // "सोमवार को कितना काम किया": how much work = which days were worked.
  if (has(WORK_Q)) return 'days';
  if (has(SUMMARY) || has(L.TOTAL_WORDS) || has(MONTH) || has(WEEK)) return 'summary';
  return 'unknown';
}

type Lng = QueryContext['lang'];
const T = (hi: string, gu: string, en: string) => ({ hi, gu, en });
const lastDay = (y: number, m: number) => new Date(y, m, 0).getDate();
const isoOf = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/**
 * The period a question is about, and how to say it: exact days ("12 नवंबर को", "कल"), a range ("10 से 15 तारीख तक"),
 * a month ("अक्टूबर में"), a year ("इस साल", "2025 में"), a week, or all time. Never silently all time when a period was named.
 */
export function resolvePeriod(p: Parsed, today: Date, lang: Lng): { period: Period; label: string } {
  const tk = p.tokens;
  const ty = today.getFullYear();
  const say = (x: { hi: string; gu: string; en: string }) => x[lang];
  // Days said in the question.
  const days = Array.from(new Set(p.dateGroups.flatMap((g) => g.dates))).sort();
  if (days.length) {
    const ranged = p.dateGroups.some((g) => tk.slice(g.start, g.end + 1).some((t) => RANGE.has(t)));
    if (ranged || days.length > 15) {
      const [a, b] = [dateLabel(days[0], lang, today), dateLabel(days[days.length - 1], lang, today)];
      return { period: { from: days[0], to: days[days.length - 1] }, label: say(T(`${a} से ${b} तक`, `${a} થી ${b} સુધી`, `From ${a} to ${b}`)) };
    }
    const l = datesLabel(days, lang, today);
    const word = days.length === 1 && days[0] >= iso(addDays(today, -1)); // आज / कल say themselves
    return { period: { dates: days }, label: word ? (lang === 'en' ? l[0].toUpperCase() + l.slice(1) : l) : say(T(`${l} को`, `${l}ના રોજ`, `On ${l}`)) };
  }
  // A named month: "अक्टूबर में", "नवंबर 2025 में".
  for (let i = 0; i < tk.length; i++) {
    const mo = monthOf(tk[i]);
    // English "may" is a month only as "in May".
    if (!mo || (tk[i] === 'may' && tk[i - 1] !== 'in')) continue;
    const said = /^\d{4}$/.test(tk[i + 1] ?? '') ? Number(tk[i + 1]) : undefined;
    const y = said ?? (mo > today.getMonth() + 1 ? ty - 1 : ty);
    const name = new Date(y, mo - 1, 1).toLocaleDateString(LOCALE[lang], { month: 'long', ...(y !== ty ? { year: 'numeric' } : {}) });
    return { period: { from: isoOf(y, mo, 1), to: isoOf(y, mo, lastDay(y, mo)) }, label: say(T(`${name} में`, `${name}માં`, `In ${name}`)) };
  }
  // A year: "इस साल", "पिछले साल", "2025 में".
  const yi = tk.findIndex((t) => YEAR.has(t));
  const yearNum = tk.find((t) => /^\d{4}$/.test(t) && Math.abs(Number(t) - ty) <= 5);
  if (yi >= 0 || yearNum) {
    const y = yearNum ? Number(yearNum) : PREV.has(tk[yi - 1]) ? ty - 1 : ty;
    const label = y === ty ? say(T('इस साल', 'આ વર્ષે', 'This year')) : y === ty - 1 && !yearNum ? say(T('पिछले साल', 'ગયા વર્ષે', 'Last year')) : say(T(`${y} में`, `${y}માં`, `In ${y}`));
    return { period: { from: isoOf(y, 1, 1), to: isoOf(y, 12, 31) }, label };
  }
  // Last week: Monday to Sunday before this week.
  const wi = tk.findIndex((t) => WEEK.has(t));
  if (wi >= 0 && PREV.has(tk[wi - 1])) {
    const monday = addDays(today, -((today.getDay() + 6) % 7) - 7);
    return { period: { from: iso(monday), to: iso(addDays(monday, 6)) }, label: say(T('पिछले हफ्ते', 'ગયા અઠવાડિયે', 'Last week')) };
  }
  const named = detectPeriod(tk);
  return { period: named, label: M[lang].period[named] };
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
  const { period, label } = metric === 'balance' || metric === 'lastPayment' ? { period: 'all' as Period, label: m.period.all } : resolvePeriod(p, today, lang);
  const emp = matchKnownEmployer(p.text, ctx.employers);
  if (!emp && p.employer && !p.employer.id) return m.unknownEmp(p.employer.name);
  if (metric === 'unknown' && !emp) return m.notUnderstood;
  const name = emp ? empName(emp, lang) : '';
  const recs = ctx.records.filter((r) => !emp || r.employerId === emp.id);
  const sum = summarize(recs, period, today);
  const P = [label, emp ? m.at(name) : ''].filter(Boolean).join(' ');
  if (!sum.days && !sum.payCount && (metric === 'summary' || metric === 'unknown' || metric === 'hours' || metric === 'balance')) {
    return emp && period === 'all' ? m.noRecords(m.at(name)) : m.noRecords(P);
  }

  switch (metric) {
    case 'days':
      return sum.days ? m.qDays(P, sum) : m.noWork(P);
    case 'hours':
      return m.qHoursNA(P, sum);
    case 'earnings':
      return sum.earned ? m.qEarn(P, sum, money) : m.noWork(P);
    case 'received':
      return sum.received ? m.qRecv(P, sum, money) : period === 'all' && !emp ? m.qNoPay : m.noPay(P);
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
