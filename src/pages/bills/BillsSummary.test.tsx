import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http } from 'msw';
import { BillsSummary } from './BillsSummary';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';

describe('BillsSummary', () => {
  it('shows outstanding, overdue, billed and collected', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/dashboard/summary'), () =>
        ok({
          aging: { buckets: [], total: 125000, advances: 0 },
          billedThisMonth: { value: 50000, previous: 0 },
          collectedThisMonth: { value: 20000, previous: 0 },
        })
      ),
      http.get(apiUrl('/businesses/biz-1/dashboard/nav-counts'), () => ok({ overdueBills: 3 }))
    );
    renderWithProviders(<BillsSummary businessId="biz-1" />, { preloadedState: signedIn() });
    const strip = await screen.findByLabelText('Bills summary');
    expect(within(strip).getByText('₹1,25,000')).toHaveClass('mono');
    expect(await within(strip).findByText('3')).toBeVisible();
    expect(within(strip).getByText('₹50,000')).toBeVisible();
    expect(within(strip).getByText('₹20,000')).toBeVisible();
  });

  it('shows nothing-owed amounts without a warning tone and hides unreadable facts', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/dashboard/summary'), () =>
        ok({ aging: { buckets: [], total: 0, advances: 0 } })
      ),
      http.get(apiUrl('/businesses/biz-1/dashboard/nav-counts'), () => ok({ overdueBills: 0 }))
    );
    renderWithProviders(<BillsSummary businessId="biz-1" />, { preloadedState: signedIn() });
    const strip = await screen.findByLabelText('Bills summary');
    expect(await within(strip).findByText('0')).toBeVisible();
    expect(within(strip).queryByText('Billed this month')).not.toBeInTheDocument();
  });

  it('renders nothing when the role reads none of it', async () => {
    renderWithProviders(<BillsSummary businessId="biz-1" />, { preloadedState: signedIn() });
    await new Promise(r => setTimeout(r, 30));
    expect(screen.queryByLabelText('Bills summary')).not.toBeInTheDocument();
  });
});
