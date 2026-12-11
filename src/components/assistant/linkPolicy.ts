/**
 * Which links the assistant may render, shared by the markdown answer and the
 * display blocks. Anything that fails both checks is shown as plain text.
 */

import { APP_ROUTE_PATTERNS } from './appRoutePatterns';

const DOCS_PREFIX = 'https://billpromax.com/docs/';

/** A same-origin app path (`/bills/b1`); `//host` is protocol-relative, not in-app. */
export function isInAppPath(to: string | undefined): to is string {
  return !!to && to.startsWith('/') && !to.startsWith('//');
}

/** A help article on billpromax.com/docs: opens in a new tab. */
export function isDocsUrl(url: string | undefined): url is string {
  return !!url && url.startsWith(DOCS_PREFIX);
}

const APP_ROUTES = APP_ROUTE_PATTERNS.map(
  p => new RegExp(`^${p.replace(/:\w+/g, '[^/?#\\\\]+')}(?:[?#].*)?$`)
);

/** An in-app path that is one of the assistant's known routes (`APP_ROUTE_PATTERNS`). */
export function isAppRoute(to: string | undefined): to is string {
  return isInAppPath(to) && APP_ROUTES.some(r => r.test(to));
}
