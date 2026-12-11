import { useState } from 'react';
import { BottomNav, type Tab } from './components/BottomNav';
import { Header } from './components/Header';
import { VoiceSheet, type SheetStart } from './components/VoiceSheet';
import { HindiModelSetup } from './components/HindiModelSetup';
import Home from './pages/Home';
import Ivr from './pages/Ivr';
import Records from './pages/Records';
import { useStore } from './data/store';

export default function App() {
  const { lang } = useStore();
  const [tab, setTab] = useState<Tab>('home');
  const [sheet, setSheet] = useState<SheetStart | null>(null);
  return (
    <div className={`shell lang-${lang}`}>
      <Header />
      {tab === 'home' && (
        <Home
          onMic={() => setSheet({ key: Date.now(), listen: true })}
          onExample={(text) => setSheet({ key: Date.now(), listen: false, text })}
          onViewAll={() => setTab('records')}
        />
      )}
      {tab === 'records' && <Records />}
      {tab === 'ivr' && <Ivr />}
      <BottomNav tab={tab} onChange={setTab} />
      <VoiceSheet start={sheet} onClose={() => setSheet(null)} />
      <HindiModelSetup lang={lang} />
    </div>
  );
}
