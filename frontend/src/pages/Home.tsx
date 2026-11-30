import { Mic } from 'lucide-react';
import { useStore } from '../data/store';
import { annotate, sortRecords } from '../data/ledger';
import { empName } from '../engine/format';
import { EXAMPLES, tr } from '../i18n';
import { RecordItem } from '../components/RecordItem';
import { Totals } from '../components/Totals';
import { WorkerCard } from '../components/WorkerCard';

export default function Home({ onMic, onExample, onViewAll }: { onMic: () => void; onExample: (t: string) => void; onViewAll: () => void }) {
  const { lang, employers, records } = useStore();
  const examples = EXAMPLES[lang](empName(employers[0], lang).split(' (')[0]);
  const recent = sortRecords(records).slice(0, 5);
  const notes = annotate(records);
  return (
    <main className="page">
      <WorkerCard />
      <Totals />
      <section className="mic-zone">
        <button className="mic-btn" onClick={onMic} data-testid="voice-record-mic-button" aria-label={tr('micLabel', lang)}>
          <span className="mic-ring" />
          <span className="mic-ring r2" />
          <Mic size={56} strokeWidth={2.4} />
        </button>
        <div className="mic-label" data-testid="mic-label">{tr('micLabel', lang)}</div>
        <p className="mic-hint">{tr('micHint', lang)}</p>
      </section>
      <section className="examples">
        <div className="section-title">{tr('tryThese', lang)}</div>
        {examples.map((e, i) => (
          <button key={i} className="example" onClick={() => onExample(e)} data-testid={`utterance-sample-${i}`}>
            “{e}”
          </button>
        ))}
      </section>
      <section className="recent">
        <div className="section-row">
          <div className="section-title">{tr('recent', lang)}</div>
          <button className="link" onClick={onViewAll} data-testid="recent-view-all-btn">{tr('viewAll', lang)}</button>
        </div>
        {recent.length ? (
          <ul className="record-list" data-testid="recent-activity-container">
            {recent.map((r) => <RecordItem key={r.id} r={r} note={notes.get(r.id)} />)}
          </ul>
        ) : (
          <p className="empty" data-testid="recent-activity-empty">{tr('empty', lang)}</p>
        )}
        <p className="disclaimer">{tr('disclaimer', lang)}</p>
      </section>
    </main>
  );
}
