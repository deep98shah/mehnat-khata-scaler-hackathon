import type { Allocation, Employer, KhataRecord } from '../types';

export type DayStatus = 'paid' | 'partial' | 'pending';
export interface DayRow { record: KhataRecord; wage: number; paid: number; status: DayStatus }
export interface PayRow { record: KhataRecord; applied: number; extra: number; unlinked: number; unlogged: string[]; paidDates: string[] }

export interface Summary {
  earned: number;
  received: number;
  pending: number;
  extra: number;
  unlinked: number;
  days: number;
  paidDays: number;
  partialDays: number;
  pendingDays: number;
  payCount: number;
  pendingDates: string[];
  unloggedDates: string[];
}

export type NamedPeriod = 'all' | 'month' | 'week' | 'today' | 'lastMonth';
/** A named period, an inclusive ISO date range, or exact days ("12 और 14 तारीख"). */
export type Period = NamedPeriod | { from: string; to: string } | { dates: string[] };

// Amounts are whole rupees (integers), so plain integer arithmetic is exact.
export const isMoney = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0;

// Phase 1 shows only daily-wage work days and payments; older kinds stay stored but hidden.
export const isActive = (r: KhataRecord) => r.kind === 'payment' || (r.kind === 'work' && (!r.work || r.work.arrangement === 'daily'));

const byDate = (a: KhataRecord, b: KhataRecord) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);

// Total already applied to each workday by saved payments.
function paidSoFar(records: KhataRecord[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of records) {
    if (p.kind !== 'payment') continue;
    for (const a of p.allocations ?? []) m.set(a.workdayId, (m.get(a.workdayId) ?? 0) + a.amount);
  }
  return m;
}

export interface PaymentSplit { allocations: Allocation[]; unlinked: number; extra: number; unloggedDates: string[] }

/**
 * Decides, once, how a new payment applies to the worker's existing workdays (PRODUCT.md §8):
 * fills the stated dates' unpaid workdays for the same employer, earliest first, never above a day's remaining wage.
 * Money left over is "unlinked" if any stated date has no logged work, otherwise "extra".
 * The result is stored on the payment; later workdays never change it (§7).
 */
export function allocatePayment(payment: KhataRecord, records: KhataRecord[], at = new Date().toISOString()): PaymentSplit {
  const stated = Array.from(new Set(payment.forDates ?? [])).sort();
  const workdays = records
    .filter((r) => r.kind === 'work' && isActive(r) && r.employerId === payment.employerId && r.workerId === payment.workerId && r.id !== payment.id)
    .sort(byDate);
  const paid = paidSoFar(records.filter((r) => r.id !== payment.id));
  const allocations: Allocation[] = [];
  let rem = payment.amount;
  for (const d of workdays.filter((w) => stated.includes(w.date))) {
    const x = Math.min(rem, d.amount - (paid.get(d.id) ?? 0));
    if (x <= 0) continue;
    allocations.push({ workdayId: d.id, amount: x, at });
    rem -= x;
  }
  const unloggedDates = stated.filter((date) => !workdays.some((w) => w.date === date));
  const unlinked = stated.length === 0 || unloggedDates.length ? rem : 0;
  return { allocations, unlinked, extra: rem - unlinked, unloggedDates };
}

// Adds stored allocations to payments that do not have them yet (old data), in the order they were recorded.
export function withAllocations(records: KhataRecord[]): KhataRecord[] {
  const out = records.filter((r) => r.kind !== 'payment' || r.allocations);
  const todo = records.filter((r) => r.kind === 'payment' && !r.allocations)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.date.localeCompare(b.date));
  for (const p of todo) out.push({ ...p, ...allocatePayment(p, out, p.createdAt) });
  return records.map((r) => out.find((x) => x.id === r.id)!);
}

// Read-only view of saved records: day status from stored allocations; nothing is re-matched.
export function allocate(records: KhataRecord[]): { days: DayRow[]; pays: PayRow[] } {
  const works = records.filter((r) => r.kind === 'work').sort(byDate);
  const paid = paidSoFar(records);
  const days: DayRow[] = works.map((r) => {
    const p = Math.min(r.amount, paid.get(r.id) ?? 0);
    return { record: r, wage: r.amount, paid: p, status: p >= r.amount ? 'paid' : p > 0 ? 'partial' : 'pending' };
  });
  const byId = new Map(works.map((w) => [w.id, w]));
  const pays: PayRow[] = records.filter((r) => r.kind === 'payment').sort(byDate).map((p) => {
    const allocs = p.allocations;
    if (!allocs) return { record: p, applied: 0, extra: 0, unlinked: p.amount, unlogged: p.forDates ?? [], paidDates: [] };
    const live = allocs.filter((a) => byId.has(a.workdayId));
    const applied = live.reduce((s, a) => s + a.amount, 0);
    const orphaned = allocs.reduce((s, a) => s + a.amount, 0) - applied; // workday deleted later
    return {
      record: p, applied, extra: p.extra ?? 0, unlinked: (p.unlinked ?? 0) + orphaned,
      unlogged: p.unloggedDates ?? [], paidDates: live.map((a) => byId.get(a.workdayId)!.date),
    };
  });
  return { days, pays };
}

const parse = (d: string) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day);
};

export function inPeriod(date: string, p: Period, today = new Date()): boolean {
  if (p === 'all') return true;
  if (typeof p === 'object') return 'dates' in p ? p.dates.includes(date) : date >= p.from && date <= p.to;
  const d = parse(date);
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (p === 'today') return d.getTime() === t.getTime();
  if (p === 'month') return d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth();
  if (p === 'lastMonth') {
    const lm = new Date(t.getFullYear(), t.getMonth() - 1, 1);
    return d.getFullYear() === lm.getFullYear() && d.getMonth() === lm.getMonth();
  }
  // This week: Monday to today.
  const weekStart = new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((t.getDay() + 6) % 7));
  return d >= weekStart && d <= t;
}

export function summarize(records: KhataRecord[], period: Period = 'all', today = new Date()): Summary {
  const s: Summary = { earned: 0, received: 0, pending: 0, extra: 0, unlinked: 0, days: 0, paidDays: 0, partialDays: 0, pendingDays: 0,
    payCount: 0, pendingDates: [], unloggedDates: [] };
  const { days, pays } = allocate(records.filter(isActive));
  for (const d of days.filter((x) => inPeriod(x.record.date, period, today))) {
    s.earned += d.wage;
    s.days++;
    s.pending += d.wage - d.paid;
    if (d.status === 'paid') s.paidDays++;
    else {
      if (d.status === 'partial') s.partialDays++;
      else s.pendingDays++;
      s.pendingDates.push(d.record.date);
    }
  }
  for (const p of pays.filter((x) => inPeriod(x.record.date, period, today))) {
    s.received += p.record.amount;
    s.extra += p.extra;
    s.unlinked += p.unlinked;
    s.payCount++;
    s.unloggedDates.push(...p.unlogged);
  }
  s.pendingDates = Array.from(new Set(s.pendingDates)).sort();
  s.unloggedDates = Array.from(new Set(s.unloggedDates)).sort();
  return s;
}

const groups = (records: KhataRecord[]) => {
  const m = new Map<string | null, KhataRecord[]>();
  records.filter(isActive).forEach((r) => m.set(r.employerId, [...(m.get(r.employerId) ?? []), r]));
  return m;
};

export function byEmployer(records: KhataRecord[], employers: Employer[]) {
  return Array.from(groups(records).entries())
    .map(([id, recs]) => ({
      employer: employers.find((e) => e.id === id) ?? null,
      summary: summarize(recs),
      lastDate: recs.map((r) => r.date).sort().pop() ?? '',
    }))
    .sort((a, b) => b.summary.pending - a.summary.pending || b.lastDate.localeCompare(a.lastDate));
}

export interface RecordNote { status?: DayStatus; paid?: number; applied?: number; extra?: number; unlinked?: number; unlogged?: string[]; paidDates?: string[] }

// Per-record status for list rows (paid / partly paid / pending; what each payment covered).
export function annotate(records: KhataRecord[]): Map<string, RecordNote> {
  const out = new Map<string, RecordNote>();
  const { days, pays } = allocate(records.filter(isActive));
  days.forEach((d) => out.set(d.record.id, { status: d.status, paid: d.paid }));
  pays.forEach((p) => out.set(p.record.id, { applied: p.applied, extra: p.extra, unlinked: p.unlinked, unlogged: p.unlogged, paidDates: p.paidDates }));
  return out;
}

// Workday already saved for this employer and date (one workday = one date + one employer).
export const findWorkday = (records: KhataRecord[], employerId: string | undefined, date: string) =>
  employerId ? records.find((r) => r.kind === 'work' && isActive(r) && r.employerId === employerId && r.date === date) : undefined;

export const sortRecords = (records: KhataRecord[]) =>
  [...records].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
