import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithProviders } from '../../test/render';
import { stubPhone } from '../../test/phone';
import { ListToolbar, type ListFilter } from './ListToolbar';
import styles from './ListToolbar.module.css';

afterEach(() => vi.unstubAllGlobals());

const many = Array.from({ length: 10 }, (_, i) => ({ value: `c${i}`, label: `Category ${i}` }));

/** A list page's state around the toolbar. */
function Page({ count = 12 }: { count?: number }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [method, setMethod] = useState('');
  const [category, setCategory] = useState('');
  const [month, setMonth] = useState('nov');
  const [range, setRange] = useState({ from: '', to: '' });
  const filters: ListFilter[] = [
    {
      id: 'status',
      label: 'Status',
      quick: true,
      value: status,
      onChange: setStatus,
      options: [
        { value: '', label: 'All statuses' },
        { value: 'draft', label: 'Draft' },
        { value: 'paid', label: 'Paid' },
      ],
    },
    {
      id: 'method',
      label: 'Method',
      value: method,
      onChange: setMethod,
      options: [
        { value: '', label: 'All methods' },
        { value: 'cash', label: 'Cash' },
      ],
    },
    {
      id: 'category',
      label: 'Category',
      value: category,
      onChange: setCategory,
      options: [{ value: '', label: 'All categories' }, ...many],
    },
    {
      id: 'month',
      label: 'Month',
      required: true,
      value: month,
      onChange: setMonth,
      options: [
        { value: 'dec', label: 'December' },
        { value: 'nov', label: 'November' },
      ],
    },
    { id: 'dates', label: 'Dates', kind: 'dates', ...range, onChange: setRange },
  ];
  return (
    <>
      <ListToolbar
        search={{ label: 'Search bills', placeholder: 'Bill no.', value: q, onChange: setQ }}
        filters={filters}
        count={count}
        noun={{ one: 'bill', many: 'bills' }}
      />
      <output>{JSON.stringify({ q, status, method, category, month, ...range })}</output>
    </>
  );
}

const state = () => JSON.parse(document.querySelector('output')!.textContent!);

describe('ListToolbar on phones', () => {
  it('picks the quick filter from the chip row, by tap and by arrow key', async () => {
    stubPhone();
    const { user } = renderWithProviders(<Page />);
    const chips = screen.getByRole('radiogroup', { name: 'Status' });
    expect(within(chips).getByRole('radio', { name: 'All' })).toBeChecked();
    await user.click(within(chips).getByRole('radio', { name: 'Draft' }));
    expect(state().status).toBe('draft');
    await user.keyboard('{ArrowRight}');
    expect(state().status).toBe('paid');
    expect(within(chips).getByRole('radio', { name: 'Paid' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(state().status).toBe('');
    await user.keyboard('x');
    expect(state().status).toBe('');
  });

  it('filters from the sheet, shows what is on and removes it from its chip', async () => {
    stubPhone();
    const { user } = renderWithProviders(<Page />);
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    const sheet = screen.getByRole('dialog', { name: 'Filters' });
    expect(within(sheet).getByRole('button', { name: 'Clear all' })).toBeDisabled();
    await user.click(within(sheet).getByRole('radio', { name: 'Cash' }));
    await user.selectOptions(within(sheet).getByRole('combobox', { name: 'Category' }), 'c3');
    await user.click(within(sheet).getByRole('button', { name: 'Show 12 bills' }));
    expect(screen.queryByRole('dialog', { name: 'Filters' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters, 2 on' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove method filter: Cash' }));
    expect(state()).toMatchObject({ method: '', category: 'c3' });
  });

  it('clears every sheet filter at once but keeps a required one', async () => {
    stubPhone();
    const { user } = renderWithProviders(<Page count={1} />);
    expect(screen.getByRole('button', { name: 'Month: November' })).toHaveClass(styles.applied);
    await user.click(screen.getByRole('button', { name: 'Month: November' }));
    const sheet = screen.getByRole('dialog', { name: 'Filters' });
    await user.click(within(sheet).getByRole('radio', { name: 'Cash' }));
    await user.click(within(sheet).getByLabelText('From'));
    const calendar = screen.getByRole('dialog', { name: 'From' });
    await user.type(within(calendar).getByRole('textbox'), '01/12/2026{Enter}');
    await user.click(within(calendar).getByRole('button', { name: 'Done' }));
    expect(state().from).toBe('2026-12-01');
    await user.click(within(sheet).getByRole('button', { name: 'Clear all' }));
    expect(state()).toMatchObject({ method: '', from: '', month: 'nov' });
    expect(within(sheet).getByRole('button', { name: 'Show 1 bill' })).toBeInTheDocument();
  });

  it('empties the search with its clear button', async () => {
    stubPhone();
    const { user } = renderWithProviders(<Page />);
    await user.type(screen.getByRole('searchbox', { name: 'Search bills' }), 'meh');
    expect(state().q).toBe('meh');
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(state().q).toBe('');
  });
});

describe('ListToolbar on desktop', () => {
  it('shows every filter in the row, without a sheet', async () => {
    stubPhone(false);
    const { user } = renderWithProviders(<Page />);
    expect(screen.queryByRole('button', { name: 'Filters' })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'paid');
    expect(state().status).toBe('paid');
    expect(screen.getByLabelText('From')).toBeInTheDocument();
  });

  it('marks the filters that are on, a required one always', async () => {
    stubPhone(false);
    const { user } = renderWithProviders(<Page />);
    const status = screen.getByRole('combobox', { name: 'Status' });
    expect(status).not.toHaveClass(styles.on);
    expect(screen.getByRole('combobox', { name: 'Month' })).toHaveClass(styles.on);
    await user.selectOptions(status, 'paid');
    expect(status).toHaveClass(styles.on);
  });

  it('uses a segmented control when asked', async () => {
    stubPhone(false);
    const onChange = vi.fn();
    const { user } = renderWithProviders(
      <ListToolbar
        noun={{ one: 'challan', many: 'challans' }}
        filters={[
          {
            id: 'type',
            label: 'Type',
            segmented: true,
            value: 'all',
            onChange,
            options: [
              { value: 'all', label: 'All' },
              { value: 'return', label: 'Return' },
            ],
          },
        ]}
      />
    );
    await user.click(screen.getByRole('radio', { name: 'Return' }));
    expect(onChange).toHaveBeenCalledWith('return');
  });
});
