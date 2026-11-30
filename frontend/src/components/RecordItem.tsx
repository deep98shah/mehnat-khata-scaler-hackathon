import { useState } from 'react';
import { CircleMinus, HandCoins, Hammer, IndianRupee, Phone, Trash2 } from 'lucide-react';
import type { KhataRecord } from '../types';
import { useStore } from '../data/store';
import { dateLabel, empName, KIND_LABEL, METHOD_LABEL, money, perLabel, qtyLabel } from '../engine/format';
import { tr } from '../i18n';

const ICON = { work: Hammer, payment: IndianRupee, advance: HandCoins, deduction: CircleMinus };

export function RecordItem({ r, onDelete }: { r: KhataRecord; onDelete?: (id: string) => void }) {
  const { employers, lang } = useStore();
  const [confirming, setConfirming] = useState(false);
  const Icon = ICON[r.kind];
  const emp = employers.find((e) => e.id === r.employerId);
  const detail = r.work
    ? `${qtyLabel(r.work.arrangement, r.work.quantity, lang)} × ${money(r.work.rate)}${perLabel(r.work.arrangement, lang)}${r.work.workType ? ` · ${r.work.workType}` : ''}`
    : [KIND_LABEL[r.kind][lang], r.method ? METHOD_LABEL[r.method][lang] : '', r.note ?? ''].filter(Boolean).join(' · ');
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
          <span className="tag">{tr('workerReported', lang)}</span>
        </div>
      </div>
      <div className="record-right">
        <strong className="record-amount" data-testid={`record-amount-${r.id}`}>
          {r.kind === 'work' ? '+' : r.kind === 'deduction' ? '−' : ''}{money(r.amount)}
        </strong>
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
