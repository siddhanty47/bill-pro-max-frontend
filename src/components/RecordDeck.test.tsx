import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { renderWithProviders, signedIn } from '../test/render';
import { touchSwipe } from '../test/touchSwipe';
import { server } from '../test/msw/server';
import { apiUrl, pagedOk } from '../test/msw/handlers';
import type { RecordNav } from '../utils/recordNav';
import { DetailPageShell } from './DetailPageShell';
import { PageTitleProvider } from './shell/PageTitleContext';
import { usePageTitle } from './shell/pageTitle';
import { RecordDeck } from './RecordDeck';
import { useRecordParam } from './recordCard';

const mounts = vi.fn();
const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'history', label: 'History' },
];

function Page() {
  const id = useRecordParam('challanId');
  useEffect(() => {
    mounts(id);
  }, [id]);
  return (
    <DetailPageShell
      title={`Challan ${id}`}
      status="draft"
      recordNoun="challan"
      backTo="/challans"
      backLabel="Challans"
      summary={[{ label: 'Party', value: `Party ${id}` }]}
      actions={{ primary: { label: `Confirm ${id}`, onClick: () => {} } }}
      tabs={TABS}
      idPrefix="challan"
    >
      body {id}
    </DetailPageShell>
  );
}

function Probe() {
  const { pathname } = useLocation();
  return (
    <>
      <output data-testid="path">{pathname}</output>
      <output data-testid="title">{usePageTitle()}</output>
    </>
  );
}

function stubMedia({ phone = true, reduced = false } = {}) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((q: string) => ({
      matches: q.includes('reduced-motion') ? reduced : phone,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  );
}

const local = (index: number): { recordNav: RecordNav } => ({
  recordNav: { paths: ['/challans/a', '/challans/b', '/challans/c'], index },
});

function renderDeck(route: string, routeState?: unknown) {
  return renderWithProviders(
    <PageTitleProvider>
      <main>
        <Routes>
          <Route
            path="challans/:challanId"
            element={
              <RecordDeck param="challanId" noun="challan">
                <Page />
              </RecordDeck>
            }
          />
        </Routes>
      </main>
      <Probe />
    </PageTitleProvider>,
    { route, routeState, preloadedState: signedIn() }
  );
}

const path = () => screen.getByTestId('path').textContent;
const card = (id: string) => screen.queryByText(`Party ${id}`)?.closest('[data-card]') ?? null;
const drag = (el: Element, dx: number) => {
  const at = (x: number) => [{ identifier: 1, clientX: x, clientY: 50 }];
  fireEvent.touchStart(el, { touches: at(200) });
  fireEvent.touchMove(el, { touches: at(200 + dx / 2) });
  fireEvent.touchMove(el, { touches: at(200 + dx) });
};
const stack = () => document.querySelector<HTMLElement>('[data-deck]')!;

beforeEach(() => {
  mounts.mockClear();
  stubMedia();
});
afterEach(() => vi.unstubAllGlobals());

describe('RecordDeck', () => {
  it('sliding the top part left opens the next record, right the previous one', async () => {
    renderDeck('/challans/b', local(1));
    touchSwipe(screen.getByText('Party b'), -150);
    await waitFor(() => expect(path()).toBe('/challans/c'));
    expect(screen.getByText('3 of 3')).toBeInTheDocument();
    touchSwipe(screen.getByText('Party c'), 150);
    await waitFor(() => expect(path()).toBe('/challans/b'));
  });

  it('shows the next record behind while dragging, clearer the further it goes', async () => {
    renderDeck('/challans/a', local(0));
    expect(card('b')).toBeNull();
    drag(screen.getByText('Party a'), -60);
    await waitFor(() => expect(card('b')).not.toBeNull());
    expect(card('b')).toHaveAttribute('inert');
    expect(stack()).toHaveAttribute('data-drag', 'next');
    expect(stack()).toHaveAttribute('data-shown', 'next');
    const early = parseFloat(stack().style.getPropertyValue('--deck-blur'));
    fireEvent.touchMove(screen.getByText('Party a'), {
      touches: [{ identifier: 1, clientX: -200, clientY: 50 }],
    });
    const late = parseFloat(stack().style.getPropertyValue('--deck-blur'));
    expect(early).toBeGreaterThan(late);
    expect(stack().style.getPropertyValue('--deck-x')).toBe('-400px');
  });

  it('the record behind stays out of the page title, action bar and ids until it is on top', async () => {
    renderDeck('/challans/a', local(0));
    drag(screen.getByText('Party a'), -60);
    await waitFor(() => expect(card('b')).not.toBeNull());
    expect(screen.getByTestId('title')).toHaveTextContent('Challan a');
    expect(screen.getByRole('toolbar', { name: 'Actions' })).toHaveTextContent('Confirm a');
    const ids = Array.from(document.querySelectorAll('[id]'), e => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    fireEvent.touchMove(screen.getByText('Party a'), {
      touches: [{ identifier: 1, clientX: 20, clientY: 50 }],
    });
    fireEvent.touchEnd(screen.getByText('Party a'), {
      changedTouches: [{ identifier: 1, clientX: 20, clientY: 50 }],
    });
    await waitFor(() => expect(screen.getByTestId('title')).toHaveTextContent('Challan b'));
    expect(screen.getByRole('toolbar', { name: 'Actions' })).toHaveTextContent('Confirm b');
  });

  it('keeps the page that was behind: it is not mounted again', async () => {
    renderDeck('/challans/a', local(0));
    drag(screen.getByText('Party a'), -60);
    await waitFor(() => expect(card('b')).not.toBeNull());
    const before = card('b');
    fireEvent.touchEnd(screen.getByText('Party a'), {
      changedTouches: [{ identifier: 1, clientX: 60, clientY: 50 }],
    });
    await waitFor(() => expect(path()).toBe('/challans/b'));
    expect(card('a')).toHaveAttribute('data-card', 'leaving');
    expect(stack()).toHaveAttribute('data-moving');
    expect(card('b')).toBe(before);
    expect(card('b')).not.toHaveAttribute('inert');
    expect(mounts.mock.calls.filter(([id]) => id === 'b')).toHaveLength(1);
  });

  it('a short drag springs back and stays on the record', async () => {
    renderDeck('/challans/a', local(0));
    const el = screen.getByText('Party a');
    vi.spyOn(performance, 'now').mockReturnValue(0);
    drag(el, -30);
    fireEvent.touchEnd(el, { changedTouches: [{ identifier: 1, clientX: 170, clientY: 50 }] });
    expect(stack()).not.toHaveAttribute('data-drag');
    expect(path()).toBe('/challans/a');
    vi.restoreAllMocks();
    // The one behind stays in sight at first, and is gone before the open card is at rest
    expect(stack()).toHaveAttribute('data-shown', 'next');
    await waitFor(() => expect(stack()).not.toHaveAttribute('data-shown'), { interval: 10 });
    expect(stack()).toHaveAttribute('data-moving');
    await waitFor(() => expect(stack()).not.toHaveAttribute('data-moving'));
  });

  it('past the last record it shows that the list ends, waits, then springs back', async () => {
    renderDeck('/challans/c', local(2));
    const el = screen.getByText('Party c');
    drag(el, -150);
    const x = parseFloat(stack().style.getPropertyValue('--deck-x'));
    expect(x).toBeLessThan(-60);
    expect(x).toBeGreaterThan(-150);
    expect(screen.getByText('That’s the last challan').closest('[data-card]')).toHaveAttribute(
      'data-side',
      'next'
    );
    fireEvent.touchEnd(el, { changedTouches: [{ identifier: 1, clientX: 50, clientY: 50 }] });
    expect(stack()).toHaveAttribute('data-held');
    expect(path()).toBe('/challans/c');
    await waitFor(() => expect(stack()).not.toHaveAttribute('data-held'), { timeout: 2000 });
    expect(stack().style.getPropertyValue('--deck-x')).toBe('0px');
  });

  it('before the first record it says so too', () => {
    renderDeck('/challans/a', local(0));
    drag(screen.getByText('Party a'), 150);
    expect(screen.getByText('That’s the first challan').closest('[data-card]')).toHaveAttribute(
      'data-side',
      'prev'
    );
    expect(stack()).toHaveAttribute('data-drag', 'prev');
  });

  it('loads the next and previous records behind the open one, and keeps the one just left', async () => {
    const { user } = renderDeck('/challans/b', local(1));
    await waitFor(() => expect(card('c')).not.toBeNull());
    expect(card('a')).toHaveAttribute('inert');
    const left = card('b');
    await user.click(screen.getByRole('button', { name: 'Next challan' }));
    await waitFor(() => expect(card('b')).toHaveAttribute('data-card', 'behind'));
    expect(card('b')).toBe(left);
    expect(card('a')).toBeNull();
    expect(mounts.mock.calls.filter(([id]) => id === 'b')).toHaveLength(1);
  });

  it('a slide on the tab content changes the tab, not the record', async () => {
    renderDeck('/challans/a', local(0));
    touchSwipe(screen.getByText('body a'), -150);
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'History' })).toHaveAttribute('aria-selected', 'true')
    );
    expect(path()).toBe('/challans/a');
  });

  it('the arrows stay put and slide the card too; the old card then waits behind', async () => {
    const { user } = renderDeck('/challans/a', local(0));
    const next = screen.getByRole('button', { name: 'Next challan' });
    expect(next.closest('[data-card]')).toBeNull();
    await user.click(next);
    expect(path()).toBe('/challans/b');
    expect(card('a')).toHaveAttribute('inert');
    expect(screen.getByRole('button', { name: 'Next challan' })).toBe(next);
    expect(next).toHaveFocus();
    expect(card('a')).toHaveAttribute('data-card', 'leaving');
    await waitFor(() => expect(card('a')).toHaveAttribute('data-card', 'behind'));
    expect(stack()).not.toHaveAttribute('data-moving');
  });

  it('without a list there is no counter and no slide', () => {
    renderDeck('/challans/a');
    expect(screen.queryByRole('navigation', { name: 'Browse challans' })).not.toBeInTheDocument();
    touchSwipe(screen.getByText('Party a'), -150);
    expect(path()).toBe('/challans/a');
    expect(stack()).not.toHaveAttribute('data-moving');
  });

  it('desktop: the arrows change the record at once, without a slide', async () => {
    stubMedia({ phone: false });
    const { user } = renderDeck('/challans/a', local(0));
    touchSwipe(screen.getByText('Party a'), -150);
    expect(path()).toBe('/challans/a');
    await user.click(screen.getByRole('button', { name: 'Next challan' }));
    expect(path()).toBe('/challans/b');
    expect(card('a')).toBeNull();
  });

  it('reduced motion: the record changes at once', async () => {
    stubMedia({ reduced: true });
    renderDeck('/challans/a', local(0));
    touchSwipe(screen.getByText('Party a'), -150);
    await waitFor(() => expect(path()).toBe('/challans/b'));
    expect(card('a')).not.toHaveAttribute('data-card', 'leaving');
  });

  it('past the loaded page it loads the next one while dragging, then opens its first record', async () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ _id: `c${i + 1}` }));
    server.use(
      http.get(apiUrl('/businesses/biz-1/challans'), ({ request }) => pagedOk(rows, request))
    );
    renderDeck('/challans/c25', {
      recordNav: {
        paths: rows.slice(0, 25).map(r => `/challans/${r._id}`),
        index: 24,
        server: {
          page: 1,
          total: 30,
          source: { list: 'challans', args: { businessId: 'biz-1', pageSize: 25 } },
        },
      },
    });
    drag(screen.getByText('Party c25'), -150);
    await waitFor(() => expect(card('c26')).not.toBeNull());
    act(() => {
      fireEvent.touchEnd(screen.getByText('Party c25'), {
        changedTouches: [{ identifier: 1, clientX: 50, clientY: 50 }],
      });
    });
    await waitFor(() => expect(path()).toBe('/challans/c26'));
    expect(screen.getByText('26 of 30')).toBeInTheDocument();
  });

  it('let go before the next page has loaded: opens it once it arrives', async () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ _id: `c${i + 1}` }));
    server.use(
      http.get(apiUrl('/businesses/biz-1/challans'), ({ request }) => pagedOk(rows, request))
    );
    renderDeck('/challans/c25', {
      recordNav: {
        paths: rows.slice(0, 25).map(r => `/challans/${r._id}`),
        index: 24,
        server: {
          page: 1,
          total: 30,
          source: { list: 'challans', args: { businessId: 'biz-1', pageSize: 25 } },
        },
      },
    });
    touchSwipe(screen.getByText('Party c25'), -150);
    await waitFor(() => expect(path()).toBe('/challans/c26'));
  });
});
