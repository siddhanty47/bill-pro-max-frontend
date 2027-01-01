import { describe, expect, it } from 'vitest';
import appSource from '../../App.tsx?raw';
import { APP_ROUTE_PATTERNS } from './appRoutePatterns';

/** Every `path="..."` in App.tsx as an absolute route pattern. */
function appRoutes(): Set<string> {
  const paths = [...appSource.matchAll(/path="([^"]+)"/g)].map(m => m[1]);
  return new Set(paths.map(p => (p.startsWith('/') ? p : `/${p}`)));
}

/** Pages the assistant never links to. */
const NOT_LINKED = [
  // Before signing in, or from an email
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/auth/one-tap',
  '/invitations/:token',
  // First steps, before the app (and the assistant) is open
  '/welcome',
  '/welcome/join',
  '/welcome/team',
  '/setup/business',
  '/setup/billing',
  '/setup/items',
  '/setup/parties',
  '/setup/ready',
  // Opened from a page it does link to
  '/quotations/new',
  '/quotations/:id/edit',
  '/team/employees/:employeeId',
  // Only for the people who run BillProMax
  '/assistant-feedback',
  '/*',
];

describe('assistant link route contract', () => {
  it('every assistant link pattern exists as a route in App.tsx', () => {
    const routes = appRoutes();
    const missing = APP_ROUTE_PATTERNS.filter(p => !routes.has(p));
    expect(missing).toEqual([]);
  });

  // A new page goes in both lists of patterns; the backend's tests then ask for its help topic
  it('every page in App.tsx can be linked, or is listed as one that is not', () => {
    const known = [...APP_ROUTE_PATTERNS, ...NOT_LINKED];
    expect([...appRoutes()].filter(r => !known.includes(r))).toEqual([]);
  });
});
