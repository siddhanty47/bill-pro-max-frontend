import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithProviders } from '../../test/render';
import { TopClients } from './TopClients';
import { IncomeAndSpending } from './IncomeAndSpending';
import type { TopClient } from '../../types';

const clients: TopClient[] = [
  { partyId: 'p1', name: 'Mehta Builders', billed12m: 300000 },
  { partyId: 'p2', name: 'Shree Infra', billed12m: 150000 },
  { partyId: 'p3', name: 'Om Constructions', billed12m: 90000 },
  { partyId: 'p4', name: 'Raj Developers', billed12m: 60000 },
];

describe('TopClients', () => {
  it('says how much of billing the top 3 bring, in amber from half', () => {
    renderWithProviders(
      <TopClients topClients={clients} otherClients={{ count: 7, billed12m: 400000 }} />
    );
    expect(screen.getByRole('heading', { name: 'Top clients' })).toBeInTheDocument();
    // 5,40,000 of 10,00,000
    const share = screen.getByText('54%');
    expect(share.closest('[class*="warning"]')).not.toBeNull();
    expect(screen.getByText(/Top 3 clients are/)).toBeInTheDocument();
    expect(
      screen.getByText('If one of them pays late, a large share of your income is late.')
    ).toBeInTheDocument();
  });

  it('links every client to its party page, folds the rest into others', () => {
    renderWithProviders(
      <TopClients topClients={clients} otherClients={{ count: 7, billed12m: 400000 }} />
    );
    expect(screen.getByRole('link', { name: 'Mehta Builders' })).toHaveAttribute(
      'href',
      '/parties/p1'
    );
    const list = screen.getByRole('list', { name: 'Top clients' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(5);
    expect(within(list).getByText('Others (7)')).toBeInTheDocument();
    expect(within(list).getByText('₹4L')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All parties →' })).toHaveAttribute('href', '/parties');
  });

  it('is not amber under half and names a single client', () => {
    renderWithProviders(
      <TopClients topClients={clients.slice(0, 1)} otherClients={{ count: 9, billed12m: 900000 }} />
    );
    expect(screen.getByText(/Top client is/)).toBeInTheDocument();
    expect(screen.getByText('25%').closest('[class*="warning"]')).toBeNull();
    expect(screen.queryByText(/Others \(/)).toBeInTheDocument();
  });

  it('says when nothing was billed', () => {
    renderWithProviders(<TopClients topClients={[]} otherClients={{ count: 0, billed12m: 0 }} />);
    expect(screen.getByText('Counted from bills of the last 12 months.')).toBeInTheDocument();
  });
});

describe('IncomeAndSpending', () => {
  it('splits 12 months of billing into rent, transport and damage', () => {
    renderWithProviders(
      <IncomeAndSpending
        monthLabel="Nov"
        incomeSplit={{ rent: 800000, transport: 150000, damage: 50000 }}
      />
    );
    expect(screen.getByRole('heading', { name: 'Income and spending' })).toBeInTheDocument();
    expect(screen.getByText(/billed in the last 12 months/)).toBeInTheDocument();
    const income = screen.getByRole('list', { name: 'Income, last 12 months' });
    expect(within(income).getByText('Rent')).toBeInTheDocument();
    expect(within(income).getByText('Transport')).toBeInTheDocument();
    expect(within(income).getByText('Damage & loss')).toBeInTheDocument();
    expect(within(income).getByText('₹8L')).toBeInTheDocument();
    expect(within(income).getByText('80%')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: /Spending/ })).not.toBeInTheDocument();
  });

  it("lists last month's spending, salaries only when known", () => {
    renderWithProviders(
      <IncomeAndSpending
        monthLabel="Nov"
        spending={{ salaries: 45000, payouts: 3000, stock: 240000, entries: 9000 }}
      />
    );
    expect(screen.getByText(/spent in Nov/)).toBeInTheDocument();
    const rows = screen.getByRole('list', { name: 'Spending, Nov' });
    expect(within(rows).getByRole('link', { name: 'Salaries' })).toHaveAttribute('href', '/team');
    // every purchase is stock: no separate purchases row
    expect(within(rows).queryByRole('link', { name: 'Other purchases' })).not.toBeInTheDocument();
    expect(within(rows).getAllByRole('listitem')).toHaveLength(4);
    expect(within(rows).getByRole('link', { name: 'Expenses' })).toHaveAttribute(
      'href',
      '/transactions'
    );
    expect(within(rows).getByRole('link', { name: 'Other payouts' })).toHaveAttribute(
      'href',
      '/transactions'
    );
    expect(within(rows).getByRole('link', { name: 'New stock' })).toBeInTheDocument();
    expect(within(rows).getByText('Counted in profit over 10 years')).toBeInTheDocument();
    expect(within(rows).getByText('₹2.4L')).toBeInTheDocument();
  });

  it('has no salaries row for roles that cannot see them', () => {
    renderWithProviders(
      <IncomeAndSpending monthLabel="Nov" spending={{ payouts: 0, stock: 0, entries: 0 }} />
    );
    expect(screen.queryByRole('link', { name: 'Salaries' })).not.toBeInTheDocument();
  });
});
