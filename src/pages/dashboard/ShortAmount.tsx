import { formatMoney, formatMoneyCompact } from '../../utils/format';

/** A dashboard amount, short (`₹1.26L`); the exact amount in `title` and `aria-label`. */
export function ShortAmount({ value }: { value: number }) {
  const full = formatMoney(value);
  return (
    <span title={full} aria-label={full}>
      {formatMoneyCompact(value)}
    </span>
  );
}
