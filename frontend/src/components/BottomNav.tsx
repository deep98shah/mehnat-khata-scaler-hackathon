import { BookOpen, Home, PhoneCall } from 'lucide-react';
import { useStore } from '../data/store';
import { tr } from '../i18n';

export type Tab = 'home' | 'records' | 'ivr';

export function BottomNav({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const { lang } = useStore();
  const items = [
    { id: 'home' as const, icon: Home, label: tr('navHome', lang) },
    { id: 'records' as const, icon: BookOpen, label: tr('navRecords', lang) },
    { id: 'ivr' as const, icon: PhoneCall, label: tr('navIvr', lang) },
  ];
  return (
    <nav className="bottom-nav">
      {items.map(({ id, icon: Icon, label }) => (
        <button key={id} className={tab === id ? 'active' : ''} onClick={() => onChange(id)} data-testid={`bottom-nav-${id}`}>
          <Icon size={22} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
