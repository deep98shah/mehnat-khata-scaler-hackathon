import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useStore } from '../data/store';
import { tr } from '../i18n';
import { AccountSheet, initialsOf } from './AccountSheet';

// Who this khata belongs to, at the top of Home. Full profile (phone, language, log out) opens on tap.
export function WorkerStrip() {
  const { worker, lang } = useStore();
  const [open, setOpen] = useState(false);
  const meta = [worker.occupation[lang], worker.place[lang]].filter(Boolean).join(', ');
  return (
    <>
      <button className="worker-strip" onClick={() => setOpen(true)} aria-label={tr('account', lang)} data-testid="worker-card">
        <span className="ws-avatar" aria-hidden>{initialsOf(worker.name.en || worker.phone)}</span>
        <span className="ws-text">
          <span className="ws-name" data-testid="worker-name">{worker.name[lang]}</span>
          {meta && <span className="ws-meta" data-testid="worker-occupation">{meta}</span>}
        </span>
        <ChevronRight size={20} className="ws-chev" />
      </button>
      {open && <AccountSheet onClose={() => setOpen(false)} />}
    </>
  );
}
