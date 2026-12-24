import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { renderWithProviders } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { PayPoliciesTab } from './PayPoliciesTab';
import type { PayPolicy } from '../../types';

const policy = (over: Partial<PayPolicy>): PayPolicy => ({
  _id: 'p1',
  businessId: 'b1',
  name: 'Site labour',
  payType: 'daily',
  shiftHours: 9,
  weeklyOffs: [0],
  overtime: { kind: 'hour_multiplier', value: 1.5 },
  offDayWork: { kind: 'day_multiplier', value: 2 },
  paidLeave: { per: 'year', days: 12, carryForward: false, carryCap: 0 },
  isDefault: true,
  isArchived: false,
  employeeCount: 4,
  createdAt: '',
  updatedAt: '',
  ...over,
});

const rows = [
  policy({}),
  policy({ _id: 'p2', name: 'Office', payType: 'monthly', isDefault: false, employeeCount: 1 }),
];

function api(list: PayPolicy[] = rows) {
  const hits: string[] = [];
  server.use(
    http.get(apiUrl('/businesses/b1/pay-policies'), ({ request }) => {
      hits.push(`list ${new URL(request.url).search}`);
      return ok(list);
    }),
    http.post(apiUrl('/businesses/b1/pay-policies'), async ({ request }) => {
      hits.push(`create ${JSON.stringify(await request.json())}`);
      return ok(rows[0]);
    }),
    http.post(apiUrl('/businesses/b1/pay-policies/p2/default'), () => {
      hits.push('default p2');
      return ok(rows[1]);
    }),
    http.post(apiUrl('/businesses/b1/pay-policies/p2/archive'), () => {
      hits.push('archive p2');
      return ok(rows[1]);
    })
  );
  return hits;
}

describe('PayPoliciesTab', () => {
  it('lists policies with their rules, the default marked', async () => {
    api();
    renderWithProviders(<PayPoliciesTab businessId="b1" />);
    const table = await screen.findByRole('table', { name: 'Pay policies' });
    const first = within(table).getAllByRole('row')[1];
    expect(within(first).getByText('Site labour')).toBeInTheDocument();
    expect(within(first).getByText('Default')).toBeInTheDocument();
    expect(within(first).getByText('Daily')).toBeInTheDocument();
    expect(within(first).getByText('Sun off')).toBeInTheDocument();
    expect(within(first).getByText('1.5 × hourly wage')).toBeInTheDocument();
    expect(within(first).getByText('4')).toBeInTheDocument();
  });

  it('makes another policy the default and archives one, never the default', async () => {
    const hits = api();
    const user = userEvent.setup();
    renderWithProviders(<PayPoliciesTab businessId="b1" />);
    const table = await screen.findByRole('table', { name: 'Pay policies' });
    const [, first, second] = within(table).getAllByRole('row');
    // The default can't be archived or re-made default: no extra actions at all
    expect(within(first).queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument();
    await user.click(within(second).getByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Make default' }));
    await waitFor(() => expect(hits).toContain('default p2'));
    await user.click(within(second).getByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Archive' }));
    await waitFor(() => expect(hits).toContain('archive p2'));
  });

  it('adds a policy through the form dialog', async () => {
    const hits = api();
    const user = userEvent.setup();
    renderWithProviders(<PayPoliciesTab businessId="b1" />);
    await screen.findByRole('table', { name: 'Pay policies' });
    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/policy name/i), 'Drivers');
    await user.click(within(dialog).getByRole('button', { name: 'Save policy' }));
    await waitFor(() =>
      expect(hits.some(h => h.startsWith('create {"name":"Drivers"'))).toBe(true)
    );
  });

  it('asks for archived policies when shown', async () => {
    const hits = api();
    const user = userEvent.setup();
    renderWithProviders(<PayPoliciesTab businessId="b1" />);
    await screen.findByRole('table', { name: 'Pay policies' });
    await user.click(screen.getByLabelText('Show archived'));
    await waitFor(() => expect(hits).toContain('list ?includeArchived=true'));
  });

  it('says so when there are no policies yet', async () => {
    api([]);
    renderWithProviders(<PayPoliciesTab businessId="b1" />);
    expect(await screen.findByText('No pay policies yet')).toBeInTheDocument();
  });
});
