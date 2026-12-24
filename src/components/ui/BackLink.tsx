import type { MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useBack } from '../../navigation/navHistory';
import { previousLabel } from '../../navigation/previousLabel';
import { usePageBackSlot } from '../shell/pageTitle';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import styles from './BackLink.module.css';

export type BackLinkProps = {
  /** Where back goes when this screen was opened directly (deep link, refresh), e.g. "/parties" */
  to: string;
  /** What `to` is, e.g. "Parties"; shown when there is no previous screen */
  label: string;
  /** Placement only */
  className?: string;
};

const plainClick = (e: MouseEvent) =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/**
 * Back, the way native apps do it: to the screen the user came from (named after it, like
 * iOS), or up to `to` when the screen was opened directly. Desktop: the small "← Parties" link
 * above a detail page's title (its href stays `to`, so open-in-new-tab works). Phone shell: a
 * back arrow at the left of the top bar instead.
 */
export function BackLink({ to, label, className }: BackLinkProps) {
  const { back, canGoBack, previous } = useBack(to);
  const slot = usePageBackSlot();
  const shown = (canGoBack && previousLabel(previous)) || label;
  if (slot) {
    return createPortal(
      <IconButton icon="arrow-left" label={`Back to ${shown}`} onClick={back} />,
      slot
    );
  }
  return (
    <Link
      to={to}
      replace={!canGoBack}
      onClick={e => {
        if (canGoBack && plainClick(e)) {
          e.preventDefault();
          back();
        }
      }}
      className={[styles.back, className ?? ''].filter(Boolean).join(' ')}
      aria-label={`Back to ${shown}`}
    >
      <Icon name="arrow-left" size={14} />
      {shown}
    </Link>
  );
}
