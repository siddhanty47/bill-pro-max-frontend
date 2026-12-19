import type { ReactNode } from 'react';
import { Notice, StatusChip } from '../../ui';

/** Label every estimate carries, as on the PDF, with what its figures rest on */
export function InternalEstimate({ children }: { children?: ReactNode }) {
  return (
    <Notice tone="info" title="Estimate for internal use. Not a tax invoice.">
      {children}
    </Notice>
  );
}

/** Marks a figure with a bill part that could not be placed on exact days */
export function ApproxChip() {
  return (
    <StatusChip
      status="approx"
      tone="neutral"
      title="Part of a bill could not be placed on exact days"
    >
      Approx
    </StatusChip>
  );
}
