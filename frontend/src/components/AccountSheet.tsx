import { useState } from 'react';
import { createPortal } from 'react-dom';
import { CloudUpload, LogOut, RotateCcw, ShieldCheck, WifiOff, X } from 'lucide-react';
import { useStore } from '../data/store';
import { tr } from '../i18n';
import { LANGS } from './Header';

export const initialsOf = (label: string) => label.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();

// Who is signed in, language, sync state, and account actions (log out; demo reset for the demo account).
export function AccountSheet({ onClose }: { onClose: () => void }) {
  const { worker, session, lang, setLang, logout, isDemo, resetDemo, online, pending, rejected } = useStore();
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const guest = !!session?.worker.guest;
  const occupation = [worker.occupation[lang], worker.place[lang]].filter(Boolean).join(', ');
  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet short" role="dialog" aria-label={tr('account', lang)} onClick={(e) => e.stopPropagation()} data-testid="account-sheet">
        <div className="sheet-head">
          <span className="sheet-title">{tr('account', lang)}</span>
          <button className="icon-btn" onClick={onClose} aria-label={tr('close', lang)}><X size={22} /></button>
        </div>
        <div className="sheet-body">
          <div className="acct-who" data-testid="account-profile">
            <div className="acct-avatar" aria-hidden>{initialsOf(worker.name.en || worker.phone)}</div>
            <div>
              <div className="acct-name">{worker.name[lang]}</div>
              {occupation && <div className="acct-meta">{occupation}</div>}
              <div className="acct-meta" data-testid="worker-phone">{[worker.phone, isDemo ? tr('demoAccount', lang) : guest ? tr('guestAccount', lang) : ''].filter(Boolean).join(', ')}</div>
            </div>
          </div>

          <div className="acct-group">
            <h3>{tr('language', lang)}</h3>
            <div className="lang-options" role="radiogroup" aria-label={tr('language', lang)}>
              {LANGS.map((l) => (
                <button key={l.id} role="radio" aria-checked={lang === l.id} onClick={() => setLang(l.id)}>{l.label}</button>
              ))}
            </div>
          </div>

          <p className="acct-status" data-testid="sync-status">
            {rejected ? <><WifiOff size={16} /> {rejected} {tr('rejectedSync', lang)}</>
              : !online ? <><WifiOff size={16} /> {tr('offline', lang)}</>
              : pending ? <><CloudUpload size={16} /> {pending} {tr('pending', lang)}</>
              : <><ShieldCheck size={16} /> {tr('syncOk', lang)}</>}
          </p>
          <p className="acct-note" data-testid="ai-note">{tr('aiNote', lang)}</p>

          {isDemo && !confirmReset && (
            <button className="btn btn-quiet" onClick={() => setConfirmReset(true)} data-testid="reset-demo-data-btn"><RotateCcw size={18} /> {tr('reset', lang)}</button>
          )}
          {confirmReset && (
            <div data-testid="reset-confirm-modal">
              <p className="muted">{tr('resetConfirm', lang)}</p>
              <div className="confirm-row">
                <button className="btn btn-danger" onClick={() => { resetDemo(); setConfirmReset(false); onClose(); }} data-testid="reset-confirm-yes-btn">{tr('resetYes', lang)}</button>
                <button className="btn btn-no" onClick={() => setConfirmReset(false)} data-testid="reset-confirm-cancel-btn">{tr('cancel', lang)}</button>
              </div>
            </div>
          )}
          {confirmLogout ? (
            <div data-testid="guest-logout-confirm">
              <p className="muted">{tr('guestLogoutWarn', lang)}</p>
              <div className="confirm-row">
                <button className="btn btn-danger" onClick={logout} data-testid="guest-logout-yes-btn">{tr('guestLogoutYes', lang)}</button>
                <button className="btn btn-no" onClick={() => setConfirmLogout(false)}>{tr('cancel', lang)}</button>
              </div>
            </div>
          ) : (
            // A guest's account can't be opened again after logging out, so ask first. A demo copy is
            // recreated with fresh demo data on the next visit, so it needs no warning.
            <button className="btn btn-outline-danger" onClick={guest && !isDemo ? () => setConfirmLogout(true) : logout} data-testid="logout-btn"><LogOut size={18} /> {tr('logout', lang)}</button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
