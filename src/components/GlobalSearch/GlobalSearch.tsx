/**
 * Header global search: fuzzy local entity search + server document lookup.
 * Desktop only: phones use the full-page `shell/SearchPanel`.
 */
import { useAccess } from '../../access/AccessContext';
import { useId, useRef, type KeyboardEvent } from 'react';
import { useAppNavigate } from '../appNavigate';
import { useHotkey } from '../../hooks/useHotkey';
import { usePlatform } from '../../hooks/usePlatform';
import { useGlobalSearch } from './useGlobalSearch';
import { SearchResultRow } from './SearchResultRow';
import type { SearchResult } from './searchEngine';
import styles from './GlobalSearch.module.css';

const svgProps = {
  width: 16,
  height: 16,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.3,
  strokeLinecap: 'square' as const,
  strokeLinejoin: 'miter' as const,
  'aria-hidden': true,
};

const SearchIcon = () => (
  <svg {...svgProps}>
    <circle cx="7" cy="7" r="4.5" />
    <path d="M10.5 10.5L14 14" />
  </svg>
);

export function GlobalSearch() {
  const s = useGlobalSearch();
  const { seesMoney } = useAccess();
  const navigate = useAppNavigate();
  const { isMac } = usePlatform();
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const optionId = (key: string) => `${listId}-opt-${key.replace(/[^\w-]/g, '_')}`;

  const focusSearch = () => {
    inputRef.current?.focus();
    inputRef.current?.select();
  };
  // No bare '/' binding: list pages already use '/' to focus their own search.
  useHotkey('ctrl+k', focusSearch, !s.hidden);
  useHotkey('meta+k', focusSearch, !s.hidden);

  if (s.hidden) return null;

  const listOpen = s.open && s.trimmed.length > 0;

  const closeAll = () => {
    s.setOpen(false);
    inputRef.current?.blur();
  };

  const go = (r: SearchResult) => {
    s.reset();
    closeAll();
    navigate(r.href);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        e.preventDefault();
        s.setOpen(true);
        s.move(e.key === 'ArrowDown' ? 1 : -1);
        break;
      case 'Enter':
        if (listOpen && s.selected) {
          e.preventDefault();
          go(s.selected);
        }
        break;
      case 'Escape':
        e.preventDefault();
        closeAll();
        break;
      case 'Tab':
        s.setOpen(false);
        break;
    }
  };

  const loadingRow = s.docsLoading && (
    <li role="presentation" className={styles.loadingRow}>
      Searching bills &amp; challans…
    </li>
  );
  const rows = s.results.map(r => (
    <SearchResultRow
      key={r.key}
      id={optionId(r.key)}
      result={r}
      query={s.trimmed}
      selected={r.key === s.selectedKey}
      onHover={() => s.select(r.key)}
      onPick={() => go(r)}
    />
  ));
  const empty = s.results.length === 0 && !s.docsLoading && !s.indexing;
  const indexingEmpty = s.indexing && s.results.length === 0;
  const status = !listOpen
    ? ''
    : indexingEmpty
      ? 'Indexing…'
      : empty
        ? `No matches for "${s.trimmed}"`
        : '';

  return (
    <div className={styles.root}>
      <div className={styles.panel}>
        <div className={styles.inputWrap}>
          <span className={styles.inputIcon}>
            <SearchIcon />
          </span>
          <input
            ref={inputRef}
            type="text"
            className={styles.input}
            placeholder={
              seesMoney ? 'Search parties, items, bills…' : 'Search parties, items, challans…'
            }
            value={s.query}
            onChange={e => {
              s.setQuery(e.target.value);
              s.setOpen(true);
            }}
            onFocus={() => s.setOpen(true)}
            onBlur={() => s.setOpen(false)}
            onKeyDown={onKeyDown}
            role="combobox"
            aria-expanded={listOpen}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={listOpen && s.selectedKey ? optionId(s.selectedKey) : undefined}
            aria-label="Global search"
            autoComplete="off"
            spellCheck={false}
            maxLength={60}
          />
          {s.indexing ? (
            <span className={styles.hint}>Indexing…</span>
          ) : (
            !s.query && <kbd className={styles.kbd}>{isMac ? '⌘K' : 'Ctrl K'}</kbd>
          )}
        </div>

        <ul
          id={listId}
          role="listbox"
          aria-label="Search results"
          className={`${styles.dropdown} ${listOpen ? styles.dropdownOpen : ''}`}
          // Keep focus in the input while clicking a row.
          onMouseDown={e => e.preventDefault()}
        >
          {listOpen && (
            <>
              {s.docsFirst && loadingRow}
              {rows}
              {!s.docsFirst && loadingRow}
              {indexingEmpty && (
                <li role="presentation" className={styles.emptyRow}>
                  Indexing…
                </li>
              )}
              {s.docsError && (
                <li role="presentation" className={styles.emptyRow}>
                  Couldn&rsquo;t search bills &amp; challans
                </li>
              )}
              {empty && !s.docsError && (
                <li role="presentation" className={styles.emptyRow}>
                  No matches for &ldquo;{s.trimmed}&rdquo;
                </li>
              )}
            </>
          )}
        </ul>
        <div className={styles.srOnly} role="status" aria-live="polite">
          {status}
        </div>
      </div>
    </div>
  );
}
