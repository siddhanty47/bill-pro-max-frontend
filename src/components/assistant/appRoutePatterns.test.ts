import { describe, expect, it } from 'vitest';
import appSource from '../../App.tsx?raw';
import { APP_ROUTE_PATTERNS } from './appRoutePatterns';

/** Every `path="..."` in App.tsx as an absolute route pattern. */
function appRoutes(): Set<string> {
  const paths = [...appSource.matchAll(/path="([^"]+)"/g)].map(m => m[1]);
  return new Set(paths.map(p => (p.startsWith('/') ? p : `/${p}`)));
}

describe('assistant link route contract', () => {
  it('every assistant link pattern exists as a route in App.tsx', () => {
    const routes = appRoutes();
    const missing = APP_ROUTE_PATTERNS.filter(p => !routes.has(p));
    expect(missing).toEqual([]);
  });
});
