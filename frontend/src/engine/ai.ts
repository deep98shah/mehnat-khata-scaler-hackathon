// Online understanding: an AI model reads what the worker said and returns fixed fields (AiResult).
// The fields are written back as one plain Hindi sentence in the forms the offline parser is tested on,
// so the same conversation, checks and read-back apply whichever path understood the sentence.
import type { Employer } from '../types';
import { parseUtterance, iso, addDays, matchKnownEmployer } from './parser';
import { handleTurn, type Session, type TurnContext, type TurnResult } from './dialog';
import { normAlias } from './normalize';

export type AiIntent = 'work' | 'payment' | 'question' | 'unsupported' | 'other';
export type AiQuestion = 'balance' | 'earnings' | 'received' | 'days' | 'last_payment' | 'summary';
export type AiPeriod = 'all' | 'today' | 'week' | 'last_week' | 'month' | 'last_month' | 'year' | 'last_year';

export interface AiResult {
  intent: AiIntent;
  employer: string | null;
  /** Work: the days worked. Payment: the work days the money is for. ISO dates. */
  work_dates: string[];
  /** Payment for "all pending days" ("सब बाकी दिनों के"). */
  all_pending: boolean;
  daily_wage: number | null;
  /** Work: was it paid? */
  paid_status: 'paid' | 'pending' | 'partial' | 'unknown';
  /** Payment: the money received. Work with partial pay: the part received. */
  amount: number | null;
  /** Payment: the day the money was received. */
  payment_date: string | null;
  question: AiQuestion | null;
  period: AiPeriod | null;
  /** A question about one named month: YYYY-MM. */
  month?: string | null;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const money = (n: number | null): n is number => n != null && Number.isInteger(n) && n > 0 && n <= 1_000_000;

// "2026-12-11" → "11/12/2026": the parser reads this form exactly, year included.
function dmy(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${d}/${m}/${y}`;
}

// Consecutive days as "1/12/2026 से 3/12/2026 तक", the rest joined with "और".
function datesText(dates: string[]): string {
  const list = Array.from(new Set(dates.filter((d) => ISO.test(d)))).sort();
  if (!list.length) return '';
  const runs: string[][] = [];
  for (const d of list) {
    const run = runs[runs.length - 1];
    const prev = run?.[run.length - 1];
    if (prev) {
      const [y, m, dd] = prev.split('-').map(Number);
      if (iso(addDays(new Date(y, m - 1, dd), 1)) === d && run.length < 15) {
        run.push(d);
        continue;
      }
    }
    runs.push([d]);
  }
  return runs.map((r) => (r.length > 2 ? `${dmy(r[0])} से ${dmy(r[r.length - 1])} तक` : r.map(dmy).join(' और '))).join(' और ');
}

// A known employer is written with its short alias ("रमेश", not "रमेश (ठेकेदार)"), so the parser matches it.
function employerOf(name: string | null, employers: Employer[]): { text: string; id?: string } | undefined {
  const n = name?.trim().replace(/\s+/g, ' ');
  if (!n || n.length > 40 || /[0-9|?।.,()]/.test(n)) return undefined;
  // Exact name first, then the parser's own sound-alike match ("रमेश भाई", "રમેશભાઈ" → रमेश).
  const known = employers.find((e) => [e.name, ...Object.values(e.names ?? {}), ...e.aliases].some((x) => x && normAlias(x) === normAlias(n)))
    ?? matchKnownEmployer(normAlias(n), employers);
  return known ? { text: known.aliases[0] ?? n, id: known.id } : { text: n };
}

const QUESTIONS: Record<AiQuestion, string> = {
  balance: 'कितने पैसे बाकी हैं?',
  earnings: 'कितनी कमाई हुई?',
  received: 'कितने पैसे मिले?',
  days: 'कितने दिन काम किया?',
  last_payment: 'पिछली बार पैसे कब मिले?',
  summary: 'मेरा हिसाब बताओ?',
};
const PERIOD: Record<AiPeriod, string> = { all: '', today: 'आज', week: 'इस हफ्ते', last_week: 'पिछले हफ्ते', month: 'इस महीने', last_month: 'पिछले महीने', year: 'इस साल', last_year: 'पिछले साल' };
const HI_MONTHS = ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];

/** The sentence the offline parser should read for this AI result, or undefined to use the worker's own words. */
export function canonicalSentence(ai: AiResult, employers: Employer[]): string | undefined {
  const emp = employerOf(ai.employer, employers)?.text;
  const dates = datesText(ai.work_dates ?? []);
  if (ai.intent === 'unsupported') return 'घंटे के हिसाब से 100 रुपये पर काम किया';
  if (ai.intent === 'question' && ai.question) {
    const scope = emp ? (ai.question === 'balance' ? `${emp} से` : `${emp} के यहाँ`) : '';
    const month = ai.month && /^\d{4}-\d{2}$/.test(ai.month) ? `${HI_MONTHS[Number(ai.month.slice(5)) - 1]} ${ai.month.slice(0, 4)} में` : '';
    const days = dates ? (dates.endsWith('तक') ? dates : `${dates} को`) : '';
    const period = ai.question === 'balance' || ai.question === 'last_payment' ? '' : days || month || PERIOD[ai.period ?? 'all'];
    return [period, scope, QUESTIONS[ai.question]].filter(Boolean).join(' ');
  }
  if (ai.intent === 'work') {
    const parts = [emp ? `${emp} के यहाँ` : '', dates ? (dates.endsWith('तक') ? dates : `${dates} को`) : '', money(ai.daily_wage) ? `${ai.daily_wage} रुपये रोज़ पर` : '', 'काम किया'];
    let s = parts.filter(Boolean).join(' ');
    const days = new Set((ai.work_dates ?? []).filter((d) => ISO.test(d))).size;
    // "Paid in full": the app asks how much, so the amount is the wage times the days.
    if (ai.paid_status === 'paid') s += money(ai.amount) ? `, ${ai.amount} रुपये मिले` : money(ai.daily_wage) && days ? `, ${ai.daily_wage * days} रुपये मिले` : ', पैसे मिले';
    else if (ai.paid_status === 'pending') s += ', पैसे बाकी हैं';
    else if (ai.paid_status === 'partial' && money(ai.amount)) s += `, ${ai.amount} रुपये मिले`;
    return s;
  }
  if (ai.intent === 'payment') {
    if (!money(ai.amount)) return undefined;
    const when = ai.payment_date && ISO.test(ai.payment_date) ? `${dmy(ai.payment_date)} को` : '';
    let s = [emp ? `${emp} ने` : '', when, `${ai.amount} रुपये दिए`].filter(Boolean).join(' ');
    if (dates && !ai.all_pending) s += `, ${dates} के काम के`;
    return s;
  }
  return undefined;
}

/** True when the offline parser reads the sentence the way the AI meant it: same employer and same dates. */
export function readsBack(sentence: string, ai: AiResult, employers: Employer[], lang: 'hi' | 'gu' | 'en', today: Date): boolean {
  const p = parseUtterance(sentence, employers, lang, today);
  if (p.badDate) return true; // the dialog asks for the date again: also a correct outcome
  const want = Array.from(new Set([...(ai.work_dates ?? []), ...(ai.payment_date ? [ai.payment_date] : [])])).sort();
  const got = Array.from(new Set(p.dateGroups.flatMap((g) => g.dates))).sort();
  if (ai.intent !== 'question' && want.join() !== got.join()) return false;
  const emp = employerOf(ai.employer, employers);
  if (emp && ai.intent !== 'question') {
    const found = p.work?.employer ?? p.pays[0]?.employer ?? p.employer;
    if (!found) return false;
    if (emp.id ? found.id !== emp.id : normAlias(found.name) !== normAlias(emp.text)) return false;
  }
  return true;
}

/** A second answer to give when the app asks which days a payment was for ("सब बाकी दिनों के"). */
export const followUp = (ai: AiResult): string | undefined => (ai.intent === 'payment' && ai.all_pending ? 'सब बाकी दिनों के' : undefined);

/** One opening turn from an AI result, or undefined when the worker's own words should go to the offline parser. */
export function aiTurn(session: Session, ai: AiResult, ctx: TurnContext, raw?: string): TurnResult | undefined {
  // Advances and deductions aren't supported yet; when the worker's own words name one, the offline parser says so.
  if (raw && parseUtterance(raw, ctx.employers, ctx.lang, ctx.today ?? new Date()).pays.some((p) => p.kind !== 'payment')) return undefined;
  const sentence = canonicalSentence(ai, ctx.employers);
  if (!sentence || !readsBack(sentence, ai, ctx.employers, ctx.lang, ctx.today ?? new Date())) return undefined;
  let r = handleTurn(session, sentence, ctx);
  const more = followUp(ai);
  if (more && r.session.awaiting?.field === 'forDates') r = handleTurn(r.session, more, ctx);
  return r;
}
