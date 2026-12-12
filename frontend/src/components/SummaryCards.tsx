import type { SummaryCard as Card } from '../engine/dialog';

// The confirmation slip: what will be written in the register, line by line.
export function SummaryCards({ cards }: { cards: Card[] }) {
  return (
    <div className="summary-cards" data-testid="voice-entry-summary-card">
      {cards.map((c, i) => (
        <div key={i} className={`summary summary-${c.kind}`} data-testid={`summary-card-${c.kind}`}>
          <div className="summary-head">{c.title}</div>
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
