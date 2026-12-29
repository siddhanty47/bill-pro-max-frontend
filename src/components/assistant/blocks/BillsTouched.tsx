import type { AssistantRunQuestion } from '../../../types';
import { Notice } from '../../ui';

const FIRST = 5;

/** Said before a change that touches issued bills: they stay, a note takes the difference. */
export function BillsTouched({ run }: { run: AssistantRunQuestion | undefined }) {
  if (!run?.needsReason) return null;
  const bills = run.bills ?? [];
  const names = bills.slice(0, FIRST).join(', ');
  const more = bills.length - FIRST;
  const one = bills.length === 1;
  return (
    <Notice tone="info">
      {bills.length > 0
        ? `${names}${more > 0 ? ` and ${more} more` : ''} ${one ? 'is' : 'are'} already issued, so ${one ? 'it stays' : 'they stay'} as ${one ? 'it is' : 'they are'}.`
        : 'This changes an issued bill, which stays as it is.'}{' '}
      A credit or debit note is drafted for the difference.
    </Notice>
  );
}
