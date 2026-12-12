import { useEffect, useRef, useState } from 'react';
import { CloudUpload, Languages, WifiOff } from 'lucide-react';
import { useStore } from '../data/store';
import { tr } from '../i18n';
import type { Lang } from '../types';
import { AccountSheet, initialsOf } from './AccountSheet';

export const LANGS: { id: Lang; label: string; short: string }[] = [
  { id: 'hi', label: 'हिंदी', short: 'हि' },
  { id: 'gu', label: 'ગુજરાતી', short: 'ગુ' },
  { id: 'en', label: 'English', short: 'En' },
];

// A register: ruled page with a red margin line and an ink-blue pen stroke.
export const Logo = () => (
  <svg viewBox="0 0 512 512" className="logo" data-testid="brand-logo" aria-hidden>
    <rect width="512" height="512" rx="120" fill="#2343A6" />
    <rect x="124" y="104" width="264" height="304" rx="22" fill="#FFFFFF" />
    <line x1="176" y1="104" x2="176" y2="408" stroke="#C23A1E" strokeWidth="10" />
    <g stroke="#DDE2EA" strokeWidth="10">
      <line x1="124" y1="184" x2="388" y2="184" />
      <line x1="124" y1="256" x2="388" y2="256" />
      <line x1="124" y1="328" x2="388" y2="328" />
    </g>
    <g stroke="#1A2140" strokeWidth="18" strokeLinecap="round" fill="none">
      <path d="M212 226l22 22 44-48" />
      <line x1="292" y1="362" x2="356" y2="362" strokeWidth="10" />
      <line x1="292" y1="386" x2="356" y2="386" strokeWidth="10" />
    </g>
  </svg>
);

// Shown only when there is something to know: offline, waiting to sync, or refused by the server.
function SyncChip() {
  const { online, pending, rejected, lang } = useStore();
  if (rejected) return <span className="sync-chip" data-testid="sync-status-rejected"><WifiOff size={14} /> {rejected}</span>;
  if (!online) return <span className="sync-chip" title={tr('offline', lang)} data-testid="sync-status-offline"><WifiOff size={14} /> {tr('offlineShort', lang)}</span>;
  if (pending) return <span className="sync-chip" title={tr('pending', lang)} data-testid="sync-status-pending"><CloudUpload size={14} /> {pending}</span>;
  return null;
}

export function LangMenu({ onClose }: { onClose: () => void }) {
  const { lang, setLang } = useStore();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [onClose]);
  return (
    <div className="menu" role="radiogroup" aria-label={tr('language', lang)} ref={ref} data-testid="language-selector">
      {LANGS.map((l) => (
        <button key={l.id} role="radio" aria-checked={lang === l.id} onClick={() => { setLang(l.id); onClose(); }} data-testid={`lang-${l.id}`}>
          {l.label}
        </button>
      ))}
    </div>
  );
}

export function Header({ account = true }: { account?: boolean }) {
  const { lang, session, worker } = useStore();
  const [langOpen, setLangOpen] = useState(false);
  const [acctOpen, setAcctOpen] = useState(false);
  const short = LANGS.find((l) => l.id === lang)?.short;
  return (
    <header className="header">
      <div className="brand">
        <Logo />
        <h1 className="brand-name" data-testid="app-title">{tr('appName', lang)}</h1>
      </div>
      {session && <SyncChip />}
      <button className="header-btn" onClick={() => setLangOpen((o) => !o)} aria-label={tr('changeLang', lang)} aria-expanded={langOpen}
        data-testid="language-btn">
        <Languages size={17} /> {short}
      </button>
      {langOpen && <LangMenu onClose={() => setLangOpen(false)} />}
      {account && session && (
        <button className="header-btn avatar" onClick={() => setAcctOpen(true)} aria-label={tr('account', lang)} data-testid="account-btn">
          {initialsOf(worker.name.en || worker.phone)}
        </button>
      )}
      {acctOpen && <AccountSheet onClose={() => setAcctOpen(false)} />}
    </header>
  );
}
