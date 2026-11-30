import type { Employer, KhataRecord } from '../types';

export type DayStatus = 'paid' | 'partial' | 'pending';
export interface DayRow { record: KhataRecord; wage: number; paid: number; status: DayStatus }
export interface PayRow { record: KhataRecord; applied: number; extra: number; unlogged: string[] }

export interface Summary {
  earned: number;
  received: number;
  pending: number;
  extra: number;
  days: number;
  paidDays: number;
  partialDays: number;
  pendingDays: number;
  payCount: number;
  pendingDates: string[];
  unloggedDates: string[];
}

export type Period = 'all' | 'month' | 'week' | 'today' | 'lastMonth';

export const round2 = (n: number) => Math.round(n * 100) / 100;

// Phase 1 shows only daily-wage work days and payments; older kinds stay stored but hidden.
export const isActive = (r: KhataRecord) => r.kind === 'payment' || (r.kind === 'work' && (!r.work || r.work.arrangement === 'daily'));

const byDate = (a: KhataRecord, b: KhataRecord) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);

// Per employer: each payment fills the earliest of its stated work days; leftovers are "extra received". Unlinked payments fill the oldest unpaid days.
export function allocate(records: KhataRecord[]): { days: DayRow[]; pays: PayRow[] } {
  const days: DayRow[] = records.filter((r) => r.kind === 'work').sort(byDate)
    .map((r) => ({ record: r, wage: r.amount, paid: 0, status: 'pending' as DayStatus }));
  const payments = records.filter((r) => r.kind === 'payment').sort(byDate);
  const pays: PayRow[] = [];
  const fill = (targets: DayRow[], amount: number) => {
    let rem = amount;
    for (const d of targets) {
      const x = Math.min(rem, round2(d.wage - d.paid));
      if (x <= 0) continue;
      d.paid = round2(d.paid + x);
      rem = round2(rem - x);
    }
    return rem;
  };
  for (const p of [...payments.filter((x) => x.forDates?.length), ...payments.filter((x) => !x.forDates?.length)]) {
    const fd = p.forDates ?? [];
    const targets = fd.length ? days.filter((d) => fd.includes(d.record.date)) : days;
    const rem = fill(targets, p.amount);
    pays.push({ record: p, applied: round2(p.amount - rem), extra: rem, unlogged: fd.filter((x) => !days.some((d) => d.record.date === x)) });
  }
  days.forEach((d) => (d.status = d.paid >= d.wage ? 'paid' : d.paid > 0 ? 'partial' : 'pending'));
  return { days, pays };
}

const parse = (d: string) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day);
};

export function inPeriod(date: string, p: Period, today = new Date()): boolean {
  if (p === 'all') return true;
  const d = parse(date);
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (p === 'today') return d.getTime() === t.getTime();
  if (p === 'month') return d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth();
  if (p === 'lastMonth') {
    const lm = new Date(t.getFullYear(), t.getMonth() - 1, 1);
    return d.getFullYear() === lm.getFullYear() && d.getMonth() === lm.getMonth();
  }
  const weekStart = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 6);
  return d >= weekStart && d <= t;
}

const groups = (records: KhataRecord[]) => {
  const m = new Map<string | null, KhataRecord[]>();
  records.filter(isActive).forEach((r) => m.set(r.employerId, [...(m.get(r.employerId) ?? []), r]));
  return m;
};

export function summarize(records: KhataRecord[], period: Period = 'all', today = new Date()): Summary {
  const s: Summary = { earned: 0, received: 0, pending: 0, extra: 0, days: 0, paidDays: 0, partialDays: 0, pendingDays: 0,
    payCount: 0, pendingDates: [], unloggedDates: [] };
  for (const recs of groups(records).values()) {
    const { days, pays } = allocate(recs);
    for (const d of days.filter((x) => inPeriod(x.record.date, period, today))) {
      s.earned += d.wage;
      s.days++;
      s.pending += round2(d.wage - d.paid);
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
      s.payCount++;
      s.unloggedDates.push(...p.unlogged);
    }
  }
  s.earned = round2(s.earned);
  s.received = round2(s.received);
  s.pending = round2(s.pending);
  s.extra = round2(s.extra);
  s.pendingDates = Array.from(new Set(s.pendingDates)).sort();
  s.unloggedDates = Array.from(new Set(s.unloggedDates)).sort();
  return s;
}

export function byEmployer(records: KhataRecord[], employers: Employer[]) {
  return Array.from(groups(records).entries())
    .map(([id, recs]) => ({
      employer: employers.find((e) => e.id === id) ?? null,
      summary: summarize(recs),
      lastDate: recs.map((r) => r.date).sort().pop() ?? '',
    }))
    .sort((a, b) => b.summary.pending - a.summary.pending || b.lastDate.localeCompare(a.lastDate));
}

export interface RecordNote { status?: DayStatus; paid?: number; applied?: number; extra?: number; unlogged?: string[] }

// Per-record status for list rows (paid / partly paid / pending; payment links and extras).
export function annotate(records: KhataRecord[]): Map<string, RecordNote> {
  const out = new Map<string, RecordNote>();
  for (const recs of groups(records).values()) {
    const { days, pays } = allocate(recs);
    days.forEach((d) => out.set(d.record.id, { status: d.status, paid: d.paid }));
    pays.forEach((p) => out.set(p.record.id, { applied: p.applied, extra: p.extra, unlogged: p.unlogged }));
  }
  return out;
}

export const sortRecords = (records: KhataRecord[]) =>
  [...records].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
