import { beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom';
import {
  entryAt,
  historyIndex,
  recordPath,
  recordTitle,
  resetNavHistory,
  useBack,
  useRecordNavHistory,
  useRecordPageTitle,
} from './navHistory';

function setIdx(idx: number | undefined) {
  window.history.replaceState(idx === undefined ? null : { idx }, '');
}

beforeEach(() => {
  resetNavHistory();
  setIdx(undefined);
});

describe('history entries', () => {
  it('reads the router index from history state, 0 when missing', () => {
    expect(historyIndex()).toBe(0);
    setIdx(3);
    expect(historyIndex()).toBe(3);
  });

  it('names an entry by the title shown at its path, and forgets later entries on a new path', () => {
    recordPath(0, '/parties');
    recordTitle('/parties', 'Parties');
    recordPath(1, '/parties/p1');
    // back to 0: the forward entry still exists
    recordPath(0, '/parties');
    expect(entryAt(0)).toEqual({ path: '/parties', title: 'Parties' });
    expect(entryAt(1)).toEqual({ path: '/parties/p1' });
    // a new screen at 0 (replace): later entries are gone
    recordPath(0, '/bills');
    expect(entryAt(0)).toEqual({ path: '/bills' });
    expect(entryAt(1)).toBeUndefined();
  });

  it('persists for the tab', () => {
    recordPath(2, '/bills');
    recordTitle('/bills', 'Bills');
    expect(JSON.parse(sessionStorage.getItem('bpm.nav.entries')!)).toEqual({
      2: { path: '/bills' },
    });
    expect(JSON.parse(sessionStorage.getItem('bpm.nav.titles')!)).toEqual({ '/bills': 'Bills' });
  });

  it('keeps titles for the newest 200 paths', () => {
    for (let i = 0; i < 205; i++) recordTitle(`/p/${i}`, `P${i}`);
    recordPath(0, '/p/0');
    recordPath(1, '/p/204');
    expect(entryAt(0)).toEqual({ path: '/p/0' });
    expect(entryAt(1)).toEqual({ path: '/p/204', title: 'P204' });
  });
});

function Page({ title, fallback }: { title: string; fallback: string }) {
  useRecordNavHistory();
  useRecordPageTitle(title);
  const { back, canGoBack, previous } = useBack(fallback);
  return (
    <div>
      <h1>{title}</h1>
      <p data-testid="prev">{canGoBack ? (previous?.title ?? previous?.path) : 'none'}</p>
      <button onClick={back}>Back</button>
      <Link to="/parties/p1">Open party</Link>
    </div>
  );
}

function app(initial: string) {
  // The memory router has no browser history: mirror its index into history.state
  window.history.replaceState({ idx: 0 }, '', initial);
  const router = createMemoryRouter(
    [
      { path: '/parties', element: <Page title="Parties" fallback="/" /> },
      { path: '/parties/:id', element: <Page title="Acme" fallback="/parties" /> },
      { path: '/', element: <Page title="Home" fallback="/" /> },
    ],
    { initialEntries: [initial] }
  );
  let idx = 0;
  router.subscribe(state => {
    if (state.historyAction === 'PUSH') idx += 1;
    if (state.historyAction === 'POP') idx = Math.max(0, idx - 1);
    window.history.replaceState({ idx }, '', state.location.pathname);
  });
  return router;
}

describe('useBack', () => {
  it('goes to the previous screen and names it', async () => {
    const router = app('/parties');
    render(<RouterProvider router={router} />);
    await userEvent.click(screen.getByRole('link', { name: 'Open party' }));
    expect(await screen.findByRole('heading', { name: 'Acme' })).toBeInTheDocument();
    expect(screen.getByTestId('prev')).toHaveTextContent('Parties');
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('heading', { name: 'Parties' })).toBeInTheDocument();
  });

  it('goes up to the fallback, replacing the entry, when opened directly', async () => {
    const router = app('/parties/p1');
    render(<RouterProvider router={router} />);
    expect(screen.getByTestId('prev')).toHaveTextContent('none');
    await act(() => userEvent.click(screen.getByRole('button', { name: 'Back' })));
    expect(await screen.findByRole('heading', { name: 'Parties' })).toBeInTheDocument();
    expect(router.state.historyAction).toBe('REPLACE');
  });
});
