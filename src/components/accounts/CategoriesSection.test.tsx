import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { renderWithProviders, signedIn } from '../../test/render';
import { CategoriesSection } from './CategoriesSection';
import type { RootState } from '../../store';

function setup(role: string) {
  const patches: unknown[] = [];
  let settings: Record<string, unknown> = { expenseCategories: ['Diesel', 'Rent'] };
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Patel', settings }])),
    http.get(apiUrl('/businesses/biz-1/members'), () =>
      ok([{ _id: 'm1', businessId: 'biz-1', userId: 'u1', email: 'a@x.in', role }])
    ),
    http.patch(apiUrl('/businesses/biz-1'), async ({ request }) => {
      const body = (await request.json()) as { settings: Record<string, unknown> };
      patches.push(body);
      settings = { ...settings, ...body.settings };
      return ok({ _id: 'biz-1', name: 'Patel', settings });
    })
  );
  const base = signedIn('biz-1');
  renderWithProviders(<CategoriesSection />, {
    preloadedState: {
      ...base,
      auth: { ...(base.auth as RootState['auth']), user: { id: 'u1' } as never },
    },
  });
  return { patches };
}

const region = (name: string) => screen.findByRole('group', { name });

describe('CategoriesSection', () => {
  it('shows both lists, defaults where unset', async () => {
    setup('owner');
    const expense = await region('Expense categories');
    expect(within(expense).getByText('Diesel')).toBeInTheDocument();
    const income = await region('Income categories');
    expect(within(income).getByText('Scrap sale')).toBeInTheDocument();
  });

  it('adds and removes a category, sending only that setting', async () => {
    const user = userEvent.setup();
    const { patches } = setup('owner');
    const expense = within(await region('Expense categories'));
    await user.type(expense.getByLabelText('New expense category'), 'Tolls');
    await user.click(expense.getByRole('button', { name: 'Add category' }));
    await waitFor(() =>
      expect(patches[0]).toEqual({ settings: { expenseCategories: ['Diesel', 'Rent', 'Tolls'] } })
    );

    await user.click(await expense.findByRole('button', { name: 'Remove Rent' }));
    await waitFor(() =>
      expect(patches[1]).toEqual({ settings: { expenseCategories: ['Diesel', 'Tolls'] } })
    );
  });

  it('refuses a duplicate', async () => {
    const user = userEvent.setup();
    const { patches } = setup('owner');
    const expense = within(await region('Expense categories'));
    await user.type(expense.getByLabelText('New expense category'), 'rent');
    await user.click(expense.getByRole('button', { name: 'Add category' }));
    expect(await expense.findByText('Each category once')).toBeInTheDocument();
    expect(patches).toHaveLength(0);
  });

  it('shows a manager the lists read-only', async () => {
    setup('manager');
    const expense = within(await region('Expense categories'));
    expect(expense.getByText('Diesel')).toBeInTheDocument();
    expect(expense.queryByRole('button', { name: 'Remove Diesel' })).toBeNull();
    expect(expense.queryByRole('button', { name: 'Add category' })).toBeNull();
  });
});
