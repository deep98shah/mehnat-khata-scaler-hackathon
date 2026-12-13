import { describe, expect, it } from 'vitest';
import type { KhataRecord } from '../types';
import { allocate, allocatePayment, byEmployer, summarize, withAllocations } from './ledger';

// Builders: one worker, employers by id, dates as 'YYYY-MM-DD'.
let n = 0;
let clock = 0;
const ts = () => new Date(Date.UTC(2026, 10, 1) + ++clock * 1000).toISOString();
const work = (emp: string, date: string, wage = 800): KhataRecord => ({
  id: `w${++n}`, workerId: 'me', employerId: emp, kind: 'work', date, amount: wage,
  work: { arrangement: 'daily', quantity: 1, rate: wage }, source: 'app', createdAt: ts(),
});
// Saves a payment the way the app does: allocation is decided once, against the records that exist now.
function pay(records: KhataRecord[], emp: string, amount: number, forDates: string[], date = '2026-11-20'): KhataRecord[] {
  const p: KhataRecord = { id: `p${++n}`, workerId: 'me', employerId: emp, kind: 'payment', date, amount, forDates, source: 'app', createdAt: ts() };
  return [...records, { ...p, ...allocatePayment(p, records) }];
}
const statusOf = (records: KhataRecord[], date: string, emp = 'ramesh') =>
  allocate(records).days.find((d) => d.record.date === date && d.record.employerId === emp)!.status;

describe('ledger (PRODUCT.md §23)', () => {
  it('1. one unpaid workday', () => {
    const s = summarize([work('ramesh', '2026-11-12')]);
    expect(s).toMatchObject({ earned: 800, received: 0, pending: 800, pendingDays: 1 });
  });

  it('2. one fully paid workday', () => {
    const r = pay([work('ramesh', '2026-11-12')], 'ramesh', 800, ['2026-11-12']);
    expect(summarize(r)).toMatchObject({ earned: 800, received: 800, pending: 0, paidDays: 1, extra: 0, unlinked: 0 });
  });

  it('3. one partly paid workday', () => {
    const r = pay([work('ramesh', '2026-11-12')], 'ramesh', 500, ['2026-11-12']);
    expect(summarize(r)).toMatchObject({ pending: 300, partialDays: 1 });
    expect(statusOf(r, '2026-11-12')).toBe('partial');
  });

  it('4. multiple unpaid workdays', () => {
    const s = summarize([work('ramesh', '2026-11-12'), work('ramesh', '2026-11-13'), work('sharma', '2026-11-13', 700)]);
    expect(s).toMatchObject({ earned: 2300, pending: 2300, pendingDays: 3 });
  });

  it('5. Example A: one payment fully covers two days', () => {
    const r = pay([work('ramesh', '2026-11-12'), work('ramesh', '2026-11-13')], 'ramesh', 1600, ['2026-11-12', '2026-11-13']);
    expect(summarize(r)).toMatchObject({ pending: 0, paidDays: 2 });
  });

  it('5b. Example B: partial payment fills the earliest day first', () => {
    const r = pay([work('ramesh', '2026-11-13'), work('ramesh', '2026-11-12')], 'ramesh', 1000, ['2026-11-12', '2026-11-13']);
    expect(statusOf(r, '2026-11-12')).toBe('paid');
    expect(statusOf(r, '2026-11-13')).toBe('partial');
    expect(summarize(r).pending).toBe(600);
  });

  it('6. Example C: payment for an unlogged date is kept as unlinked, not extra', () => {
    const r = pay([], 'ramesh', 2000, ['2026-11-05']);
    expect(summarize(r)).toMatchObject({ received: 2000, unlinked: 2000, extra: 0, pending: 0, unloggedDates: ['2026-11-05'] });
  });

  it('7. Example D: surplus over a recorded day is extra, never a negative balance', () => {
    const r = pay([work('ramesh', '2026-11-12')], 'ramesh', 2000, ['2026-11-12']);
    expect(summarize(r)).toMatchObject({ received: 2000, pending: 0, extra: 1200, unlinked: 0 });
  });

  it('8. payment covering logged and unlogged dates: logged day filled, rest unlinked', () => {
    const r = pay([work('ramesh', '2026-11-12')], 'ramesh', 1600, ['2026-11-12', '2026-11-13']);
    expect(summarize(r)).toMatchObject({ pending: 0, unlinked: 800, extra: 0, unloggedDates: ['2026-11-13'] });
  });

  it('9–10. workday logged after an unlinked payment stays pending; no matching', () => {
    let r = pay([], 'ramesh', 800, ['2026-11-09'], '2026-11-10');
    r = [...r, work('ramesh', '2026-11-09')];
    expect(statusOf(r, '2026-11-09')).toBe('pending');
    expect(summarize(r)).toMatchObject({ earned: 800, received: 800, pending: 800, unlinked: 800 });
  });

  it('11. similar employer names never share payments', () => {
    let r = [work('ramesh', '2026-11-12'), work('rameshlal', '2026-11-12')];
    r = pay(r, 'ramesh', 800, ['2026-11-12']);
    expect(statusOf(r, '2026-11-12', 'ramesh')).toBe('paid');
    expect(statusOf(r, '2026-11-12', 'rameshlal')).toBe('pending');
  });

  it('12–13. replaying a saved payment (same id) does not change allocation', () => {
    const r = pay([work('ramesh', '2026-11-12'), work('ramesh', '2026-11-13')], 'ramesh', 800, ['2026-11-12', '2026-11-13']);
    const p = r[r.length - 1];
    expect(allocatePayment(p, r, p.allocations![0].at)).toEqual({ allocations: p.allocations, unlinked: 0, extra: 0, unloggedDates: [] });
  });

  it('a second payment only fills what is still pending', () => {
    let r = pay([work('ramesh', '2026-11-12')], 'ramesh', 500, ['2026-11-12']);
    r = pay(r, 'ramesh', 500, ['2026-11-12']);
    expect(summarize(r)).toMatchObject({ pending: 0, extra: 200 });
  });

  it('deleting a workday turns its allocation into unlinked money', () => {
    const r = pay([work('ramesh', '2026-11-12')], 'ramesh', 800, ['2026-11-12']);
    expect(summarize(r.filter((x) => x.kind !== 'work'))).toMatchObject({ received: 800, unlinked: 800, pending: 0 });
  });

  it('15. overall and employer-wise totals agree; received = allocated + unlinked + extra', () => {
    let r = [work('ramesh', '2026-11-12'), work('ramesh', '2026-11-13'), work('sharma', '2026-11-12', 700)];
    r = pay(r, 'ramesh', 1000, ['2026-11-12', '2026-11-13']);
    r = pay(r, 'sharma', 900, ['2026-11-12']);
    r = pay(r, 'sharma', 300, ['2026-11-01']);
    const all = summarize(r);
    expect(all).toMatchObject({ earned: 2300, received: 2200, pending: 600, extra: 200, unlinked: 300 });
    const emp = byEmployer(r, []);
    for (const k of ['earned', 'received', 'pending', 'extra', 'unlinked'] as const) {
      expect(emp.reduce((a, e) => a + e.summary[k], 0)).toBe(all[k]);
    }
    const applied = allocate(r).pays.reduce((a, p) => a + p.applied, 0);
    expect(applied + all.unlinked + all.extra).toBe(all.received);
  });

  it('old payments without allocations are allocated once, in recorded order', () => {
    const w = work('ramesh', '2026-11-12');
    const old: KhataRecord = { id: 'old', workerId: 'me', employerId: 'ramesh', kind: 'payment', date: '2026-11-12', amount: 800,
      forDates: ['2026-11-12'], source: 'app', createdAt: ts() };
    const r = withAllocations([w, old]);
    expect(r[1].allocations).toHaveLength(1);
    expect(summarize(r).pending).toBe(0);
  });
});
