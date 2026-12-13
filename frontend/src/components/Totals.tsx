import { useStore } from '../data/store';
import { summarize } from '../data/ledger';
import { money } from '../engine/format';
import { tr } from '../i18n';

// The ledger sum, as a munshi writes it: earned, minus received, equals pending, closed with a double rule.
export function Totals() {
  const { records, lang } = useStore();
  const s = summarize(records);
  return (
    <section className="ledger" data-testid="totals" aria-label={tr('recordsTitle', lang)}>
      <dl style={{ margin: 0 }}>
        <div className="ledger-row">
          <dt>{tr('earned', lang)}</dt>
          <dd className="amt" data-testid="metric-total-earnings">{money(s.earned)}</dd>
        </div>
        <div className="ledger-row">
          <dt>{tr('received', lang)}</dt>
          <dd className="amt" data-testid="metric-payments-received"><span className="sign">−</span>{money(s.received)}</dd>
        </div>
        <div className={`ledger-row ledger-total ${s.pending ? '' : 'settled'}`}>
          <dt>{tr('outstanding', lang)}</dt>
          <dd className="amt" data-testid="metric-outstanding-balance">{money(s.pending)}</dd>
        </div>
      </dl>
      {(s.extra > 0 || s.unlinked > 0) && (
        <ul className="ledger-notes">
          {s.unlinked > 0 && <li data-testid="metric-unlinked-received"><b>{money(s.unlinked)}</b> {tr('unlinkedMoney', lang)}</li>}
          {s.extra > 0 && <li data-testid="metric-extra-received"><b>{money(s.extra)}</b> {tr('credit', lang)}</li>}
        </ul>
      )}
    </section>
  );
}
