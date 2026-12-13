import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useStore } from '../data/store';
import { annotate, byEmployer, sortRecords, summarize } from '../data/ledger';
import { empName, money, monthTitle } from '../engine/format';
import { tr } from '../i18n';
import { RecordItem } from '../components/RecordItem';
import { Totals } from '../components/Totals';
import type { KhataRecord } from '../types';

const STOP = { hi: '।', gu: '.', en: '.' } as const;

function MonthLine() {
  const { records, lang } = useStore();
  const s = summarize(records, 'month');
  if (!s.days) return null;
  return (
    <p className="month-line" data-testid="work-stats-month">
      {tr('thisMonth', lang)} <b>{s.days} {tr('days', lang)}</b> {tr('worked', lang)}{STOP[lang]}{' '}
      {s.pendingDays + s.partialDays > 0 ? <><b>{s.pendingDays + s.partialDays}</b> {tr('daysDue', lang)}{STOP[lang]}</> : <>{tr('allPaid', lang)}{STOP[lang]}</>}
    </p>
  );
}

function EmployerBlocks() {
  const { records, employers, lang } = useStore();
  const notes = annotate(records);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="emp-list" data-testid="employer-balances-container">
      {byEmployer(records, employers).map(({ employer, summary: s }) => {
        const id = employer?.id ?? 'none';
        const mine = sortRecords(records.filter((r) => (r.employerId ?? 'none') === id));
        const isOpen = open === id;
        return (
          <div key={id} className={`emp-block ${isOpen ? 'open' : ''}`} data-testid={`employer-card-${id}`}>
            <button className="emp-head" onClick={() => setOpen(isOpen ? null : id)} aria-expanded={isOpen}>
              <span className="emp-left">
                <span className="emp-name">{empName(employer, lang)}</span>
                <span className="emp-sub">{tr('earned', lang)} {money(s.earned)}, {tr('received', lang)} {money(s.received)}</span>
              </span>
              {s.pending > 0 ? (
                <span className="emp-due" data-testid="employer-due">
                  <span className="amt">{money(s.pending)}</span>
                  <small>{tr('outstanding', lang)}</small>
                </span>
              ) : (
                <span className="emp-due settled">{tr('settled', lang)}</span>
              )}
              <ChevronDown size={20} className="emp-chev" />
            </button>
            {isOpen && (
              <ul className="register">
                {mine.map((r) => <RecordItem key={r.id} r={r} note={notes.get(r.id)} inEmployer />)}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ByDate() {
  const { records } = useStore();
  const notes = annotate(records);
  const months = new Map<string, KhataRecord[]>();
  for (const r of sortRecords(records)) months.set(r.date.slice(0, 7), [...(months.get(r.date.slice(0, 7)) ?? []), r]);
  const { lang } = useStore();
  return (
    <div data-testid="records-activity-list">
      {Array.from(months.entries()).map(([m, list]) => (
        <section key={m} className="month-group">
          <h3 className="month-head">{monthTitle(`${m}-01`, lang)}</h3>
          <ul className="register">
            {list.map((r) => <RecordItem key={r.id} r={r} note={notes.get(r.id)} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default function Records() {
  const { records, lang } = useStore();
  const [view, setView] = useState<'employer' | 'date'>('employer');
  return (
    <main className="page">
      <h2 className="page-title">{tr('recordsTitle', lang)}</h2>
      <Totals />
      <MonthLine />
      <div className="segmented" role="group">
        <button aria-pressed={view === 'employer'} onClick={() => setView('employer')} data-testid="view-by-employer">{tr('tabByEmployer', lang)}</button>
        <button aria-pressed={view === 'date'} onClick={() => setView('date')} data-testid="view-by-date">{tr('tabByDate', lang)}</button>
      </div>
      {!records.length ? <p className="empty">{tr('empty', lang)}</p> : view === 'employer' ? <EmployerBlocks /> : <ByDate />}
      <p className="disclaimer">{tr('disclaimer', lang)}</p>
    </main>
  );
}
