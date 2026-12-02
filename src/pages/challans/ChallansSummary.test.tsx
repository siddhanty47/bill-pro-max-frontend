import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http } from 'msw';
import { ChallansSummary } from './ChallansSummary';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';

describe('ChallansSummary', () => {
  it('shows the drafts waiting to be confirmed', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/dashboard/nav-counts'), () => ok({ draftChallans: 4 }))
    );
    renderWithProviders(<ChallansSummary businessId="biz-1" />, { preloadedState: signedIn() });
    const strip = await screen.findByLabelText('Challans summary');
    expect(within(strip).getByText('4')).toHaveClass('mono');
    expect(within(strip).getByText('They move no stock until confirmed')).toBeVisible();
  });

  it('shows zero drafts plainly', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/dashboard/nav-counts'), () => ok({ draftChallans: 0 }))
    );
    renderWithProviders(<ChallansSummary businessId="biz-1" />, { preloadedState: signedIn() });
    const strip = await screen.findByLabelText('Challans summary');
    expect(within(strip).getByText('0')).toBeVisible();
    expect(within(strip).queryByText(/no stock/)).not.toBeInTheDocument();
  });

  it('renders nothing when the count is not readable', async () => {
    renderWithProviders(<ChallansSummary businessId="biz-1" />, { preloadedState: signedIn() });
    await new Promise(r => setTimeout(r, 30));
    expect(screen.queryByLabelText('Challans summary')).not.toBeInTheDocument();
  });
});
