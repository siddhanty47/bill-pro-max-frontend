/**
 * ListToolbar: search and filters of every list, the same everywhere.
 * Desktop: one FilterBar row (search, then each filter as a Select or a segmented control).
 * Phones: search with a Filter button beside it; under them one scrolling row of chips: the
 * filters in use that came from the sheet (tap to remove), then the list's `quick` filter.
 * The Filter button opens a sheet with every filter and "Show N bills". It stays pinned while
 * the list scrolls. Filters apply as they are picked, so the count is always live.
 */
import { useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { DateInput } from './DateInput';
import { Field, Select } from './Field';
import { FilterBar } from './FilterBar';
import { Icon } from './Icon';
import { SearchInput } from './SearchInput';
import { SegmentedControl, type SegmentedOption } from './SegmentedControl';
import { formatDate } from '../../utils/format';
import styles from './ListToolbar.module.css';

export type ListFilterOption = {
  value: string;
  label: string;
  dot?: SegmentedOption<string>['dot'];
};

type FilterBase = {
  id: string;
  /** Names the control and the sheet group, e.g. "Status" */
  label: string;
};

/** One choice. The first option is "no filter" (value '' or 'all'). */
export type ListChoiceFilter = FilterBase & {
  kind?: 'choice';
  options: ListFilterOption[];
  value: string;
  onChange: (value: string) => void;
  /** Phones: this filter's options are the chip row (one per list, the one used most) */
  quick?: boolean;
  /** Desktop: a segmented control instead of a Select */
  segmented?: boolean;
  /** Always set, with nothing to clear (a month, a year) */
  required?: boolean;
};

/** A from/to day range (`YYYY-MM-DD`, '' = open) */
export type ListDateFilter = FilterBase & {
  kind: 'dates';
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
};

export type ListFilter = ListChoiceFilter | ListDateFilter;

export type ListToolbarProps = {
  search?: {
    label: string;
    placeholder: string;
    value: string;
    onChange: (value: string) => void;
    hint?: string;
  };
  /** The search box, e.g. to focus it with the `/` key */
  searchRef?: Ref<HTMLInputElement>;
  filters?: ListFilter[];
  /** Rows the filters leave (sheet button "Show 12 bills"); undefined while loading */
  count?: number;
  noun: { one: string; many: string };
};

/** Up to this many options are chips in the sheet; more are a Select. */
const MAX_CHIPS = 8;

const isDates = (f: ListFilter): f is ListDateFilter => f.kind === 'dates';
const isSet = (f: ListFilter) =>
  isDates(f) ? !!(f.from || f.to) : !f.required && f.value !== (f.options[0]?.value ?? '');

/** Narrows the list now: set by the person, or always set (a month) */
const isOn = (f: ListFilter) => isSet(f) || (!isDates(f) && !!f.required);

function clear(f: ListFilter) {
  if (isDates(f)) f.onChange({ from: '', to: '' });
  else if (!f.required) f.onChange(f.options[0]?.value ?? '');
}

function appliedLabel(f: ListFilter): string {
  if (!isDates(f)) return f.options.find(o => o.value === f.value)?.label ?? f.value;
  if (f.from && f.to) return `${formatDate(f.from)} – ${formatDate(f.to)}`;
  return f.from ? `From ${formatDate(f.from)}` : `Until ${formatDate(f.to)}`;
}

/**
 * Radio chips: arrow keys move and pick, like the kit SegmentedControl. `short`: the first one
 * reads just "All" (the chip row under the search box).
 */
function ChoiceChips({ filter, short }: { filter: ListChoiceFilter; short?: boolean }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const { options, value, onChange } = filter;
  const current = Math.max(
    0,
    options.findIndex(o => o.value === value)
  );
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (current + step + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  return options.map((o, i) => (
    <button
      key={o.value}
      ref={el => {
        refs.current[i] = el;
      }}
      type="button"
      role="radio"
      aria-checked={i === current}
      tabIndex={i === current ? 0 : -1}
      className={styles.chip}
      onClick={() => onChange(o.value)}
      onKeyDown={onKeyDown}
    >
      {short && i === 0 && !filter.required ? 'All' : o.label}
    </button>
  ));
}

function DesktopFilter({ filter }: { filter: ListFilter }) {
  if (isDates(filter)) {
    const { from, to, onChange } = filter;
    return (
      <>
        <Field label="From">
          <DateInput
            value={from}
            onChange={v => onChange({ from: v, to })}
            clearable
            className={from ? styles.on : undefined}
          />
        </Field>
        <Field label="To">
          <DateInput
            value={to}
            onChange={v => onChange({ from, to: v })}
            clearable
            className={to ? styles.on : undefined}
          />
        </Field>
      </>
    );
  }
  if (filter.segmented) {
    return (
      <SegmentedControl
        label={filter.label}
        options={filter.options}
        value={filter.value}
        onChange={filter.onChange}
      />
    );
  }
  return (
    <Select
      aria-label={filter.label}
      className={isOn(filter) ? styles.on : undefined}
      value={filter.value}
      onChange={e => filter.onChange(e.target.value)}
    >
      {filter.options.map(o => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}

function SheetFilter({ filter }: { filter: ListFilter }) {
  if (isDates(filter)) {
    return (
      <fieldset className={styles.group}>
        <legend>{filter.label}</legend>
        <div className={styles.dates}>
          <DesktopFilter filter={filter} />
        </div>
      </fieldset>
    );
  }
  if (filter.options.length > MAX_CHIPS) {
    return (
      <Field label={filter.label}>
        <Select value={filter.value} onChange={e => filter.onChange(e.target.value)}>
          {filter.options.map(o => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Field>
    );
  }
  return (
    <fieldset className={styles.group}>
      <legend>{filter.label}</legend>
      <div className={styles.options} role="radiogroup" aria-label={filter.label}>
        <ChoiceChips filter={filter} />
      </div>
    </fieldset>
  );
}

export function ListToolbar({ search, searchRef, filters = [], count, noun }: ListToolbarProps) {
  const phone = useMediaQuery(PHONE_QUERY);
  const [sheetOpen, setSheetOpen] = useState(false);

  const searchBox = search && (
    <SearchInput
      ref={searchRef}
      label={search.label}
      hint={search.hint}
      placeholder={search.placeholder}
      value={search.value}
      onChange={e => search.onChange(e.target.value)}
      onClear={() => search.onChange('')}
      className={phone ? styles.search : undefined}
    />
  );

  if (!phone) {
    return (
      <FilterBar>
        {searchBox}
        {filters.map(f => (
          <DesktopFilter key={f.id} filter={f} />
        ))}
      </FilterBar>
    );
  }

  const quick = filters.find((f): f is ListChoiceFilter => !isDates(f) && !!f.quick);
  const sheetFilters = filters.filter(f => f !== quick);
  const applied = sheetFilters.filter(isSet);
  const appliedCount = applied.length;
  // Always set (a month): its chip shows the value and opens the sheet to change it
  const fixed = sheetFilters.filter(f => !isDates(f) && f.required);

  return (
    <div className={styles.bar} data-no-swipe>
      {search && (
        <div className={styles.line}>
          {searchBox}
          {search && sheetFilters.length > 0 && (
            <button
              type="button"
              className={styles.filterButton}
              data-active={appliedCount > 0 || undefined}
              aria-label={appliedCount > 0 ? `Filters, ${appliedCount} on` : 'Filters'}
              aria-haspopup="dialog"
              onClick={() => setSheetOpen(true)}
            >
              <Icon name="filter" size={18} />
              {appliedCount > 0 && (
                <span className={styles.badge} aria-hidden="true">
                  {appliedCount}
                </span>
              )}
            </button>
          )}
        </div>
      )}
      {(quick || appliedCount > 0 || fixed.length > 0) && (
        <div className={styles.chips}>
          {fixed.map(f => (
            <button
              key={f.id}
              type="button"
              className={`${styles.chip} ${styles.applied}`}
              aria-label={`${f.label}: ${appliedLabel(f)}`}
              aria-haspopup="dialog"
              onClick={() => setSheetOpen(true)}
            >
              {appliedLabel(f)}
              <Icon name="chevron-down" size={12} />
            </button>
          ))}
          {applied.map(f => (
            <button
              key={f.id}
              type="button"
              className={`${styles.chip} ${styles.applied}`}
              aria-label={`Remove ${f.label.toLowerCase()} filter: ${appliedLabel(f)}`}
              onClick={() => clear(f)}
            >
              {appliedLabel(f)}
              <Icon name="close" size={12} />
            </button>
          ))}
          {quick && (
            <div className={styles.chipGroup} role="radiogroup" aria-label={quick.label}>
              <ChoiceChips filter={quick} short />
            </div>
          )}
        </div>
      )}
      <BottomSheet isOpen={sheetOpen} onClose={() => setSheetOpen(false)} title="Filters">
        <div className={styles.sheet}>
          {sheetFilters.map(f => (
            <SheetFilter key={f.id} filter={f} />
          ))}
          <div className={styles.foot}>
            <Button disabled={appliedCount === 0} onClick={() => applied.forEach(clear)}>
              Clear all
            </Button>
            <Button variant="primary" onClick={() => setSheetOpen(false)}>
              {count === undefined
                ? 'Show results'
                : `Show ${count.toLocaleString('en-IN')} ${count === 1 ? noun.one : noun.many}`}
            </Button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
