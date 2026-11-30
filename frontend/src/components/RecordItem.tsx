import { useState } from 'react';
import { Hammer, IndianRupee, Phone, Trash2 } from 'lucide-react';
import type { KhataRecord } from '../types';
import type { RecordNote } from '../data/ledger';
import { useStore } from '../data/store';
import { dateLabel, datesLabel, empName, METHOD_LABEL, money, STATUS_LABEL } from '../engine/format';
import { tr } from '../i18n';

function Badges({ r, note }: { r: KhataRecord; note?: RecordNote }) {
  const { lang } = useStore();
  if (r.kind === 'work' && note?.status) {
    return <span className={`badge badge-${note.status}`} data-testid={`record-status-${r.id}`}>{STATUS_LABEL[note.status][lang]}</span>;
  }
  return (
    <>
      {!!note?.extra && <span className="badge badge-extra" data-testid={`record-extra-${r.id}`}>+{money(note.extra)} {tr('extraShort', lang)}</span>}
      {!!note?.unlogged?.length && <span className="badge badge-unlogged">{STATUS_LABEL.unlogged[lang]}</span>}
    </>
  );
}

export function RecordItem({ r, note, onDelete }: { r: KhataRecord; note?: RecordNote; onDelete?: (id: string) => void }) {
  const { employers, lang } = useStore();
  const [confirming, setConfirming] = useState(false);
  const Icon = r.kind === 'work' ? Hammer : IndianRupee;
  const emp = employers.find((e) => e.id === r.employerId);
  const detail = r.kind === 'work'
    ? `${tr('perDay', lang)} ${money(r.amount)}${note?.status === 'partial' ? ` · ${tr('received', lang)} ${money(note.paid ?? 0)}` : ''}`
    : [r.forDates?.length ? `${tr('forWork', lang)}: ${datesLabel(r.forDates, lang)}` : tr('notLinked', lang), r.method ? METHOD_LABEL[r.method][lang] : '']
      .filter(Boolean).join(' · ');
  return (
    <li className={`record record-${r.kind}`} data-testid={`record-item-${r.id}`}>
      <span className="record-icon"><Icon size={18} /></span>
      <div className="record-main">
        <div className="record-title">
          {empName(emp, lang)}
          {r.source === 'ivr' && <span className="tag tag-ivr"><Phone size={10} /> {tr('viaIvr', lang)}</span>}
        </div>
        <div className="record-detail">{detail}</div>
        <div className="record-meta">
          <span>{dateLabel(r.date, lang)}</span>
          <Badges r={r} note={note} />
          <span className="tag">{tr('workerReported', lang)}</span>
        </div>
      </div>
      <div className="record-right">
        <strong className="record-amount" data-testid={`record-amount-${r.id}`}>{r.kind === 'work' ? '+' : ''}{money(r.amount)}</strong>
        {onDelete && (confirming ? (
          <button className="link-danger" onClick={() => onDelete(r.id)} data-testid={`record-delete-confirm-${r.id}`}>{tr('confirmDelete', lang)}</button>
        ) : (
          <button className="icon-btn" aria-label={tr('delete', lang)} onClick={() => setConfirming(true)} data-testid={`record-delete-${r.id}`}>
            <Trash2 size={15} />
          </button>
        ))}
      </div>
    </li>
  );
}
