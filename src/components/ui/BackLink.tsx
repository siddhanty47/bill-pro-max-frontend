import { useContext, useLayoutEffect, type MouseEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { parentPath } from '../../navigation/edgeSwipe';
import { useBack } from '../../navigation/navHistory';
import { previousLabel } from '../../navigation/previousLabel';
import { BackSettersContext, BackStateContext, usePhoneBarMounted } from '../shell/pageTitle';
import { useCardActive } from '../recordCard';
import { Icon } from './Icon';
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
 * above a detail page's title (its href stays `to`, so open-in-new-tab works). Phone shell: the
 * top bar's back button (shown on every screen but Home) takes `to`/`label`; nothing renders here.
 */
export function BackLink({ to, label, className }: BackLinkProps) {
  const setters = useContext(BackSettersContext);
  const barMounted = usePhoneBarMounted();
  const active = useCardActive();
  // Before paint, so PageHeader never flashes its default back link first.
  useLayoutEffect(() => {
    if (!setters || !active) return;
    setters.setTarget({ to, label });
    return () => setters.setTarget(null);
  }, [setters, to, label, active]);
  if (barMounted) return null;
  return <BackAnchor to={to} label={label} className={className} />;
}

/**
 * Desktop back link for a page without its own `BackLink` (list pages): up one level when
 * opened directly (`/parties` → Home). `PageHeader` renders it inside the app shell, on every
 * screen but Home; nothing on phones (the top bar has the button).
 */
export function DefaultBackLink({ className }: { className?: string }) {
  const { pathname } = useLocation();
  const { barMounted, target } = useContext(BackStateContext);
  if (barMounted || target || pathname === '/') return null;
  const to = parentPath(pathname);
  return <BackAnchor to={to} label={previousLabel({ path: to }) ?? 'Home'} className={className} />;
}

function BackAnchor({ to, label, className }: BackLinkProps) {
  const { back, canGoBack, previous } = useBack(to);
  const shown = (canGoBack && previousLabel(previous)) || label;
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
      <Icon name="chevron-left" size={14} />
      {shown}
    </Link>
  );
}
