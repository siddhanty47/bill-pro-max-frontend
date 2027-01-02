/**
 * @file Phone search page (Amazon-style): back arrow + search box on top, recent searches while
 * empty, live results as you type. Same engine as the desktop header search.
 */
import { useAccess } from '../../access/AccessContext';
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useGlobalSearch } from '../GlobalSearch/useGlobalSearch';
import { SearchResultRow } from '../GlobalSearch/SearchResultRow';
import type { SearchResult } from '../GlobalSearch/searchEngine';
import {
  addRecentSearch,
  clearRecentSearches,
  getRecentSearches,
} from '../GlobalSearch/recentSearches';
import { Button, Icon, SearchInput } from '../ui';
import { FullScreenPanel } from './FullScreenPanel';
import { usePhonePanel } from './usePhonePanel';
import styles from './SearchPanel.module.css';

export function SearchPanel({ onClose }: { onClose: () => void }) {
  const s = useGlobalSearch();
  const { seesMoney } = useAccess();
  const { goFromPanel } = usePhonePanel();
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [recent, setRecent] = useState(getRecentSearches);

  // Before FullScreenPanel's own effect focuses the panel: that would drop the keyboard the Search
  // tab just raised (`holdKeyboard`).
  useLayoutEffect(() => {
    inputRef.current?.focus();
  }, []);

  const pick = (r: SearchResult) => {
    addRecentSearch(s.trimmed);
    s.reset();
    goFromPanel(r.href);
  };

  const empty = s.trimmed && s.results.length === 0 && !s.docsLoading && !s.indexing;

  return (
    <FullScreenPanel
      title="Search"
      onClose={onClose}
      headerContent={
        <SearchInput
          ref={inputRef}
          className={styles.input}
          label="Global search"
          placeholder={
            seesMoney ? 'Search parties, items, bills…' : 'Search parties, items, challans…'
          }
          value={s.query}
          onChange={e => s.setQuery(e.target.value)}
          maxLength={60}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
        />
      }
    >
      {!s.trimmed ? (
        recent.length > 0 && (
          <section>
            <div className={styles.recentHead}>
              <h2 className={styles.heading}>Recent searches</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  clearRecentSearches();
                  setRecent([]);
                }}
              >
                Clear
              </Button>
            </div>
            <ul className={styles.recent} aria-label="Recent searches">
              {recent.map(q => (
                <li key={q}>
                  <button type="button" className={styles.recentRow} onClick={() => s.setQuery(q)}>
                    <Icon name="search" size={16} />
                    <span>{q}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )
      ) : (
        <ul id={listId} role="listbox" aria-label="Search results" className={styles.results}>
          {s.docsFirst && s.docsLoading && <ProgressRow />}
          {s.results.map(r => (
            <SearchResultRow
              key={r.key}
              id={`${listId}-${r.key.replace(/[^\w-]/g, '_')}`}
              result={r}
              query={s.trimmed}
              selected={false}
              onHover={() => {}}
              onPick={() => pick(r)}
            />
          ))}
          {!s.docsFirst && s.docsLoading && <ProgressRow />}
          {s.indexing && s.results.length === 0 && <Note>Indexing…</Note>}
          {s.docsError && <Note>Couldn&rsquo;t search bills &amp; challans</Note>}
          {empty && !s.docsError && <Note>No matches for &ldquo;{s.trimmed}&rdquo;</Note>}
        </ul>
      )}
    </FullScreenPanel>
  );
}

function ProgressRow() {
  return <Note>Searching bills &amp; challans…</Note>;
}

function Note({ children }: { children: ReactNode }) {
  return (
    <li role="presentation" className={styles.note}>
      {children}
    </li>
  );
}
