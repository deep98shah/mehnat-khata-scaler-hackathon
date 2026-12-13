import { describe, expect, it } from 'vitest';
import { buildSeed } from '../data/seed';
import type { TurnResult } from './dialog';
import { aiTurn, canonicalSentence, readsBack, type AiResult } from './ai';
import { iso, addDays } from './parser';
import type { Lang } from '../types';

const TODAY = new Date(2026, 10, 20);
const seed = buildSeed(TODAY);
const employers = seed.employers.filter((e) => e.workerId === 'w-raju');
const records = seed.records.filter((r) => r.workerId === 'w-raju');
const day = (ago: number) => iso(addDays(TODAY, -ago));
const base: AiResult = { intent: 'other', employer: null, work_dates: [], all_pending: false, daily_wage: null, paid_status: 'unknown', amount: null, payment_date: null, question: null, period: null };

function run(ai: Partial<AiResult>, lang: Lang = 'hi'): { s: string; r: TurnResult; ok: boolean } {
  const full = { ...base, ...ai };
  const s = canonicalSentence(full, employers)!;
  const r = aiTurn({}, full, { lang, workerId: 'w-raju', employers, records, channel: 'app', today: TODAY })!;
  return { s, r, ok: readsBack(s, full, employers, lang, TODAY) };
}

describe('AI result → sentence the offline parser reads', () => {
  it('work with wage and pending pay goes straight to confirm', () => {
    const { s, r, ok } = run({ intent: 'work', employer: 'रमेश', work_dates: [day(5)], daily_wage: 800, paid_status: 'pending' });
    expect(ok).toBe(true);
    expect(r.type, s).toBe('confirm');
    expect(r.text).toContain('800');
  });
  it('a new employer, three days in a row, paid in full', () => {
    const { s, r, ok } = run({ intent: 'work', employer: 'सुरेश', work_dates: [day(16), day(15), day(14)], daily_wage: 700, paid_status: 'paid' });
    expect(ok).toBe(true);
    expect(r.type, s).toBe('confirm');
    expect(JSON.stringify(r.session.draft)).toContain(day(15));
    expect(r.text).toContain('2,100');
  });
  it('partly paid work', () => {
    const { s, r, ok } = run({ intent: 'work', employer: 'रमेश', work_dates: [day(6)], daily_wage: 800, paid_status: 'partial', amount: 400 });
    expect(ok).toBe(true);
    expect(r.type, s).toBe('confirm');
    expect(r.text).toContain('400');
  });
  it('work without a wage asks for it', () => {
    const { s, r } = run({ intent: 'work', employer: 'शर्मा जी', work_dates: [day(0)] });
    expect(r.type, s).toBe('ask');
    expect(r.session.awaiting?.field).toBe('rate');
  });
  it('a date last year keeps its year', () => {
    const { s, r, ok } = run({ intent: 'work', employer: 'रमेश', work_dates: ['2025-12-11'], daily_wage: 800, paid_status: 'pending' });
    expect(ok).toBe(true);
    expect(JSON.stringify(r.session.draft), s).toContain('2025-12-11');
  });
  it('payment for named work days', () => {
    const { s, r, ok } = run({ intent: 'payment', employer: 'रमेश', amount: 1600, payment_date: day(0), work_dates: [day(12), day(11)] });
    expect(ok).toBe(true);
    expect(r.type, s).toBe('confirm');
  });
  it('payment for all pending days', () => {
    const { s, r } = run({ intent: 'payment', employer: 'रमेश', amount: 800, payment_date: day(0), all_pending: true });
    expect(['confirm', 'ask'], s).toContain(r.type);
    expect(r.session.awaiting?.field).not.toBe('forDates');
  });
  it('payment without work days asks which days', () => {
    const { s, r } = run({ intent: 'payment', employer: 'रमेश', amount: 800, payment_date: day(0) });
    expect(r.session.awaiting?.field, s).toBe('forDates');
  });
  it('Gujarati employer name maps to the known employer', () => {
    const { s, r, ok } = run({ intent: 'work', employer: 'રમેશ', work_dates: [day(5)], daily_wage: 800, paid_status: 'pending' }, 'gu');
    expect(ok).toBe(true);
    expect(r.type, s).toBe('confirm');
    expect(JSON.stringify(r.session.draft)).toContain('e-ramesh');
  });
  it('questions are answered from the records', () => {
    expect(run({ intent: 'question', question: 'balance', employer: 'रमेश' }).r.type).toBe('answer');
    expect(run({ intent: 'question', question: 'balance' }).r.text).toMatch(/\d/);
    expect(run({ intent: 'question', question: 'earnings', period: 'month' }).r.type).toBe('answer');
    expect(run({ intent: 'question', question: 'last_payment' }).r.type).toBe('answer');
    expect(run({ intent: 'question', question: 'days', employer: 'शर्मा जी', period: 'week' }).r.type).toBe('answer');
  });
  it('questions about days, a month, a year or last week use that period', () => {
    expect(run({ intent: 'question', question: 'earnings', work_dates: [day(8)] }).r.text).toContain('₹700');
    expect(run({ intent: 'question', question: 'earnings', work_dates: [day(10), day(9), day(8), day(7), day(6), day(5)] }).r.text).toContain('₹2,150');
    expect(run({ intent: 'question', question: 'earnings', month: '2026-10' }).r.text).toContain('₹800');
    expect(run({ intent: 'question', question: 'earnings', period: 'last_week' }).r.text).toContain('₹2,950');
    expect(run({ intent: 'question', question: 'earnings', period: 'year' }).r.text).toContain('₹7,700');
    expect(run({ intent: 'question', question: 'received', work_dates: [day(1)] }).r.text).toContain('₹750');
  });
  it('hourly or piece work is not supported', () => {
    expect(run({ intent: 'unsupported' }).r.text).toContain('दिहाड़ी');
  });
  it('a name with a title still matches the known employer', () => {
    const { s, r, ok } = run({ intent: 'payment', employer: 'रमेश भाई', amount: 800, payment_date: day(0), work_dates: [day(12)] });
    expect(ok).toBe(true);
    expect(JSON.stringify(r.session.draft), s).toContain('e-ramesh');
  });
  it('advance words in the worker\'s own sentence keep the offline answer', () => {
    const ai = { ...base, intent: 'payment' as const, employer: 'रमेश', amount: 500, payment_date: day(0) };
    const c = { lang: 'hi' as const, workerId: 'w-raju', employers, records, channel: 'app' as const, today: TODAY };
    expect(aiTurn({}, ai, c, 'मुझे आज रमेश ने 500 रुपये एडवांस दिए')).toBeUndefined();
    expect(aiTurn({}, ai, c, 'रमेश ने आज 500 रुपये दिए')).toBeDefined();
  });
  it('nothing to say for other text or a payment with no amount', () => {
    expect(canonicalSentence({ ...base, intent: 'other' }, employers)).toBeUndefined();
    expect(canonicalSentence({ ...base, intent: 'payment', employer: 'रमेश' }, employers)).toBeUndefined();
  });
});
