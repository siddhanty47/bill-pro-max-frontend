import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithProviders } from '../../test/render';
import type { ExpensesSummary } from '../../types';
import { ExpensesCard } from './ExpensesCard';

const summary = (over: Partial<ExpensesSummary> = {}): ExpensesSummary => ({
  purchases: 100000,
  payouts: 5000,
  salaries: 15000,
  total: 120000,
  lastMonthTotal: 150000,
  recent: [
    {
      kind: 'payout',
      id: 'pay1',
      date: '2026-12-10T00:00:00.000Z',
      partyId: 'p1',
      partyName: 'Mehta Builders',
      amount: 5000,
      reference: 'UTR9',
    },
    {
      kind: 'purchase',
      id: 'pur1',
      date: '2026-12-05T00:00:00.000Z',
      partyId: 'p2',
      partyName: 'U P Scaff',
      amount: 100000,
      reference: 'INV-77',
    },
  ],
  ...over,
});

const card = () =>
  screen.getByRole('heading', { name: 'Expenses' }).closest('section') as HTMLElement;

describe('ExpensesCard', () => {
  it('shows this month split into purchases, salaries and other payouts, linked to their pages', () => {
    renderWithProviders(<ExpensesCard expenses={summary()} />);
    expect(card()).toHaveTextContent('₹1,20,000 this month');
    expect(card()).toHaveTextContent('▼ down 20% vs last month');
    const rows = within(card()).getByRole('list', { name: 'Expenses this month' });
    expect(within(rows).getByRole('link', { name: 'Purchases' })).toHaveAttribute(
      'href',
      '/purchases'
    );
    expect(within(rows).getByRole('link', { name: 'Salaries' })).toHaveAttribute(
      'href',
      '/employees'
    );
    expect(within(rows).getByRole('link', { name: 'Other payouts' })).toHaveAttribute(
      'href',
      '/payments'
    );
    expect(within(rows).getByText('₹1,00,000')).toBeInTheDocument();
    expect(within(rows).getByText('₹15,000')).toBeInTheDocument();
    expect(within(rows).getByText('₹5,000')).toBeInTheDocument();
    expect(within(rows).getByText('Earned from attendance')).toBeInTheDocument();
  });

  it('leaves the salaries row out for a role that cannot see salaries', () => {
    renderWithProviders(<ExpensesCard expenses={summary({ salaries: undefined })} />);
    expect(screen.queryByRole('link', { name: 'Salaries' })).not.toBeInTheDocument();
  });

  it('lists the latest entries, each opening its purchase or payment', () => {
    renderWithProviders(<ExpensesCard expenses={summary()} />);
    const recent = within(card()).getByRole('list', { name: 'Latest expenses' });
    const links = within(recent).getAllByRole('link');
    expect(links.map(l => l.getAttribute('href'))).toEqual(['/payments/pay1', '/purchases/pur1']);
    expect(links[0]).toHaveTextContent('Mehta Builders');
    expect(links[0]).toHaveTextContent('UTR9');
    expect(links[0]).toHaveTextContent('₹5,000');
    expect(links[1]).toHaveTextContent('INV-77');
  });

  it('says so when nothing was spent', () => {
    renderWithProviders(
      <ExpensesCard
        expenses={summary({
          purchases: 0,
          payouts: 0,
          salaries: 0,
          total: 0,
          lastMonthTotal: 0,
          recent: [],
        })}
      />
    );
    expect(card()).toHaveTextContent('₹0 this month');
    expect(screen.queryByRole('list', { name: 'Latest expenses' })).not.toBeInTheDocument();
    expect(screen.queryByText(/vs last month/)).not.toBeInTheDocument();
  });
});
