/**
 * @file Closure summary
 * @description What a site closure did, first on the agreement's Overview: close date, lost rent
 * (not counted in profit), pieces returned and written off, money actions, reason, its challan.
 */
import { DetailField, DetailSection } from '../../components/DetailPageShell';
import { DocNumber } from '../../components/ui';
import { FULL_DATE, formatDate, formatMoney } from '../../utils/format';
import { PURPOSE_LABEL } from './closeSiteSchema';
import type { SiteClosure, SiteClosureMoney } from '../../types';
import styles from './ClosureSummary.module.css';

const ACTION: Record<SiteClosureMoney['action'], string> = {
  refund: 'Refunded',
  adjust: 'Set against bills',
  keep: 'Kept, owed to the client',
};

function moneyText(m: SiteClosureMoney): string {
  if (m.status === 'failed') {
    return `${m.action === 'adjust' ? 'Adjustment' : 'Refund'} of ${formatMoney(m.amount)} failed`;
  }
  return `${ACTION[m.action]} ${formatMoney(m.amount)}`;
}

export function ClosureSummary({
  closure,
  challanNumber,
}: {
  closure: SiteClosure;
  /** The return challan's number, when loaded */
  challanNumber?: string;
}) {
  const returned = closure.items.reduce((n, i) => n + i.returned, 0);
  const lost = closure.items.reduce((n, i) => n + i.lost, 0);
  const lostValue = closure.items.reduce((n, i) => n + i.lostValue, 0);
  return (
    <DetailSection title="Site closed">
      <DetailField label="Closed on" value={formatDate(closure.closeDate, FULL_DATE)} />
      <DetailField
        label="Lost rent"
        value={
          <span className={styles.stack}>
            <span className="mono">{formatMoney(closure.lostRentTotal)}</span>
            <span className={styles.muted}>Not billed, not counted in profit</span>
          </span>
        }
      />
      <DetailField label="Returned" value={`${returned}`} mono />
      <DetailField label="Written off" value={`${lost} · ${formatMoney(lostValue)}`} mono />
      {closure.money.map(m => (
        <DetailField
          key={`${m.purpose}|${m.action}`}
          label={PURPOSE_LABEL[m.purpose]}
          value={moneyText(m)}
        />
      ))}
      <DetailField label="Reason" value={closure.reason} />
      {closure.returnChallanId && (
        <DetailField
          label="Return challan"
          value={
            <DocNumber
              value={challanNumber ?? 'Open'}
              to={`/challans/${closure.returnChallanId}`}
              wrap
            />
          }
        />
      )}
    </DetailSection>
  );
}
