/**
 * @fileoverview "Total N" for a challan's lines (form grids and the detail page)
 * @description Sums the quantities so a challan can be checked against the paper one at a
 * glance. With a `label` it is a live `<output>` (form grids: screen readers hear the new total
 * as quantities are typed); without one, plain text (detail page).
 */
import { formatMoney } from '../../utils/format';

export function QuantityTotal({
  label,
  quantity,
  amount,
}: {
  /** Accessible name of the live total in a form, e.g. "Items total"; omit for a static total */
  label?: string;
  quantity: number;
  /** Money total shown after the pieces (loss lines) */
  amount?: number;
}) {
  const Tag = label ? 'output' : 'span';
  return (
    <Tag aria-label={label}>
      Total <span className="mono">{quantity.toLocaleString('en-IN')}</span>
      {amount !== undefined && (
        <>
          {' · '}
          <span className="mono">{formatMoney(amount)}</span>
        </>
      )}
    </Tag>
  );
}
