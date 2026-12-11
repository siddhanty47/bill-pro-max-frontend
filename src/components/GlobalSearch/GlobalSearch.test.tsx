import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { GlobalSearch } from './GlobalSearch';
import { AppNavigateContext } from '../appNavigate';
import { renderWithProviders } from '../../test/render';
import type { SearchResult } from './searchEngine';

const party: SearchResult = {
  key: 'party:p1',
  tag: 'PARTY',
  title: 'Mehta Builders',
  subtitle: 'MEH',
  href: '/parties/p1',
  score: 1,
};
const bill: SearchResult = {
  key: 'bill:b1',
  tag: 'BILL',
  title: 'INV/1',
  subtitle: 'Mehta Builders',
  href: '/bills/b1',
  score: 0.5,
};

type Search = ReturnType<typeof import('./useGlobalSearch').useGlobalSearch>;
let state: Search;

vi.mock('./useGlobalSearch', () => ({ useGlobalSearch: () => state }));

function makeState(over: Partial<Search> = {}): Search {
  return {
    hidden: false,
    indexing: false,
    query: 'meh',
    setQuery: vi.fn(),
    trimmed: 'meh',
    open: true,
    setOpen: vi.fn(),
    results: [party, bill],
    selectedKey: party.key,
    selected: party,
    move: vi.fn(),
    select: vi.fn(),
    reset: vi.fn(),
    docsLoading: false,
    docsError: false,
    docsFirst: false,
    ...over,
  } as Search;
}

function setup(navigateTo?: (to: string) => void) {
  const tree = (
    <Routes>
      <Route path="/" element={<GlobalSearch />} />
      <Route path="/parties/:id" element={<p>party page</p>} />
    </Routes>
  );
  return renderWithProviders(
    navigateTo ? (
      <AppNavigateContext.Provider value={navigateTo}>{tree}</AppNavigateContext.Provider>
    ) : (
      tree
    )
  );
}

describe('GlobalSearch', () => {
  beforeEach(() => {
    state = makeState();
  });

  it('renders nothing when hidden', () => {
    state = makeState({ hidden: true });
    setup();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('lists results and opens one in the app', async () => {
    setup();
    expect(screen.getByRole('combobox', { name: 'Global search' })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    await userEvent.click(screen.getAllByRole('option')[0]);
    expect(state.reset).toHaveBeenCalled();
    expect(await screen.findByText('party page')).toBeInTheDocument();
  });

  it('in AI mode a result opens in the frame', () => {
    const toFrame = vi.fn();
    setup(toFrame);
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
    expect(toFrame).toHaveBeenCalledWith('/parties/p1');
    expect(screen.queryByText('party page')).not.toBeInTheDocument();
  });

  it('moves the selection with the arrow keys and closes on Escape and Tab', () => {
    setup();
    const input = screen.getByRole('combobox');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(state.move).toHaveBeenLastCalledWith(1);
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(state.move).toHaveBeenLastCalledWith(-1);
    fireEvent.keyDown(input, { key: 'Escape' });
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(state.setOpen).toHaveBeenLastCalledWith(false);
  });

  it('passes typing, focus and blur to the search state', () => {
    setup();
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'mehta' } });
    expect(state.setQuery).toHaveBeenCalledWith('mehta');
    fireEvent.focus(input);
    fireEvent.blur(input);
    expect(state.setOpen).toHaveBeenLastCalledWith(false);
  });

  it('shows the empty, error and indexing rows', () => {
    state = makeState({ results: [], selected: null, selectedKey: null });
    const { unmount } = setup();
    expect(screen.getAllByText(/No matches for/).length).toBeGreaterThan(0);
    unmount();
    state = makeState({ results: [], selected: null, docsError: true });
    const second = setup();
    expect(screen.getByText(/search bills & challans/)).toBeInTheDocument();
    second.unmount();
    state = makeState({ results: [], selected: null, indexing: true });
    setup();
    expect(screen.getAllByText('Indexing…').length).toBeGreaterThan(0);
  });

  it('shows a loading row while documents search', () => {
    state = makeState({ docsLoading: true, docsFirst: true });
    setup();
    expect(screen.getByText(/Searching bills & challans/)).toBeInTheDocument();
  });

  it('opens and closes the phone overlay', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close search' }));
    expect(state.setOpen).toHaveBeenLastCalledWith(false);
  });

  it('focuses on Ctrl+K', () => {
    vi.stubGlobal(
      'matchMedia',
      vi
        .fn()
        .mockReturnValue({
          matches: false,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        })
    );
    setup();
    fireEvent.keyDown(document, { key: 'k', code: 'KeyK', ctrlKey: true });
    expect(screen.getByRole('combobox')).toHaveFocus();
    vi.unstubAllGlobals();
  });
});
