import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { NotBilledTab } from './NotBilledTab';
import { baseApi } from '../../../api/baseApi';
import { renderWithProviders, signedIn } from '../../../test/render';
import { server } from '../../../test/msw/server';
import { apiUrl, ok } from '../../../test/msw/handlers';
import type { NotBilledList, NotBilledRow } from '../../../types';

const role = vi.hoisted(() => ({ canManage: true }));
vi.mock('../../../hooks/useCanManageEmployees', () => ({
  useCanManageEmployees: () => role.canManage,
}));

const BASE = '/businesses/biz-1/bills/not-billed';
const row = (over: Partial<NotBilledRow>): NotBilledRow => ({
  partyId: 'p1',
  partyName: 'Acme',
  agreementId: 'A1',
  siteCode: 'X',
  uncovered: { from: '2026-11-16', to: '2026-11-30' },
  gaps: 1,
  why: 'part-billed',
  closed: false,
  estimate: 1200,
  ...over,
});
const list: NotBilledList = {
  month: '2026-11',
  rows: [
    row({}),
    row({
      partyId: 'p2',
      partyName: 'Beta',
      agreementId: 'B1',
      siteCode: 'Y',
      why: 'no-bill',
      closed: true,
      uncovered: { from: '2026-11-01', to: '2026-11-20' },
      estimate: 500,
    }),
    row({
      partyId: 'p3',
      partyName: 'Gamma',
      agreementId: 'G1',
      siteCode: 'Z',
      why: 'failed',
      estimate: undefined,
      error: 'Rate missing for Prop',
    }),
    row({
      partyId: 'p4',
      partyName: 'Delta',
      agreementId: 'D1',
      siteCode: 'W',
      skipped: { skipId: 's1', reason: 'Owner waived', at: '2026-12-02T00:00:00Z' },
    }),
  ],
  totals: { count: 3, estimate: 1700, skipped: 1 },
};

function setup(data: NotBilledList = list) {
  const months: (string | null)[] = [];
  server.use(
    http.get(apiUrl(BASE), ({ request }) => {
      months.push(new URL(request.url).searchParams.get('month'));
      return ok(data);
    })
  );
  const onBatchStarted = vi.fn();
  const view = renderWithProviders(
    <NotBilledTab businessId="biz-1" onBatchStarted={onBatchStarted} />,
    { preloadedState: signedIn(), route: '/bills?tab=not-billed' }
  );
  return { ...view, onBatchStarted, months };
}

const table = () => screen.findByRole('table', { name: 'Not billed' });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-21T10:00:00+05:30'));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('NotBilledTab', () => {
  it('lists the rows with days, why, estimate and tags', async () => {
    const { months } = setup();
    const t = await table();
    const acme = within(t).getByRole('row', { name: /Acme/ });
    expect(acme).toHaveTextContent('16–30 Nov');
    expect(acme).toHaveTextContent('Part-billed');
    expect(within(acme).getByText('₹1,200')).toHaveClass('mono');
    const beta = within(t).getByRole('row', { name: /Beta/ });
    expect(beta).toHaveTextContent('Closed');
    const gamma = within(t).getByRole('row', { name: /Gamma/ });
    expect(gamma).toHaveTextContent('Rate missing for Prop');
    expect(within(gamma).getByRole('button', { name: 'Generate bill' })).toBeDisabled();
    expect(months).toEqual(['2026-11']);
  });

  it('sorts by party, longest wait and estimate, rows without an estimate last', async () => {
    const { user } = setup();
    const t = await table();
    const parties = () =>
      within(t)
        .getAllByRole('link', { name: /Acme|Beta|Gamma|Delta/ })
        .map(a => a.textContent);
    expect(parties()).toEqual(['Acme', 'Beta', 'Delta', 'Gamma']);
    const sort = screen.getByRole('combobox', { name: 'Sort' });
    await user.selectOptions(sort, 'Waiting longest');
    expect(parties()[0]).toBe('Beta');
    await user.selectOptions(sort, 'Estimate low to high');
    expect(parties().slice(0, 2)).toEqual(['Beta', 'Acme']);
    expect(parties().at(-1)).toBe('Gamma');
  });

  it('filters skipped and to-bill rows', async () => {
    const { user } = setup();
    const t = await table();
    expect(within(t).getByRole('row', { name: /Delta/ })).toHaveTextContent('Owner waived');
    await user.click(screen.getByRole('radio', { name: 'To bill' }));
    expect(within(t).queryByRole('row', { name: /Delta/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Skipped/ }));
    expect(within(t).getAllByRole('row')).toHaveLength(2);
    expect(within(t).getByRole('row', { name: /Delta/ })).toBeInTheDocument();
  });

  it('offers only ended months', async () => {
    setup();
    await table();
    const month = screen.getByRole('combobox', { name: 'Month' });
    expect(within(month).queryByRole('option', { name: 'December 2026' })).toBeNull();
    expect(within(month).getByRole('option', { name: 'November 2026' })).toBeInTheDocument();
  });

  it('generates one bill for the row range', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(apiUrl('/businesses/biz-1/bills/generate'), async ({ request }) => {
        bodies.push(await request.json());
        return ok({ batchId: 'b1', jobCount: 1 });
      })
    );
    const { user, onBatchStarted } = setup();
    const acme = within(await table()).getByRole('row', { name: /Acme/ });
    await user.click(within(acme).getByRole('button', { name: 'Generate bill' }));
    await waitFor(() => expect(onBatchStarted).toHaveBeenCalledWith('b1', 1));
    expect(bodies).toEqual([
      {
        partyId: 'p1',
        agreementId: 'A1',
        billingPeriod: { start: '2026-11-16', end: '2026-11-30' },
        billDate: '2026-11-30',
      },
    ]);
  });

  it('generates ticked rows in one bulk run; failed and skipped rows cannot be ticked', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(apiUrl('/businesses/biz-1/bills/bulk-generate'), async ({ request }) => {
        bodies.push(await request.json());
        return ok({ batchId: 'b2', jobCount: 2 });
      })
    );
    const { user, onBatchStarted } = setup();
    const t = await table();
    expect(within(t).queryByRole('checkbox', { name: 'Select Gamma Z' })).toBeNull();
    expect(within(t).queryByRole('checkbox', { name: 'Select Delta W' })).toBeNull();
    await user.click(within(t).getByRole('checkbox', { name: 'Select Acme X' }));
    await user.click(within(t).getByRole('checkbox', { name: 'Select Beta Y' }));
    await user.click(screen.getByRole('button', { name: 'Generate 2 bills' }));
    await waitFor(() => expect(onBatchStarted).toHaveBeenCalledWith('b2', 2));
    expect(bodies).toEqual([
      {
        billDate: '2026-11-30',
        billingPeriod: { start: '2026-11-01', end: '2026-11-30' },
        agreements: [
          {
            partyId: 'p1',
            agreementId: 'A1',
            billingPeriod: { start: '2026-11-16', end: '2026-11-30' },
          },
          {
            partyId: 'p2',
            agreementId: 'B1',
            billingPeriod: { start: '2026-11-01', end: '2026-11-20' },
          },
        ],
      },
    ]);
  });

  it('generates every row that can be billed after asking', async () => {
    const bodies: { agreements: { agreementId: string }[] }[] = [];
    server.use(
      http.post(apiUrl('/businesses/biz-1/bills/bulk-generate'), async ({ request }) => {
        bodies.push((await request.json()) as (typeof bodies)[number]);
        return ok({ batchId: 'b3', jobCount: 2 });
      })
    );
    const { user, onBatchStarted } = setup();
    const t = await table();
    await user.click(within(t).getByRole('checkbox', { name: 'Select Acme X' }));
    expect(screen.queryByRole('button', { name: 'Generate all 2' })).not.toBeInTheDocument();
    await user.click(within(t).getByRole('checkbox', { name: 'Select Acme X' }));
    await user.click(screen.getByRole('button', { name: 'Generate all 2' }));
    const ask = screen.getByRole('dialog', { name: 'Generate 2 bills for November 2026?' });
    expect(bodies).toHaveLength(0);
    await user.click(within(ask).getByRole('button', { name: 'Generate 2 bills' }));
    await waitFor(() => expect(onBatchStarted).toHaveBeenCalledWith('b3', 2));
    expect(bodies[0].agreements.map(a => a.agreementId)).toEqual(['A1', 'B1']);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /Generate all/ })).not.toBeInTheDocument();
  });

  it('skips with a reason and undoes a skip', async () => {
    const posted: unknown[] = [];
    let deleted = '';
    server.use(
      http.post(apiUrl(`${BASE}/skips`), async ({ request }) => {
        posted.push(await request.json());
        return ok({ skipId: 's9' });
      }),
      http.delete(apiUrl(`${BASE}/skips/:id`), ({ params }) => {
        deleted = String(params.id);
        return new HttpResponse(null, { status: 204 });
      })
    );
    const { user } = setup();
    const t = await table();
    const acme = within(t).getByRole('row', { name: /Acme/ });
    await user.click(within(acme).getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Skip' }));
    const dialog = await screen.findByRole('dialog', { name: 'Skip Acme · X for November 2026' });
    await user.click(within(dialog).getByRole('button', { name: 'Skip' }));
    expect(await within(dialog).findByText('Give a reason')).toBeVisible();
    await user.type(within(dialog).getByLabelText(/Reason/), 'Billed by hand');
    await user.click(within(dialog).getByRole('button', { name: 'Skip' }));
    await waitFor(() =>
      expect(posted).toEqual([
        { partyId: 'p1', agreementId: 'A1', month: '2026-11', reason: 'Billed by hand' },
      ])
    );

    const delta = within(t).getByRole('row', { name: /Delta/ });
    await user.click(within(delta).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(deleted).toBe('s1'));
  });

  it('names the cancelled bill in the way and links to it instead of generating', async () => {
    setup({
      ...list,
      rows: [row({ blockedBy: { billId: 'old1', billNumber: 'ACME-X-0007' } })],
    });
    const acme = within(await table()).getByRole('row', { name: /Acme/ });
    expect(acme).toHaveTextContent('Delete cancelled bill ACME-X-0007 to bill again');
    expect(within(acme).getByRole('link', { name: 'ACME-X-0007' })).toHaveAttribute(
      'href',
      '/bills/old1'
    );
    expect(within(acme).getByRole('button', { name: 'Generate bill' })).toBeDisabled();
    expect(within(acme).queryByRole('checkbox')).toBeNull();
  });

  it('a queued row cannot be generated again, and the list is not re-priced until it is done', async () => {
    let posts = 0;
    server.use(
      http.post(apiUrl('/businesses/biz-1/bills/generate'), () => {
        posts += 1;
        return ok({ batchId: 'b1', jobCount: 1 });
      })
    );
    const { user, onBatchStarted, months, store } = setup();
    const t = await table();
    const generate = () =>
      within(within(t).getByRole('row', { name: /Acme/ })).getByRole('button', {
        name: 'Generate bill',
      });
    await user.click(generate());
    await waitFor(() => expect(onBatchStarted).toHaveBeenCalled());
    await waitFor(() => expect(generate()).toBeDisabled());
    await user.click(generate());
    act(() => void store.dispatch(baseApi.util.invalidateTags(['Bill', 'Dashboard'])));
    expect(posts).toBe(1);
    expect(months).toHaveLength(1);

    vi.setSystemTime(new Date('2026-12-21T10:01:00+05:30'));
    act(() => void store.dispatch(baseApi.util.invalidateTags(['NotBilled'])));
    await waitFor(() => expect(months).toHaveLength(2));
    await waitFor(() => expect(generate()).toBeEnabled());
  });

  it('says when everything is billed', async () => {
    setup({ month: '2026-11', rows: [], totals: { count: 0, estimate: 0, skipped: 0 } });
    expect(await screen.findByText('Every site is billed for November 2026.')).toBeVisible();
  });
});

describe('NotBilledTab close site', () => {
  it('offers Close site to an owner and opens the dialog for the row', async () => {
    role.canManage = true;
    server.use(
      http.get(apiUrl('/businesses/biz-1/site-closures/preview'), () =>
        HttpResponse.json({ success: false, error: { message: 'Nope' } }, { status: 409 })
      )
    );
    const { user } = setup();
    const t = await table();
    const acme = within(t).getByText('Acme').closest('tr')!;
    await user.click(within(acme).getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Close site' }));
    expect(await screen.findByRole('dialog', { name: 'Close Acme · X' })).toBeInTheDocument();
  });

  it('does not offer Close site to staff', async () => {
    role.canManage = false;
    const { user } = setup();
    const t = await table();
    const acme = within(t).getByText('Acme').closest('tr')!;
    await user.click(within(acme).getByRole('button', { name: 'More actions' }));
    expect(await screen.findByRole('menuitem', { name: 'Skip' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Close site' })).not.toBeInTheDocument();
    role.canManage = true;
  });
});
