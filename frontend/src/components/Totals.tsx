import { useStore } from '../data/store';
import { summarize } from '../data/ledger';
import { money } from '../engine/format';
import { tr } from '../i18n';

export function Totals() {
  const { records, lang } = useStore();
  const s = summarize(records);
  return (
    <section className="totals" data-testid="totals">
      <div className="metric metric-earn">
        <span className="metric-label">{tr('earned', lang)}</span>
        <strong data-testid="metric-total-earnings">{money(s.earned)}</strong>
      </div>
      <div className="metric metric-paid">
        <span className="metric-label">{tr('received', lang)}</span>
        <strong data-testid="metric-payments-received">{money(s.received)}</strong>
        {s.advances > 0 && <small data-testid="metric-advance-included">{tr('inclAdvance', lang)} {money(s.advances)}</small>}
      </div>
      {s.credit > 0 ? (
        <div className="metric metric-credit">
          <span className="metric-label">{tr('credit', lang)}</span>
          <strong data-testid="metric-outstanding-balance">+{money(s.credit)}</strong>
        </div>
      ) : (
        <div className="metric metric-due">
          <span className="metric-label">{tr('outstanding', lang)}</span>
          <strong data-testid="metric-outstanding-balance">{money(s.outstanding)}</strong>
        </div>
      )}
    </section>
  );
}
