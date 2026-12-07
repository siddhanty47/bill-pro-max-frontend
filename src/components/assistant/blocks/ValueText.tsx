import { DocNumber, NotAdded } from '../../ui';
import { formatDate, formatMoney } from '../../../utils/format';
import type { AssistantValue } from '../../../types';
import { isEmptyValue, toNumber } from './values';

/**
 * One typed value from a display block: money via `formatMoney`, dates via
 * `formatDate`, document numbers via the kit `DocNumber`, quantities and codes in
 * mono, empty (null, blank) → "Not added".
 */
export function ValueText({ value }: { value: AssistantValue }) {
  const raw = value.value;
  if (isEmptyValue(raw)) return <NotAdded />;

  switch (value.kind) {
    case 'money': {
      const n = toNumber(raw);
      return <span className="mono">{n === null ? raw : formatMoney(n)}</span>;
    }
    case 'date': {
      const text = formatDate(String(raw));
      return text ? <span>{text}</span> : <NotAdded />;
    }
    case 'docNumber':
      return <DocNumber value={String(raw)} wrap />;
    case 'qty':
      return (
        <span className="mono">{typeof raw === 'number' ? raw.toLocaleString('en-IN') : raw}</span>
      );
    case 'code':
      return <span className="mono">{raw}</span>;
    default:
      return <span>{raw}</span>;
  }
}
