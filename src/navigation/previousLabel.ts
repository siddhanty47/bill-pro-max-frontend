import { sectionLabelFor } from '../components/shell/navConfig';
import type { NavEntry } from './navHistory';

/** Name of the screen back returns to: its page title, else its section ("/" is Home) */
export function previousLabel(entry: NavEntry | undefined): string | undefined {
  if (!entry) return undefined;
  const { pathname, searchParams } = new URL(entry.path, 'http://app');
  // A page opened from the phone Menu goes back to it, not to the page it covers
  const panel = searchParams.get('panel');
  if (panel === 'menu') return 'Menu';
  if (panel === 'businesses') return 'Business';
  if (pathname === '/') return 'Home';
  return entry.title ?? sectionLabelFor(pathname) ?? undefined;
}
