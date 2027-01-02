import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { DashboardPage } from '../DashboardPage';
import { monthEnd, monthOptions } from '../bills/notBilled/notBilledFormat';
import { actAs } from '../../test/role';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';

const B = '/businesses/biz-1';
const months = monthOptions();
let purchasesAsked: string[] = [];

beforeEach(() => {
  actAs('viewer');
  purchasesAsked = [];
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL() {} })
  );
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Shiv' }])),
    http.get(apiUrl(`${B}/purchases`), ({ request }) => {
      purchasesAsked.push(new URL(request.url).searchParams.get('from')!);
      return HttpResponse.json({
        success: true,
        data: [],
        totalCost: 5000,
        pagination: { total: 2, page: 1, pageSize: 1, totalPages: 2 },
      });
    })
  );
});

const open = () => renderWithProviders(<DashboardPage />, { preloadedState: signedIn() });

describe('GST desk', () => {
  it('downloads a paper of the chosen month', async () => {
    let got = '';
    server.use(
      http.get(apiUrl(`${B}/reports/sales-register/xlsx`), ({ request }) => {
        got = new URL(request.url).search;
        return new HttpResponse('x');
      })
    );
    const { user } = open();
    expect(await screen.findByText(/supplier bills/)).toHaveTextContent('2 supplier bills');
    const older = months[2].value;
    await user.selectOptions(screen.getByLabelText('Month'), older);
    await waitFor(() => expect(purchasesAsked).toContain(`${older}-01`));
    await user.click(screen.getByRole('button', { name: 'Sales register (GST), Excel' }));
    await waitFor(() => expect(got).toContain(`from=${older}-01`));
    expect(got).toContain(`to=${monthEnd(older)}`);
    expect(screen.getByRole('link', { name: 'Sales register (GST)' })).toHaveAttribute(
      'href',
      expect.stringContaining('/reports/sales-register?')
    );
  });

  it('says why a download failed', async () => {
    server.use(
      http.get(apiUrl(`${B}/reports/challan-register/pdf`), () =>
        HttpResponse.json(
          { success: false, error: { code: 'X', message: 'Report is not ready' } },
          { status: 500 }
        )
      )
    );
    const { user } = open();
    await user.click(await screen.findByRole('button', { name: 'Challan register, PDF' }));
    expect(await screen.findByText('Report is not ready')).toBeInTheDocument();
  });

  it('keeps the papers when purchases do not load', async () => {
    server.use(http.get(apiUrl(`${B}/purchases`), () => new HttpResponse(null, { status: 500 })));
    open();
    expect(await screen.findByText("Couldn't load")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sales register (GST), PDF' })).toBeEnabled();
  });
});
