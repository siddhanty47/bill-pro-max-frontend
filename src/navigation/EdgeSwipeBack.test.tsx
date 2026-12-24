import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { EdgeSwipeBack } from './EdgeSwipeBack';
import { needsEdgeSwipe, parentPath, TRIGGER_PX } from './edgeSwipe';
import { resetNavHistory } from './navHistory';

afterEach(() => {
  vi.unstubAllGlobals();
  resetNavHistory();
});

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';

function touch(type: string, x: number, y = 300) {
  const point = { clientX: x, clientY: y };
  const e = new Event(type, { bubbles: true, cancelable: true }) as Event & Record<string, unknown>;
  e.touches = type === 'touchend' ? [] : [point];
  e.changedTouches = [point];
  document.dispatchEvent(e);
}

function setup(path = '/bills/b1', enabled = true) {
  const router = createMemoryRouter([{ path: '*', element: <EdgeSwipeBack enabled={enabled} /> }], {
    initialEntries: [path],
  });
  const view = render(<RouterProvider router={router} />);
  return { router, view };
}

describe('parentPath / needsEdgeSwipe', () => {
  it('goes up one level', () => {
    expect(parentPath('/parties/p1')).toBe('/parties');
    expect(parentPath('/parties')).toBe('/');
  });
  it('is only for the installed iPhone app', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(display-mode: standalone)' }));
    expect(needsEdgeSwipe(IPHONE)).toBe(true);
    expect(needsEdgeSwipe('Mozilla/5.0 (Linux; Android 14)')).toBe(false);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    expect(needsEdgeSwipe(IPHONE)).toBe(false);
  });
});

describe('EdgeSwipeBack', () => {
  it('goes back after a swipe from the left edge', async () => {
    const { router, view } = setup();
    const hint = view.container.querySelector('[data-state]') as HTMLElement;
    touch('touchstart', 8);
    touch('touchmove', 8 + 40);
    expect(hint.dataset.state).toBe('pulling');
    touch('touchmove', 8 + TRIGGER_PX + 4);
    expect(hint.dataset.state).toBe('ready');
    await act(async () => touch('touchend', 8 + TRIGGER_PX + 4));
    expect(router.state.location.pathname).toBe('/bills');
    expect(hint.dataset.state).toBe('idle');
  });

  it('ignores a short swipe, a swipe away from the edge and a vertical scroll', async () => {
    const { router } = setup();
    touch('touchstart', 8);
    touch('touchmove', 40);
    await act(async () => touch('touchend', 40));
    touch('touchstart', 120);
    touch('touchmove', 120 + TRIGGER_PX * 2);
    await act(async () => touch('touchend', 120 + TRIGGER_PX * 2));
    touch('touchstart', 8, 300);
    touch('touchmove', 10, 400);
    touch('touchmove', 8 + TRIGGER_PX * 2, 400);
    await act(async () => touch('touchend', 8 + TRIGGER_PX * 2, 400));
    expect(router.state.location.pathname).toBe('/bills/b1');
  });

  it('renders nothing on Home or when not needed', () => {
    expect(setup('/').view.container.firstChild).toBeNull();
    expect(setup('/bills', false).view.container.firstChild).toBeNull();
  });
});
