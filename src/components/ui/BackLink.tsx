import { useContext, useEffect, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { useBack } from '../../navigation/navHistory';
import { previousLabel } from '../../navigation/previousLabel';
import { PhoneBackSettersContext, usePhoneBarMounted } from '../shell/pageTitle';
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
  const { back, canGoBack, previous } = useBack(to);
  const setters = useContext(PhoneBackSettersContext);
  const barMounted = usePhoneBarMounted();
  useEffect(() => {
    if (!setters) return;
    setters.setTarget({ to, label });
    return () => setters.setTarget(null);
  }, [setters, to, label]);
  const shown = (canGoBack && previousLabel(previous)) || label;
  if (barMounted) return null;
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
