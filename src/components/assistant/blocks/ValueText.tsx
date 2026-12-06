import { NotAdded } from '../../ui';
import { formatDate, formatMoney } from '../../../utils/format';
import type { AssistantValue } from '../../../types';

const MONO_KINDS = new Set<AssistantValue['kind']>(['qty', 'code', 'docNumber']);

/**
 * One typed value from a display block: money via `formatMoney`, dates via
 * `formatDate`, quantities/codes/document numbers in mono, empty → "Not added".
 */
export function ValueText({ value }: { value: AssistantValue }) {
  const raw = value.value;
  if (raw === null || raw === '') return <NotAdded />;

  if (value.kind === 'money') {
    const n = typeof raw === 'number' ? raw : Number(raw);
    return <span className="mono">{Number.isFinite(n) ? formatMoney(n) : raw}</span>;
  }
  if (value.kind === 'date') {
    const text = formatDate(String(raw));
    return text ? <span>{text}</span> : <NotAdded />;
  }
  if (MONO_KINDS.has(value.kind)) {
    const text =
      value.kind === 'qty' && typeof raw === 'number' ? raw.toLocaleString('en-IN') : raw;
    return <span className="mono">{text}</span>;
  }
  return <span>{raw}</span>;
}
