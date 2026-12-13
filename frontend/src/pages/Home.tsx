import { Mic, MessageSquareText } from 'lucide-react';
import { useStore } from '../data/store';
import { annotate, sortRecords } from '../data/ledger';
import { empName } from '../engine/format';
import { EXAMPLES, tr } from '../i18n';
import { RecordItem } from '../components/RecordItem';
import { Totals } from '../components/Totals';
import { WorkerStrip } from '../components/WorkerStrip';
import { HindiModelSetup } from '../components/HindiModelSetup';
import { VoiceTip } from '../components/VoiceTip';

export default function Home({ onMic, onExample, onViewAll }: { onMic: () => void; onExample: (t: string) => void; onViewAll: () => void }) {
  const { lang, employers, records } = useStore();
  const examples = EXAMPLES[lang](empName(employers[0], lang).split(' (')[0]);
  const recent = sortRecords(records).slice(0, 5);
  const notes = annotate(records);
  return (
    <main className="page">
      <WorkerStrip />
      <Totals />
      <section className="mic-zone">
        <button className="mic-btn" onClick={onMic} data-testid="voice-record-mic-button" aria-label={tr('micLabel', lang)}>
          <Mic size={52} strokeWidth={2.2} />
        </button>
        <div className="mic-label" data-testid="mic-label">{tr('micLabel', lang)}</div>
        <p className="mic-hint">{tr('micHint', lang)}</p>
      </section>
      <HindiModelSetup lang={lang} />
      <VoiceTip lang={lang} />
      <section className="examples">
        <h2 className="section-title">{tr('tryThese', lang)}</h2>
        {examples.map((e, i) => (
          <button key={i} className="example" onClick={() => onExample(e)} data-testid={`utterance-sample-${i}`}>
            <MessageSquareText size={20} /> {e}
          </button>
        ))}
      </section>
      <section>
        <div className="section-row">
          <h2 className="section-title">{tr('recent', lang)}</h2>
          {recent.length > 0 && <button className="link" onClick={onViewAll} data-testid="recent-view-all-btn">{tr('viewAll', lang)}</button>}
        </div>
        {recent.length ? (
          <ul className="register" data-testid="recent-activity-container">
            {recent.map((r) => <RecordItem key={r.id} r={r} note={notes.get(r.id)} />)}
          </ul>
        ) : (
          <p className="empty" data-testid="recent-activity-empty">{tr('empty', lang)}</p>
        )}
      </section>
      <p className="disclaimer">{tr('disclaimer', lang)}</p>
    </main>
  );
}
