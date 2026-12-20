/**
 * App status toasts (new version, offline), pinned in the toast stack from `main.tsx`.
 * AI mode's app frame shows none: the top window already does.
 */
import { isEmbedded } from '../../lib/embed';
import { OfflineBanner } from './OfflineBanner';
import { UpdatePrompt } from './UpdatePrompt';

export function PwaNotices() {
  if (isEmbedded()) return null;
  return (
    <>
      <OfflineBanner />
      <UpdatePrompt />
    </>
  );
}
