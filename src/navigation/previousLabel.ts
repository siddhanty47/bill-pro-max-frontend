import { sectionLabelFor } from '../components/shell/navConfig';
import type { NavEntry } from './navHistory';

/** Name of the screen back returns to: its page title, else its section ("/" is Home) */
export function previousLabel(entry: NavEntry | undefined): string | undefined {
  if (!entry) return undefined;
  const pathname = entry.path.split(/[?#]/)[0];
  if (pathname === '/') return 'Home';
  return entry.title ?? sectionLabelFor(pathname) ?? undefined;
}
