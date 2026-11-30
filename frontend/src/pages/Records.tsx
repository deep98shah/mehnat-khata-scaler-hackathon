import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useStore } from '../data/store';
import { byEmployer, inPeriod, sortRecords, summarize } from '../data/ledger';
import { empName, money } from '../engine/format';
import { tr, type UIKey } from '../i18n';
import { RecordItem } from '../components/RecordItem';
import { Totals } from '../components/Totals';
import type { RecordKind } from '../types';

const FILTERS: { id: RecordKind | 'all'; key: UIKey }[] = [
  { id: 'all', key: 'fAll' }, { id: 'work', key: 'fWork' }, { id: 'payment', key: 'fPayment' },
  { id: 'advance', key: 'fAdvance' }, { id: 'deduction', key: 'fDeduction' },
];

function WorkStats() {
  const { records, lang } = useStore();
  const rows = [
    { label: tr('thisMonth', lang), s: summarize(records.filter((r) => inPeriod(r.date, 'month'))), id: 'month' },
    { label: tr('allTime', lang), s: summarize(records), id: 'all' },
  ];
  return (
    <section className="card">
      <div className="section-title">{tr('workDone', lang)}</div>
      {rows.map(({ label, s, id }) => (
        <div key={id} className="stat-row" data-testid={`work-stats-${id}`}>
          <span className="stat-label">{label}</span>
          <span><b>{s.days}</b> {tr('days', lang)}</span>
          <span><b>{s.hours}</b> {tr('hours', lang)}</span>
          <span><b>{s.shifts}</b> {tr('shifts', lang)}</span>
          <span><b>{s.units}</b> {tr('pieces', lang)}</span>
        </div>
      ))}
    </section>
  );
}

function EmployerBalances() {
  const { records, employers, lang } = useStore();
  return (
    <section>
      <div className="section-title">{tr('byEmployer', lang)}</div>
      <div className="emp-grid" data-testid="employer-balances-container">
        {byEmployer(records, employers).map(({ employer, summary: s }) => (
          <div key={employer?.id ?? 'none'} className="emp-card" data-testid={`employer-card-${employer?.id ?? 'none'}`}>
            <div className="emp-head">
              <span className="emp-name">{empName(employer, lang)}</span>
              {s.outstanding > 0 ? <span className="pill pill-due" data-testid="employer-due">{tr('due', lang)} {money(s.outstanding)}</span>
                : s.credit > 0 ? <span className="pill pill-credit" data-testid="employer-credit">{tr('creditShort', lang)} +{money(s.credit)}</span>
                  : <span className="pill pill-ok">{tr('settled', lang)}</span>}
            </div>
            <div className="emp-nums">
              <span>{tr('earned', lang)}: <b>{money(s.earned)}</b></span>
              <span>{tr('received', lang)}: <b>{money(s.received)}</b></span>
              {s.advances > 0 && <span>{tr('advances', lang)}: <b>{money(s.advances)}</b></span>}
              {s.deductions > 0 && <span className="ded">{tr('deductionsReported', lang)}: <b>{money(s.deductions)}</b></span>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function Records() {
  const { records, lang, deleteRecord, reset } = useStore();
  const [filter, setFilter] = useState<RecordKind | 'all'>('all');
  const [confirmReset, setConfirmReset] = useState(false);
  const list = sortRecords(records).filter((r) => filter === 'all' || r.kind === filter);
  return (
    <main className="page">
      <h2 className="page-title">{tr('recordsTitle', lang)}</h2>
      <Totals />
      <WorkStats />
      <EmployerBalances />
      <section>
        <div className="section-title">{tr('allRecords', lang)}</div>
        <div className="filters">
          {FILTERS.map((f) => (
            <button key={f.id} className={filter === f.id ? 'active' : ''} onClick={() => setFilter(f.id)} data-testid={`filter-btn-${f.id}`}>
              {tr(f.key, lang)}
            </button>
          ))}
        </div>
        <ul className="record-list" data-testid="records-activity-list">
          {list.map((r) => <RecordItem key={r.id} r={r} onDelete={deleteRecord} />)}
        </ul>
        {!list.length && <p className="empty">{tr('empty', lang)}</p>}
      </section>
      <p className="disclaimer">{tr('disclaimer', lang)}</p>
      <button className="btn btn-outline-danger" onClick={() => setConfirmReset(true)} data-testid="reset-demo-data-btn">
        <RotateCcw size={16} /> {tr('reset', lang)}
      </button>
      {confirmReset && (
        <div className="modal-backdrop" onClick={() => setConfirmReset(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} data-testid="reset-confirm-modal">
            <p>{tr('resetConfirm', lang)}</p>
            <div className="confirm-row">
              <button className="btn btn-danger" onClick={() => { reset(); setConfirmReset(false); }} data-testid="reset-confirm-yes-btn">{tr('resetYes', lang)}</button>
              <button className="btn btn-no" onClick={() => setConfirmReset(false)} data-testid="reset-confirm-cancel-btn">{tr('cancel', lang)}</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
