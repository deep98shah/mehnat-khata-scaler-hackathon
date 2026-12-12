import { useState } from 'react';
import { BottomNav, type Tab } from './components/BottomNav';
import { Header } from './components/Header';
import { VoiceSheet, type SheetStart } from './components/VoiceSheet';
import Home from './pages/Home';
import Ivr from './pages/Ivr';
import Records from './pages/Records';
import Login from './pages/Login';
import { useStore } from './data/store';
import { primeSpeech } from './voice/speech';

export default function App() {
  const { lang, session } = useStore();
  const [tab, setTab] = useState<Tab>('home');
  const [sheet, setSheet] = useState<SheetStart | null>(null);
  if (!session) return <Login />;
  return (
    <div className={`shell lang-${lang}`}>
      <Header />
      {tab === 'home' && (
        <Home
          onMic={() => { primeSpeech(); setSheet({ key: Date.now(), listen: true }); }}
          onExample={(text) => { primeSpeech(); setSheet({ key: Date.now(), listen: false, text }); }}
          onViewAll={() => setTab('records')}
        />
      )}
      {tab === 'records' && <Records />}
      {tab === 'ivr' && <Ivr />}
      <BottomNav tab={tab} onChange={setTab} />
      <VoiceSheet start={sheet} onClose={() => setSheet(null)} />
    </div>
  );
}
