import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http } from 'msw';
import { renderWithProviders } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { PartiesFigures } from './PartiesFigures';

describe('PartiesFigures', () => {
  it('totals what parties owe apart from what the business owes them', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/parties/outstanding'), () =>
        ok({
          parties: [
            { partyId: 'a', outstanding: 5000 },
            { partyId: 'b', outstanding: 2500 },
            { partyId: 'c', outstanding: -900 },
            { partyId: 'd', outstanding: 0 },
          ],
        })
      )
    );
    renderWithProviders(<PartiesFigures businessId="biz-1" />);
    const strip = await screen.findByLabelText('Parties summary');
    expect(within(strip).getAllByText('₹7,500')).not.toHaveLength(0);
    expect(within(strip).getByText('2')).toBeInTheDocument();
    expect(within(strip).getAllByText('₹900')).not.toHaveLength(0);
  });
});
