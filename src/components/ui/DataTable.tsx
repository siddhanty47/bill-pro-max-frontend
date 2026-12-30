import {
  Fragment,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { EmptyState } from './EmptyState';
import { Button } from './Button';
import { Checkbox } from './Field';
import { Icon } from './Icon';
import { Skeleton, SkeletonGroup } from './Skeleton';
import { Pagination } from './Pagination';
import { fromInnerControl } from './innerControl';
import type { ValueTone } from './status';
import { Table, THead, TBody, Tr, Th, Td } from './Table';
import { RowLinkContext, type RowLinkValue } from './rowLink';
import { useNavigate } from 'react-router-dom';
import { formatDate } from '../../utils/format';
import { recordNavState, type ServerListSource } from '../../utils/recordNav';
import styles from './DataTable.module.css';

export type Column<T> = {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
  align?: 'left' | 'right';
  mono?: boolean;
  hideOnMobile?: boolean;
  nowrap?: boolean;
  /** Colour this row's value (e.g. a negative count): passed to the cell's `Td tone`. */
  tone?: (row: T) => ValueTone | undefined;
};

/**
 * Phone (≤768) list row, the same on every list. Line 1: leading + title (who or what the row
 * is about), `value` right (the one figure people scan for). Line 2: subtitle, badge right.
 * Line 3: meta parts joined with " · " (empty parts skipped), actions right. Without a `value`
 * the badge moves up to line 1. A `date` stands left of all three lines. Actions never trigger
 * the row click.
 */
export type DataTableMobile<T> = {
  title: (row: T) => ReactNode;
  leading?: (row: T) => ReactNode;
  /** The row's figure (amount, quantity), right-aligned in mono */
  value?: (row: T) => ReactNode;
  valueTone?: (row: T) => ValueTone | undefined;
  /** The row's own date as a block on the left: big day, month, and the year when not this one */
  date?: (row: T) => string | Date | null | undefined;
  /** Rows under one heading while this stays the same (a day, a month); rows must be sorted by it */
  group?: (row: T) => string;
  badge?: (row: T) => ReactNode;
  subtitle?: (row: T) => ReactNode;
  meta?: (row: T) => ReactNode[];
  actions?: (row: T) => ReactNode;
  /** `below` (default): right end of the last line. `trailing`: top-right of the title line, after any badge. */
  actionsPlacement?: 'below' | 'trailing';
};

/**
 * Opt-in row selection (controlled). Adds a leading checkbox column (header = select /
 * clear every selectable row on the current page) and a leading checkbox on phone-list
 * items. Checkbox clicks never open the row.
 */
export type DataTableSelection<T> = {
  /** Selected row keys (`rowKey`). */
  selected: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
  /** Rows that can't be selected get no checkbox (default: every row). */
  isSelectable?: (row: T) => boolean;
  /** The row checkbox's accessible name, e.g. "Select INV-0012" (default "Select row"). */
  label?: (row: T) => string;
};

/** Clickable headings (controlled; `useListSort().header`). The caller sorts the rows. */
export type DataTableSort = {
  /** Keys of the columns that can be sorted */
  columns: string[];
  /** The column in use, and its direction */
  column?: string;
  order: 'asc' | 'desc';
  /** `first`: the direction for a column not in use yet (numbers start with the biggest) */
  onSort: (column: string, first: 'asc' | 'desc') => void;
};

/** A heading: plain, or a button with an arrow showing the direction in use. */
function HeadCell<T>({ column: c, sort }: { column: Column<T>; sort?: DataTableSort }) {
  const cell = { align: c.align, hideOnMobile: c.hideOnMobile, nowrap: c.nowrap };
  if (!sort?.columns.includes(c.key)) return <Th {...cell}>{c.header}</Th>;
  const active = sort.column === c.key;
  const ascending = sort.order === 'asc';
  return (
    <Th {...cell} aria-sort={active ? (ascending ? 'ascending' : 'descending') : undefined}>
      <button
        type="button"
        className={[
          styles.sort,
          c.align === 'right' ? styles.sortRight : '',
          active ? styles.sortActive : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={() => sort.onSort(c.key, c.align === 'right' ? 'desc' : 'asc')}
      >
        {c.header}
        <Icon name={active && ascending ? 'arrow-up' : 'arrow-down'} size={12} />
      </button>
    </Th>
  );
}

export type DataTableProps<T> = {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  /**
   * Detail path of a row. Makes rows clickable (like `onRowClick`, which it overrides) and
   * lets the detail page step Prev/Next through this table: links in the row to the same
   * path (`DocNumber`/`TextLink`) carry the nav state too.
   */
  rowLink?: (row: T) => string;
  empty?: ReactNode;
  /** Names the table (and the phone list). */
  'aria-label'?: string;
  /** When set, phones get a two-line list instead of the scrolling table. */
  mobile?: DataTableMobile<T>;
  /** Phones: names the rows in the count line above the list ("62 bills") */
  noun?: { one: string; many: string };
  /** First load: placeholder rows in the table's own shape. The string is read out ("Loading bills…") */
  loading?: string | false;
  /** New rows are on the way (search, filter, page): the old ones stay, dimmed */
  refreshing?: boolean;
  /**
   * Rows per page when the table pages `rows` itself (default 25). The pager only
   * appears when there are more rows than this, and it goes back to page 1 when
   * the rows change (a filter or search).
   */
  pageSize?: number;
  /**
   * Controlled client page (1-based) when the table pages `rows` itself (no `pagination`):
   * the table shows this page and reports changes through `onPageChange`. The parent then
   * resets it on a filter change. Without it the table keeps its own page.
   */
  page?: number;
  onPageChange?: (page: number) => void;
  /**
   * Server-side paging: `rows` is already the current page and the backend gave
   * `total`. The table shows the pager and calls `onPageChange`; it does not slice.
   */
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    onPageChange: (page: number) => void;
    /** The list args of a server-paged challan/bill table, so Prev/Next can fetch neighbouring pages. */
    navSource?: ServerListSource;
  };
  /** Headings that sort when clicked; see `DataTableSort`. */
  sort?: DataTableSort;
  /** Row selection with a checkbox column; see `DataTableSelection`. */
  selection?: DataTableSelection<T>;
};

/** Default rows per page for every table. */
export const DEFAULT_PAGE_SIZE = 25;

const isEmpty = (n: ReactNode) => n === null || n === undefined || n === false || n === '';

/** Per-row selection state handed to the table body and the phone list. */
type RowSelect<T> = {
  canSelect: (row: T) => boolean;
  isSelected: (row: T) => boolean;
  toggle: (row: T) => void;
  label: (row: T) => string;
};

/** A row checkbox inside a label, so the whole (≥44px on phones) hit area toggles it. */
function RowCheckbox<T>({ row, select }: { row: T; select: RowSelect<T> }) {
  return (
    <label className={styles.selectHit}>
      <Checkbox
        aria-label={select.label(row)}
        checked={select.isSelected(row)}
        onChange={() => select.toggle(row)}
      />
    </label>
  );
}

/** The day a row happened, at its left edge. Without a date the column stays, so titles line up. */
function DateBlock({ date }: { date: string | Date | null | undefined }) {
  const text = formatDate(date);
  const [day, month, year] = text.split(' ');
  return (
    <div className={styles.date}>
      {text && (
        <time className={styles.dateParts}>
          <span className={styles.srOnly}>{text}</span>
          <span className={styles.day} aria-hidden="true">
            {day}
          </span>
          <span className={styles.month} aria-hidden="true">
            {month}
          </span>
          {year && (
            <span className={styles.year} aria-hidden="true">
              {year}
            </span>
          )}
        </time>
      )}
    </div>
  );
}

function MobileList<T>({
  spec,
  rows,
  rowKey,
  onRowClick,
  rowState,
  ariaLabel,
  select,
  picking,
}: {
  spec: DataTableMobile<T>;
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T, i: number) => void;
  rowState?: (row: T, i: number) => RowLinkValue | null;
  ariaLabel?: string;
  select?: RowSelect<T>;
  /** Selection mode: checkboxes show and a tap on a row ticks it */
  picking: boolean;
}) {
  return (
    <ul className={styles.list} aria-label={ariaLabel}>
      {rows.map((row, i) => {
        const group = spec.group?.(row);
        const startsGroup = !!group && (i === 0 || spec.group?.(rows[i - 1]) !== group);
        const value = spec.value?.(row);
        const hasValue = !isEmpty(value);
        const tone = spec.valueTone?.(row);
        const badge = spec.badge?.(row);
        const subtitle = spec.subtitle?.(row);
        const meta = (spec.meta?.(row) ?? []).filter(m => !isEmpty(m));
        const actions = spec.actions?.(row);
        const trailing = spec.actionsPlacement === 'trailing';
        const activate = picking
          ? () => {
              if (select?.canSelect(row)) select.toggle(row);
            }
          : onRowClick && (() => onRowClick(row, i));
        const interactive = activate
          ? {
              tabIndex: 0,
              onClick: (e: MouseEvent<HTMLLIElement>) => {
                if (!fromInnerControl(e)) activate();
              },
              onKeyDown: (e: KeyboardEvent<HTMLLIElement>) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  // Space would otherwise scroll the page.
                  if (e.key === ' ') e.preventDefault();
                  activate();
                }
              },
            }
          : {};
        const link = rowState?.(row, i) ?? null;
        const selected = select?.isSelected(row) ?? false;
        const body = (
          <>
            <div className={styles.line1}>
              {spec.leading?.(row)}
              <span className={styles.title}>{spec.title(row)}</span>
              {(hasValue || !isEmpty(badge) || (trailing && !isEmpty(actions))) && (
                <span className={styles.end}>
                  {hasValue ? (
                    <span
                      className={[styles.value, 'mono', tone ? styles[tone] : '']
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {value}
                    </span>
                  ) : (
                    !isEmpty(badge) && <span className={styles.badge}>{badge}</span>
                  )}
                  {trailing && !isEmpty(actions) && (
                    <span className={styles.trailing}>{actions}</span>
                  )}
                </span>
              )}
            </div>
            {(!isEmpty(subtitle) || (hasValue && !isEmpty(badge))) && (
              <div className={styles.line2}>
                <span className={styles.subtitle}>{subtitle}</span>
                {hasValue && !isEmpty(badge) && <span className={styles.badge}>{badge}</span>}
              </div>
            )}
            {(meta.length > 0 || (!trailing && !isEmpty(actions))) && (
              <div className={styles.line3}>
                <div className={styles.meta}>
                  {meta.map((m, i) => (
                    <Fragment key={i}>
                      {i > 0 && <span aria-hidden="true"> · </span>}
                      {m}
                    </Fragment>
                  ))}
                </div>
                {!trailing && !isEmpty(actions) && <div className={styles.actions}>{actions}</div>}
              </div>
            )}
          </>
        );
        return (
          <RowLinkContext.Provider key={rowKey(row)} value={link}>
            {startsGroup && (
              <li className={styles.group} role="presentation">
                {group}
              </li>
            )}
            <li
              className={[
                styles.item,
                activate ? styles.clickable : '',
                picking ? styles.withSelect : '',
                spec.date ? styles.withDate : '',
                selected ? styles.selected : '',
              ]
                .filter(Boolean)
                .join(' ')}
              data-selected={select ? selected : undefined}
              {...interactive}
            >
              {picking && select && (
                <span className={styles.selectSlot}>
                  {select.canSelect(row) && <RowCheckbox row={row} select={select} />}
                </span>
              )}
              {spec.date && <DateBlock date={spec.date(row)} />}
              {picking || spec.date ? <div className={styles.body}>{body}</div> : body}
            </li>
          </RowLinkContext.Provider>
        );
      })}
    </ul>
  );
}

const SKELETON_ROWS = [0, 1, 2, 3, 4, 5];

/** Placeholder rows while the first page loads: the table's headings stay, only cells are bones. */
function LoadingRows<T>({
  columns,
  mobile,
  label,
  noun,
}: Pick<DataTableProps<T>, 'columns' | 'mobile' | 'noun'> & { label: string }) {
  return (
    <SkeletonGroup label={label}>
      <div aria-hidden="true">
        <Table className={mobile ? styles.tableView : undefined}>
          <THead>
            <Tr>
              {columns.map(c => (
                <Th key={c.key} align={c.align} hideOnMobile={c.hideOnMobile} nowrap={c.nowrap}>
                  {c.header}
                </Th>
              ))}
            </Tr>
          </THead>
          <TBody>
            {SKELETON_ROWS.map(r => (
              <Tr key={r}>
                {columns.map(c => (
                  <Td key={c.key} hideOnMobile={c.hideOnMobile}>
                    <Skeleton className={styles.boneCell} />
                  </Td>
                ))}
              </Tr>
            ))}
          </TBody>
        </Table>
      </div>
      {mobile && (
        <div className={styles.loadingList} aria-hidden="true">
          {noun && (
            <div className={styles.countLine}>
              <Skeleton className={styles.boneCount} />
            </div>
          )}
          {SKELETON_ROWS.map(r => (
            <div
              key={r}
              className={[styles.item, mobile.date ? styles.withDate : '']
                .filter(Boolean)
                .join(' ')}
            >
              {mobile.date && (
                <div className={styles.date}>
                  <Skeleton className={styles.boneDate} />
                </div>
              )}
              <div className={styles.body}>
                <div className={styles.line1}>
                  <Skeleton className={styles.boneTitle} />
                  <span className={styles.end}>
                    <Skeleton className={styles.boneValue} />
                  </span>
                </div>
                <Skeleton className={styles.boneMeta} />
              </div>
            </div>
          ))}
        </div>
      )}
    </SkeletonGroup>
  );
}

function DataTableView<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  rowLink,
  navigate,
  empty,
  'aria-label': ariaLabel,
  mobile,
  noun,
  loading,
  refreshing = false,
  pageSize = DEFAULT_PAGE_SIZE,
  pagination,
  sort,
  selection,
  page: controlledPage,
  onPageChange: onClientPageChange,
}: DataTableProps<T> & { navigate?: (to: string, state: RowLinkValue['state']) => void }) {
  const paths = useMemo(() => (rowLink ? rows.map(rowLink) : []), [rows, rowLink]);
  const [ownPage, setOwnPage] = useState(1);
  // Back to page 1 when the rows change (filter/search) — adjusted during render.
  const signature = `${rows.length}:${rows.length ? rowKey(rows[0]) : ''}`;
  const [lastSignature, setLastSignature] = useState(signature);
  if (signature !== lastSignature) {
    setLastSignature(signature);
    setOwnPage(1);
  }

  const [picking, setPicking] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  if (loading) {
    return <LoadingRows columns={columns} mobile={mobile} label={loading} noun={noun} />;
  }

  if (rows.length === 0) return <>{empty ?? <EmptyState title="Nothing here yet" />}</>;

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const clientPage = Math.min(controlledPage ?? ownPage, pageCount);
  const setClientPage = (next: number) => {
    setOwnPage(next);
    onClientPageChange?.(next);
  };
  const visible = pagination
    ? rows
    : rows.slice((clientPage - 1) * pageSize, clientPage * pageSize);
  const offset = pagination ? 0 : (clientPage - 1) * pageSize;
  const server =
    pagination?.navSource === undefined
      ? undefined
      : { source: pagination.navSource, page: pagination.page, total: pagination.total };
  const rowState = rowLink
    ? (_row: T, i: number): RowLinkValue => ({
        to: paths[offset + i],
        state: recordNavState({ paths, index: offset + i, ...(server && { server }) }),
      })
    : undefined;
  const activate =
    rowLink && navigate
      ? (row: T, i: number) => {
          const link = rowState!(row, i);
          navigate(link.to, link.state);
        }
      : onRowClick
        ? (row: T) => onRowClick(row)
        : undefined;
  const select: RowSelect<T> | undefined = selection && {
    canSelect: row => selection.isSelectable?.(row) ?? true,
    isSelected: row => selection.selected.has(rowKey(row)),
    toggle: row => {
      const next = new Set(selection.selected);
      const key = rowKey(row);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      selection.onChange(next);
    },
    label: row => selection.label?.(row) ?? 'Select row',
  };
  // Header checkbox: every selectable row on the current page.
  const pageKeys = select ? visible.filter(select.canSelect).map(rowKey) : [];
  const pickedOnPage = selection ? pageKeys.filter(k => selection.selected.has(k)).length : 0;
  const allPicked = pageKeys.length > 0 && pickedOnPage === pageKeys.length;
  const togglePage = () => {
    if (!selection) return;
    const next = new Set(selection.selected);
    pageKeys.forEach(k => (allPicked ? next.delete(k) : next.add(k)));
    selection.onChange(next);
  };
  /** A new page starts at its first row, not wherever the pager was. */
  const turnTo = (change: (page: number) => void) => (next: number) => {
    change(next);
    const top = topRef.current;
    if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: 'start' });
  };
  const pager = pagination ? (
    <Pagination
      page={pagination.page}
      pageSize={pagination.pageSize}
      total={pagination.total}
      onPageChange={turnTo(pagination.onPageChange)}
      label={ariaLabel ? `${ariaLabel} pages` : undefined}
    />
  ) : (
    <Pagination
      page={clientPage}
      pageSize={pageSize}
      total={rows.length}
      onPageChange={turnTo(setClientPage)}
      label={ariaLabel ? `${ariaLabel} pages` : undefined}
    />
  );

  const table = (
    <Table
      aria-label={ariaLabel}
      className={
        [mobile ? styles.tableView : '', select ? styles.selecting : '']
          .filter(Boolean)
          .join(' ') || undefined
      }
    >
      <THead>
        <Tr>
          {select && (
            <Th className={styles.selectCell}>
              <label className={styles.selectHit}>
                <Checkbox
                  aria-label="Select all on this page"
                  checked={allPicked}
                  disabled={pageKeys.length === 0}
                  ref={el => {
                    if (el) el.indeterminate = pickedOnPage > 0 && !allPicked;
                  }}
                  onChange={togglePage}
                />
              </label>
            </Th>
          )}
          {columns.map(c => (
            <HeadCell key={c.key} column={c} sort={sort} />
          ))}
        </Tr>
      </THead>
      <TBody>
        {visible.map((row, i) => (
          <RowLinkContext.Provider key={rowKey(row)} value={rowState?.(row, i) ?? null}>
            <Tr
              onClick={activate ? () => activate(row, i) : undefined}
              className={select?.isSelected(row) ? styles.selected : undefined}
              data-selected={select ? select.isSelected(row) : undefined}
            >
              {select && (
                // The whole cell is the checkbox's: a near miss toggles it, never opens the row.
                <Td
                  className={styles.selectCell}
                  onClick={e => {
                    e.stopPropagation();
                    if (e.target === e.currentTarget && select.canSelect(row)) select.toggle(row);
                  }}
                >
                  {select.canSelect(row) && <RowCheckbox row={row} select={select} />}
                </Td>
              )}
              {columns.map(c => (
                <Td
                  key={c.key}
                  align={c.align}
                  mono={c.mono}
                  hideOnMobile={c.hideOnMobile}
                  nowrap={c.nowrap}
                  tone={c.tone?.(row)}
                >
                  {c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key] ?? '')}
                </Td>
              ))}
            </Tr>
          </RowLinkContext.Provider>
        ))}
      </TBody>
    </Table>
  );
  const className = [styles.root, refreshing ? styles.refreshing : ''].filter(Boolean).join(' ');
  if (!mobile) {
    return (
      <div ref={topRef} className={className} aria-busy={refreshing || undefined}>
        {table}
        {pager}
      </div>
    );
  }

  const total = pagination ? pagination.total : rows.length;
  // Ticked rows always show their boxes, however they were ticked.
  const showBoxes = !!select && (picking || (selection?.selected.size ?? 0) > 0);
  const stopPicking = () => {
    setPicking(false);
    selection?.onChange(new Set());
  };
  // Both render; CSS shows the table above 768px and the list at or below it.
  return (
    <div ref={topRef} className={className} aria-busy={refreshing || undefined}>
      {table}
      {(noun || (select && pageKeys.length > 0)) && (
        <div className={styles.countLine}>
          {noun && (
            <span>
              <span className="mono">{total.toLocaleString('en-IN')}</span>{' '}
              {total === 1 ? noun.one : noun.many}
            </span>
          )}
          {select && pageKeys.length > 0 && (
            <span className={styles.countActions}>
              {showBoxes ? (
                <>
                  <Button variant="ghost" size="sm" onClick={togglePage}>
                    {allPicked ? 'Untick all' : 'Select all on this page'}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={stopPicking}>
                    Done
                  </Button>
                </>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => setPicking(true)}>
                  Select
                </Button>
              )}
            </span>
          )}
        </div>
      )}
      <MobileList
        spec={mobile}
        rows={visible}
        rowKey={rowKey}
        onRowClick={activate}
        rowState={rowState}
        ariaLabel={ariaLabel}
        select={select}
        picking={showBoxes}
      />
      {pager}
    </div>
  );
}

/** Only mounted when `rowLink` is set, so tables without it keep working outside a router. */
function LinkedDataTable<T>(props: DataTableProps<T>) {
  const navigate = useNavigate();
  return <DataTableView {...props} navigate={(to, state) => navigate(to, { state })} />;
}

export function DataTable<T>(props: DataTableProps<T>) {
  return props.rowLink ? <LinkedDataTable {...props} /> : <DataTableView {...props} />;
}
