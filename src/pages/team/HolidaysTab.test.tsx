import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { renderWithProviders } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { HolidaysTab } from './HolidaysTab';
import type { Holiday } from '../../types';

const year = new Date().getFullYear();
const christmas: Holiday = {
  _id: 'h1',
  businessId: 'b1',
  date: `${year}-12-25`,
  name: 'Christmas',
  createdAt: '',
  updatedAt: '',
};

function api(conflict = false) {
  const hits: string[] = [];
  server.use(
    http.get(apiUrl('/businesses/b1/holidays'), ({ request }) => {
      hits.push(`list ${new URL(request.url).search}`);
      return ok([christmas]);
    }),
    http.post(apiUrl('/businesses/b1/holidays'), async ({ request }) => {
      hits.push(`create ${JSON.stringify(await request.json())}`);
      if (conflict) {
        return HttpResponse.json(
          {
            success: false,
            error: { code: 'CONFLICT', message: 'A holiday is already set on that date' },
          },
          { status: 409 }
        );
      }
      return ok(christmas);
    }),
    http.delete(apiUrl('/businesses/b1/holidays/h1'), () => {
      hits.push('delete h1');
      return ok(null);
    })
  );
  return hits;
}

describe('HolidaysTab', () => {
  it('lists the year’s holidays with the weekday', async () => {
    const hits = api();
    renderWithProviders(<HolidaysTab businessId="b1" />);
    const table = await screen.findByRole('table', { name: 'Holidays' });
    expect(within(table).getByText('Christmas')).toBeInTheDocument();
    const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][
      new Date(`${year}-12-25T00:00:00Z`).getUTCDay()
    ];
    expect(within(table).getByText(new RegExp(`^${weekday}, 25 Dec ${year}$`))).toBeInTheDocument();
    expect(hits[0]).toBe(`list ?from=${year}-01-01&to=${year}-12-31`);
  });

  it('switches year', async () => {
    const hits = api();
    const user = userEvent.setup();
    renderWithProviders(<HolidaysTab businessId="b1" />);
    await screen.findByRole('table', { name: 'Holidays' });
    await user.selectOptions(screen.getByLabelText('Year'), String(year + 1));
    await waitFor(() =>
      expect(hits).toContain(`list ?from=${year + 1}-01-01&to=${year + 1}-12-31`)
    );
  });

  it('adds a holiday and shows a server conflict', async () => {
    const hits = api(true);
    const user = userEvent.setup();
    renderWithProviders(<HolidaysTab businessId="b1" />);
    await screen.findByRole('table', { name: 'Holidays' });
    await user.type(screen.getByLabelText('Date'), `${year}-12-25`);
    await user.type(screen.getByLabelText('Holiday name'), 'Xmas');
    await user.click(screen.getByRole('button', { name: 'Add holiday' }));
    await waitFor(() => expect(hits).toContain(`create {"date":"${year}-12-25","name":"Xmas"}`));
    expect(await screen.findByText('A holiday is already set on that date')).toBeInTheDocument();
  });

  it('needs a date and a name before adding', async () => {
    const hits = api();
    const user = userEvent.setup();
    renderWithProviders(<HolidaysTab businessId="b1" />);
    await screen.findByRole('table', { name: 'Holidays' });
    await user.click(screen.getByRole('button', { name: 'Add holiday' }));
    expect(screen.getByText('Pick a date and a name')).toBeInTheDocument();
    expect(hits.some(h => h.startsWith('create'))).toBe(false);
  });

  it('deletes after a confirm', async () => {
    const hits = api();
    const user = userEvent.setup();
    renderWithProviders(<HolidaysTab businessId="b1" />);
    await screen.findByRole('table', { name: 'Holidays' });
    const table = screen.getByRole('table', { name: 'Holidays' });
    await user.click(within(table).getByRole('button', { name: 'Delete Christmas' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(hits).toContain('delete h1'));
  });
});
