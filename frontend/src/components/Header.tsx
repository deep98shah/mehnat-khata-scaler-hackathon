import { useStore } from '../data/store';
import { tr } from '../i18n';
import type { Lang } from '../types';
import { CloudUpload, ShieldCheck, WifiOff } from 'lucide-react';

const LANGS: { id: Lang; label: string }[] = [
  { id: 'hi', label: 'हिंदी' },
  { id: 'gu', label: 'ગુજરાતી' },
  { id: 'en', label: 'English' },
];

export const Logo = () => (
  <svg viewBox="0 0 512 512" className="logo" data-testid="brand-logo" aria-hidden>
    <rect width="512" height="512" rx="112" fill="#B43B06" />
    <rect x="120" y="110" width="272" height="300" rx="28" fill="#FAF7F2" />
    <rect x="120" y="110" width="40" height="300" rx="14" fill="#8C2A02" />
    <g stroke="#B43B06" strokeWidth="16" strokeLinecap="round">
      <line x1="200" y1="180" x2="350" y2="180" />
      <line x1="200" y1="240" x2="330" y2="240" />
    </g>
    <rect x="236" y="276" width="64" height="96" rx="32" fill="#1A1714" />
    <path d="M212 332a56 56 0 0 0 112 0" fill="none" stroke="#1A1714" strokeWidth="14" strokeLinecap="round" />
  </svg>
);

function SyncChip() {
  const { online, pending, lang } = useStore();
  if (!online) return <span className="chip chip-warn" title={tr('offline', lang)} data-testid="sync-status-offline"><WifiOff size={13} /> {tr('offlineShort', lang)}{pending ? ` · ${pending} ${tr('pending', lang)}` : ''}</span>;
  if (pending) return <span className="chip" data-testid="sync-status-pending"><CloudUpload size={13} /> {pending} {tr('pending', lang)}</span>;
  return <span className="chip chip-ok" data-testid="sync-status-ok"><ShieldCheck size={13} /> {tr('synced', lang)}</span>;
}

export function Header() {
  const { lang, setLang } = useStore();
  return (
    <header className="header">
      <div className="brand">
        <Logo />
        <div>
          <h1 className="brand-name" data-testid="app-title">{tr('appName', lang)}</h1>
          <p className="tagline">{tr('tagline', lang)}</p>
        </div>
      </div>
      <div className="header-right">
        <div className="lang-switch" role="radiogroup" aria-label="Language" data-testid="language-selector">
          {LANGS.map((l) => (
            <button key={l.id} role="radio" aria-checked={lang === l.id} className={lang === l.id ? 'active' : ''}
              onClick={() => setLang(l.id)} data-testid={`lang-${l.id}`}>
              {l.label}
            </button>
          ))}
        </div>
        <SyncChip />
      </div>
    </header>
  );
}
