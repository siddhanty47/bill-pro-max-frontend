import type { ReactNode } from 'react';
import { Notice } from '../../ui';

/** Label every estimate carries, as on the PDF, with what its figures rest on */
export function InternalEstimate({ children }: { children?: ReactNode }) {
  return (
    <Notice tone="info" title="Estimate for internal use. Not a tax invoice.">
      {children}
    </Notice>
  );
}
