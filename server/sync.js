// Applies a worker's queued offline operations to their records, validating each one.
// Pure functions: storage loads the worker's state, calls applyOps, and saves the result in one transaction.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isMoney = (n) => Number.isInteger(n) && n > 0;
const isId = (s) => typeof s === 'string' && s.length > 0 && s.length <= 100;
const isActiveWork = (r) => r.kind === 'work' && (!r.work || r.work.arrangement === 'daily');

function checkEmployer(e) {
  if (!e || !isId(e.id) || typeof e.name !== 'string' || !e.name.trim() || e.name.length > 100) return 'bad-employer';
  return null;
}

// Returns an error code, or null if the record may be saved into `state`.
export function checkRecord(r, state) {
  if (!r || !isId(r.id)) return 'bad-id';
  if (r.kind !== 'work' && r.kind !== 'payment') return 'bad-kind';
  if (typeof r.date !== 'string' || !ISO_DATE.test(r.date)) return 'bad-date';
  if (!isMoney(r.amount)) return 'bad-amount';
  if (!isId(r.employerId) || !state.employers.some((e) => e.id === r.employerId)) return 'unknown-employer';
  const others = state.records.filter((x) => x.id !== r.id);
  if (r.kind === 'work') {
    // One workday = one date + one employer.
    if (isActiveWork(r) && others.some((x) => isActiveWork(x) && x.employerId === r.employerId && x.date === r.date)) return 'duplicate-workday';
    return null;
  }
  const allocs = Array.isArray(r.allocations) ? r.allocations : null;
  if (!allocs) return 'missing-allocations';
  if (!Array.isArray(r.forDates) || !r.forDates.length || !r.forDates.every((d) => ISO_DATE.test(d))) return 'missing-work-dates';
  const unlinked = r.unlinked ?? 0;
  const extra = r.extra ?? 0;
  if (![unlinked, extra].every((n) => Number.isInteger(n) && n >= 0)) return 'bad-split';
  const allocated = allocs.reduce((s, a) => s + (isMoney(a?.amount) ? a.amount : NaN), 0);
  if (Number.isNaN(allocated) || allocated + unlinked + extra !== r.amount) return 'bad-split';
  // Each allocation must point at this employer's workday and never take it above its wage.
  for (const a of allocs) {
    const day = others.find((x) => x.id === a.workdayId);
    if (!day || day.kind !== 'work' || day.employerId !== r.employerId) return 'bad-allocation';
    const before = others.filter((x) => x.kind === 'payment')
      .flatMap((x) => x.allocations ?? []).filter((y) => y.workdayId === a.workdayId).reduce((s, y) => s + y.amount, 0);
    const here = allocs.filter((y) => y.workdayId === a.workdayId).reduce((s, y) => s + y.amount, 0);
    if (before + here > day.amount) return 'over-allocated';
  }
  return null;
}

/**
 * ops: [{ type: 'upsert', employers, records } | { type: 'deleteRecord', id } | { type: 'replace', state }].
 * Records are forced to this worker. 'replace' is allowed only for the demo account (reset demo data).
 * Returns the new state plus the ops that were rejected and why; accepted ops are kept.
 */
export function applyOps(state, ops, worker) {
  let s = { employers: [...state.employers], records: [...state.records] };
  const rejected = [];
  ops.forEach((op, index) => {
    const reject = (reason, id) => rejected.push({ index, reason, ...(id ? { id } : {}) });
    if (op?.type === 'replace') {
      if (!worker.isDemo) return reject('replace-not-allowed');
      const next = { employers: [], records: [] };
      for (const e of op.state?.employers ?? []) if (!checkEmployer(e)) next.employers.push({ ...e, workerId: worker.id });
      // Work first, then payments in recorded order, so allocations are checked against their workdays.
      const recs = [...(op.state?.records ?? [])].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'work' ? -1 : 1));
      for (const r of recs) {
        const rec = { ...r, workerId: worker.id };
        if (!checkRecord(rec, next)) next.records.push(rec);
      }
      s = next;
      return;
    }
    if (op?.type === 'deleteRecord') {
      s.records = s.records.filter((r) => r.id !== op.id);
      return;
    }
    if (op?.type !== 'upsert') return reject('bad-op');
    const employers = (op.employers ?? []).map((e) => ({ ...e, workerId: worker.id }));
    const badEmp = employers.find((e) => checkEmployer(e));
    if (badEmp) return reject('bad-employer', badEmp.id);
    // An upsert is all-or-nothing: a payment and the workdays it pays are saved together.
    const next = {
      employers: [...s.employers.filter((e) => !employers.some((x) => x.id === e.id)), ...employers],
      records: [...s.records],
    };
    const recs = [...(op.records ?? [])].map((r) => ({ ...r, workerId: worker.id }))
      .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'work' ? -1 : 1));
    for (const r of recs) {
      const err = checkRecord(r, next);
      if (err) return reject(err, r.id);
      next.records = [...next.records.filter((x) => x.id !== r.id), r];
    }
    s = next;
  });
  return { state: s, rejected };
}
