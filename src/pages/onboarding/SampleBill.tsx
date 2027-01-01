import { BusinessAvatar } from '../../components/shell/avatars';
import type { Business } from '../../types';
import { formatMoney } from '../../utils/format';
import { gstRate, type BillingChoices } from './billingChoices';
import styles from './Onboarding.module.css';

const RENT = 6200;

/** A small bill that changes with the answers beside it */
export function SampleBill({ business, choices }: { business: Business; choices: BillingChoices }) {
  const rate = gstRate(choices) || 0;
  const half = (RENT * rate) / 200;
  return (
    <figure className={styles.bill} aria-label="Sample bill">
      <div className={styles.billHead}>
        <BusinessAvatar business={business} />
        <div className={styles.billName}>
          <strong>{business.name}</strong>
          {business.gst && <span>GSTIN {business.gst}</span>}
        </div>
        <span className={styles.sample}>Sample</span>
      </div>
      <dl className={styles.lines}>
        <div>
          <dt>Cuplock standard 3 m, 200 pcs</dt>
          <dd>{formatMoney(RENT)}</dd>
        </div>
        {rate > 0 && (
          <>
            <div>
              <dt>CGST {rate / 2}%</dt>
              <dd>{formatMoney(half)}</dd>
            </div>
            <div>
              <dt>SGST {rate / 2}%</dt>
              <dd>{formatMoney(half)}</dd>
            </div>
          </>
        )}
        <div className={styles.total}>
          <dt>Total</dt>
          <dd>{formatMoney(RENT + 2 * half)}</dd>
        </div>
      </dl>
      <p className={styles.due}>Pay within {choices.dueDays} days</p>
    </figure>
  );
}
