import { describe, expect, it } from 'vitest';
import { useRef } from 'react';
import { act, render } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom';
import { useScrollRestoration } from './useScrollRestoration';

function Shell() {
  const ref = useRef<HTMLElement>(null);
  useScrollRestoration(ref);
  return (
    <main ref={ref} data-testid="main">
      <Outlet />
    </main>
  );
}

function setup() {
  const router = createMemoryRouter(
    [{ path: '/', element: <Shell />, children: [{ path: '*', element: <p>page</p> }] }],
    { initialEntries: ['/list'] }
  );
  const view = render(<RouterProvider router={router} />);
  const main = view.getByTestId('main');
  // jsdom has no layout: let scrollTop be set freely
  let top = 0;
  Object.defineProperty(main, 'scrollTop', {
    get: () => top,
    set: v => {
      top = v;
    },
    configurable: true,
  });
  const scrollTo = (y: number) => {
    top = y;
    main.dispatchEvent(new Event('scroll'));
  };
  return {
    router,
    main,
    scrollTo,
    get top() {
      return top;
    },
  };
}

describe('useScrollRestoration', () => {
  it('opens a new page at the top and restores the list on back', async () => {
    const s = setup();
    s.scrollTo(640);
    await act(() => s.router.navigate('/list/1'));
    expect(s.top).toBe(0);
    s.scrollTo(90);
    await act(() => s.router.navigate(-1));
    expect(s.top).toBe(640);
  });

  it('keeps the position when only the query changes', async () => {
    const s = setup();
    s.scrollTo(300);
    await act(() => s.router.navigate('/list?panel=menu'));
    expect(s.top).toBe(300);
  });
});
