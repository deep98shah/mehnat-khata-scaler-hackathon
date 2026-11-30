import type { Employer, KhataRecord } from '../types';

export interface Summary {
  earned: number;
  payments: number;
  advances: number;
  deductions: number;
  received: number;
  outstanding: number;
  credit: number;
  days: number;
  hours: number;
  shifts: number;
  units: number;
  workEntries: number;
}

export type Period = 'all' | 'month' | 'week' | 'today' | 'lastMonth';

export const round2 = (n: number) => Math.round(n * 100) / 100;

// Payments + advances count as received; reported deductions are kept separate and never reduce earnings.
export function summarize(records: KhataRecord[]): Summary {
  const s: Summary = { earned: 0, payments: 0, advances: 0, deductions: 0, received: 0, outstanding: 0, credit: 0,
    days: 0, hours: 0, shifts: 0, units: 0, workEntries: 0 };
  for (const r of records) {
    if (r.kind === 'work' && r.work) {
      s.earned += r.amount;
      s.workEntries++;
      const q = r.work.quantity;
      if (r.work.arrangement === 'daily') s.days += q;
      else if (r.work.arrangement === 'half_day') s.days += q * 0.5;
      else if (r.work.arrangement === 'hourly') s.hours += q;
      else if (r.work.arrangement === 'shift') s.shifts += q;
      else s.units += q;
    } else if (r.kind === 'payment') s.payments += r.amount;
    else if (r.kind === 'advance') s.advances += r.amount;
    else if (r.kind === 'deduction') s.deductions += r.amount;
  }
  s.received = s.payments + s.advances;
  s.outstanding = Math.max(0, round2(s.earned - s.received));
  s.credit = Math.max(0, round2(s.received - s.earned));
  return s;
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

export function byEmployer(records: KhataRecord[], employers: Employer[]) {
  const ids = Array.from(new Set(records.map((r) => r.employerId)));
  return ids
    .map((id) => ({
      employer: employers.find((e) => e.id === id) ?? null,
      summary: summarize(records.filter((r) => r.employerId === id)),
      lastDate: records.filter((r) => r.employerId === id).map((r) => r.date).sort().pop() ?? '',
    }))
    .sort((a, b) => b.summary.outstanding - a.summary.outstanding || b.lastDate.localeCompare(a.lastDate));
}

export const sortRecords = (records: KhataRecord[]) =>
  [...records].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
