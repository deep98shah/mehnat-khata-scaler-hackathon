import type { SummaryCard as Card } from '../engine/dialog';
import { useStore } from '../data/store';
import { tr } from '../i18n';

export function SummaryCards({ cards }: { cards: Card[] }) {
  const { lang } = useStore();
  return (
    <div className="summary-cards" data-testid="voice-entry-summary-card">
      {cards.map((c, i) => (
        <div key={i} className={`summary summary-${c.kind}`} data-testid={`summary-card-${c.kind}`}>
          <div className="summary-head">
            <span>{c.title}</span>
            <span className="tag">{tr('workerReported', lang)}</span>
          </div>
          <dl>
            {c.lines.map(([k, v]) => (
              <div key={k} className="summary-row">
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}
