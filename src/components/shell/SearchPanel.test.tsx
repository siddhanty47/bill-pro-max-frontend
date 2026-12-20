import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { renderWithProviders } from '../../test/render';
import { readCss } from '../../test/readCss';
import type { SearchResult } from '../GlobalSearch/searchEngine';
import { SearchPanel } from './SearchPanel';

const party: SearchResult = {
  key: 'party:p1',
  tag: 'PARTY',
  title: 'Mehta Builders',
  subtitle: 'MEH',
  href: '/parties/p1',
  score: 1,
};

type Search = ReturnType<typeof import('../GlobalSearch/useGlobalSearch').useGlobalSearch>;
let state: Search;
vi.mock('../GlobalSearch/useGlobalSearch', () => ({ useGlobalSearch: () => state }));

function makeState(over: Partial<Search> = {}): Search {
  return {
    hidden: false,
    indexing: false,
    query: '',
    setQuery: vi.fn(),
    trimmed: '',
    open: false,
    setOpen: vi.fn(),
    results: [],
    selectedKey: null,
    selected: null,
    move: vi.fn(),
    select: vi.fn(),
    reset: vi.fn(),
    docsLoading: false,
    docsError: false,
    docsFirst: false,
    ...over,
  } as Search;
}

function Where() {
  const l = useLocation();
  return <output aria-label="location">{l.pathname + l.search}</output>;
}

function setup() {
  const onClose = vi.fn();
  const utils = renderWithProviders(
    <>
      <Routes>
        <Route path="*" element={<SearchPanel onClose={onClose} />} />
      </Routes>
      <Where />
    </>,
    { route: '/bills?panel=search' }
  );
  return { ...utils, onClose };
}

describe('SearchPanel keyboard', () => {
  beforeEach(() => {
    state = makeState();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fits above the keyboard while typing, and lets go when it closes', async () => {
    const viewport = Object.assign(new EventTarget(), { height: 450, offsetTop: 0, scale: 1 });
    vi.stubGlobal('visualViewport', viewport);
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
    const { unmount } = setup();
    act(() => void viewport.dispatchEvent(new Event('resize')));
    expect(document.body).toHaveAttribute('data-keyboard');
    expect(document.body.style.getPropertyValue('--visible-height')).toBe('450px');
    unmount();
    expect(document.body).not.toHaveAttribute('data-keyboard');

    const css = await readCss('src/components/shell/FullScreenPanel.module.css');
    expect(css).toMatch(/data-keyboard\]\)\s*\.panel\s*\{[^}]*inset:\s*0;/);
    expect(css).toMatch(
      /data-keyboard\]\)\s*\.frame\s*\{[^}]*top:\s*var\(--visible-top\);[^}]*height:\s*var\(--visible-height\)/
    );
  });
});

describe('SearchPanel', () => {
  beforeEach(() => {
    localStorage.clear();
    state = makeState();
  });

  it('opens full screen with the search box focused', () => {
    setup();
    expect(screen.getByRole('dialog', { name: 'Search' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Global search' })).toHaveFocus();
  });

  it('shows recent searches when empty and reuses one on tap', async () => {
    localStorage.setItem('bpm.recentSearches', JSON.stringify(['mehta', 'INV/7']));
    const { user } = setup();
    const recent = screen.getByRole('list', { name: 'Recent searches' });
    await user.click(within(recent).getByRole('button', { name: 'mehta' }));
    expect(state.setQuery).toHaveBeenCalledWith('mehta');
  });

  it('clears recent searches', async () => {
    localStorage.setItem('bpm.recentSearches', JSON.stringify(['mehta']));
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.queryByRole('list', { name: 'Recent searches' })).not.toBeInTheDocument();
    expect(localStorage.getItem('bpm.recentSearches')).toBe('[]');
  });

  it('passes typing to the search', async () => {
    const { user } = setup();
    await user.type(screen.getByRole('searchbox', { name: 'Global search' }), 'm');
    expect(state.setQuery).toHaveBeenCalledWith('m');
  });

  it('picking a result opens it and remembers the query', async () => {
    state = makeState({ query: 'meh', trimmed: 'meh', results: [party], selectedKey: party.key });
    const { user } = setup();
    await user.click(screen.getByRole('option', { name: /Mehta Builders/ }));
    expect(state.reset).toHaveBeenCalled();
    expect(screen.getByRole('status', { name: 'location' })).toHaveTextContent('/parties/p1');
    expect(JSON.parse(localStorage.getItem('bpm.recentSearches')!)).toEqual(['meh']);
  });

  it('says when nothing matches', () => {
    state = makeState({ query: 'zz', trimmed: 'zz' });
    setup();
    expect(screen.getByText('No matches for “zz”')).toBeInTheDocument();
  });

  it('shows indexing and document search progress', () => {
    state = makeState({ query: 'inv', trimmed: 'inv', indexing: true, docsLoading: true });
    setup();
    expect(screen.getByText('Indexing…')).toBeInTheDocument();
    expect(screen.getByText('Searching bills & challans…')).toBeInTheDocument();
  });
});
