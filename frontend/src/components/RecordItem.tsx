import { useState } from 'react';
import { Phone, Trash2, X } from 'lucide-react';
import type { KhataRecord, Lang } from '../types';
import type { DayStatus, RecordNote } from '../data/ledger';
import { useStore } from '../data/store';
import { dateLabel, dateParts, datesLabel, empName, METHOD_LABEL, money, STATUS_LABEL } from '../engine/format';
import { tr } from '../i18n';

// Register marks: ✓ paid (filled), ◐ partly paid (half), ○ pending (open ring). Always shown with a word.
export function StatusMark({ status, size = 16 }: { status: DayStatus; size?: number }) {
  const c = { paid: 'var(--paid)', partial: 'var(--part)', pending: 'var(--due)' }[status];
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 16 16" aria-hidden>
      {status === 'paid' && <><circle cx="8" cy="8" r="7.5" fill={c} /><path d="M4.6 8.2l2.2 2.2 4.6-4.8" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></>}
      {status === 'partial' && <><circle cx="8" cy="8" r="6.6" fill="none" stroke={c} strokeWidth="1.8" /><path d="M8 1.4a6.6 6.6 0 0 0 0 13.2z" fill={c} /></>}
      {status === 'pending' && <circle cx="8" cy="8" r="6.6" fill="none" stroke={c} strokeWidth="1.8" />}
    </svg>
  );
}

const fromEmp = (name: string, lang: Lang) => ({ hi: `${name} से मिले`, gu: `${name} પાસેથી મળ્યા`, en: `From ${name}` })[lang];
export const forWorkText = (dates: string[], lang: Lang) =>
  ({ hi: `${datesLabel(dates, lang)} के काम के`, gu: `${datesLabel(dates, lang)}ના કામના`, en: `For work on ${datesLabel(dates, lang)}` })[lang];

function DateCell({ date }: { date: string }) {
  const { lang } = useStore();
  const p = dateParts(date, lang);
  return (
    <span className="reg-date" aria-label={dateLabel(date, lang)}>
      {p.word ? <span className="word">{p.word}</span> : <><b>{p.day}</b><span>{p.month}</span></>}
    </span>
  );
}

// One ruled line of the register. Tap opens the details (and delete).
// inEmployer: shown inside one employer's card, so the title names the entry, not the employer.
export function RecordItem({ r, note, showDate = true, inEmployer = false }: { r: KhataRecord; note?: RecordNote; showDate?: boolean; inEmployer?: boolean }) {
  const { employers, lang } = useStore();
  const [open, setOpen] = useState(false);
  const emp = empName(employers.find((e) => e.id === r.employerId), lang);
  const work = r.kind === 'work';
  const status = note?.status;
  const detail = work
    ? status === 'partial' ? `${money(note?.paid ?? 0)} ${tr('received', lang)}, ${money(r.amount - (note?.paid ?? 0))} ${tr('outstanding', lang)}` : ''
    : r.forDates?.length ? forWorkText(r.forDates, lang) : tr('notLinked', lang);
  return (
    <li className={`reg-row reg-${r.kind}`} data-testid={`record-item-${r.id}`}>
      <button className={`reg-btn ${showDate ? '' : 'nodate'}`} onClick={() => setOpen(true)}>
        {showDate && <DateCell date={r.date} />}
        <span className="reg-main">
          <span className="reg-title">
            {inEmployer ? tr(work ? 'workTitle' : 'payTitle', lang) : work ? emp : fromEmp(emp, lang)}
            {r.source === 'ivr' && <span className="tag-ivr"><Phone size={11} /> {tr('viaIvr', lang)}</span>}
          </span>
          {detail && <span className="reg-detail">{detail}</span>}
        </span>
        <span className="reg-right">
          <span className="amt reg-amt" data-testid={`record-amount-${r.id}`}>{money(r.amount)}</span>
          {work && status && (
            <span className={`reg-status st-${status}`} data-testid={`record-status-${r.id}`}><StatusMark status={status} /> {STATUS_LABEL[status][lang]}</span>
          )}
          {!work && !!note?.unlinked && <span className="reg-status st-info" data-testid={`record-unlinked-${r.id}`}>{money(note.unlinked)} {tr('notLogged', lang)}</span>}
          {!work && !!note?.extra && <span className="reg-status st-info" data-testid={`record-extra-${r.id}`}>+{money(note.extra)} {tr('credit', lang)}</span>}
        </span>
      </button>
      {open && <RecordSheet r={r} note={note} onClose={() => setOpen(false)} />}
    </li>
  );
}

function RecordSheet({ r, note, onClose }: { r: KhataRecord; note?: RecordNote; onClose: () => void }) {
  const { employers, lang, deleteRecord } = useStore();
  const [confirming, setConfirming] = useState(false);
  const emp = empName(employers.find((e) => e.id === r.employerId), lang);
  const rows: [string, string][] = r.kind === 'work'
    ? [
        [tr('lblDate', lang), dateLabel(r.date, lang)],
        [tr('lblEmployer', lang), emp],
        [tr('lblWage', lang), money(r.amount)],
        [tr('received', lang), money(note?.paid ?? 0)],
        [tr('outstanding', lang), money(Math.max(0, r.amount - (note?.paid ?? 0)))],
      ]
    : [
        [tr('lblDate', lang), dateLabel(r.date, lang)],
        [tr('lblEmployer', lang), emp],
        [tr('lblAmount', lang), money(r.amount)],
        [tr('lblFor', lang), r.forDates?.length ? datesLabel(r.forDates, lang) : tr('notLinked', lang)],
        ...(note?.unlinked ? [[tr('unlinkedMoney', lang), money(note.unlinked)] as [string, string]] : []),
        ...(note?.extra ? [[tr('credit', lang), money(note.extra)] as [string, string]] : []),
        ...(r.method ? [[tr('lblMethod', lang), METHOD_LABEL[r.method][lang]] as [string, string]] : []),
      ];
  rows.push([tr('lblSource', lang), r.source === 'ivr' ? tr('srcIvr', lang) : tr('srcApp', lang)]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet short" role="dialog" aria-label={tr('details', lang)} onClick={(e) => e.stopPropagation()} data-testid={`record-sheet-${r.id}`}>
        <div className="sheet-head">
          <span className="sheet-title">{r.kind === 'work' ? tr('workTitle', lang) : tr('payTitle', lang)}</span>
          <button className="icon-btn" onClick={onClose} aria-label={tr('close', lang)}><X size={22} /></button>
        </div>
        <div className="sheet-body">
          {r.kind === 'work' && note?.status && (
            <span className={`reg-status big st-${note.status}`}><StatusMark status={note.status} size={20} /> {STATUS_LABEL[note.status][lang]}</span>
          )}
          <dl className="detail-list">
            {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          {!confirming ? (
            <button className="btn btn-outline-danger" onClick={() => setConfirming(true)} data-testid={`record-delete-${r.id}`}><Trash2 size={18} /> {tr('delete', lang)}</button>
          ) : (
            <div className="confirm-row">
              <button className="btn btn-danger" onClick={() => { deleteRecord(r.id); onClose(); }} data-testid={`record-delete-confirm-${r.id}`}>{tr('confirmDelete', lang)}</button>
              <button className="btn btn-no" onClick={() => setConfirming(false)}>{tr('cancel', lang)}</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
