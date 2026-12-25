/**
 * @file The phone top bar's back button: on every screen but Home. Goes to the previous
 * screen (named after it), else to the page's `BackLink` fallback, else up one level.
 */
import { useContext, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useBack } from '../../navigation/navHistory';
import { parentPath } from '../../navigation/edgeSwipe';
import { previousLabel } from '../../navigation/previousLabel';
import { IconButton } from '../ui';
import { BackSettersContext, BackStateContext } from './pageTitle';

export function PhoneBackButton() {
  const { pathname } = useLocation();
  const { target } = useContext(BackStateContext);
  const setters = useContext(BackSettersContext);
  const fallback = target?.to ?? parentPath(pathname);
  const { back, canGoBack, previous } = useBack(fallback);

  useEffect(() => {
    if (!setters) return;
    setters.setBarMounted(true);
    return () => setters.setBarMounted(false);
  }, [setters]);

  if (pathname === '/') return null;
  const shown =
    (canGoBack && previousLabel(previous)) ||
    target?.label ||
    previousLabel({ path: fallback }) ||
    'previous screen';
  return <IconButton icon="chevron-left" label={`Back to ${shown}`} onClick={back} />;
}
