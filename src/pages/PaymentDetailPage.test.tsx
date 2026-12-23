import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { PaymentDetailPage } from './PaymentDetailPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { Bill, Party, Payment } from '../types';

const BASE = '/businesses/biz-1/payments/pay1';

const makePayment = (over: Partial<Payment> = {}): Payment =>
  ({
    _id: 'pay1',
    businessId: 'biz-1',
    type: 'receivable',
    partyId: 'p1',
    billId: 'b1',
    siteCode: 'A',
    amount: 1000,
    currency: 'INR',
    method: 'bank_transfer',
    reference: 'UTR123',
    date: '2026-05-05T00:00:00.000Z',
    status: 'completed',
    notes: 'Part payment',
    createdAt: '2026-05-05T08:30:00.000Z',
    updatedAt: '2026-05-06T08:30:00.000Z',
    ...over,
  }) as Payment;

const makeBill = (over: Partial<Bill> = {}): Bill =>
  ({
    _id: 'b1',
    billNumber: 'INV-2026-27-0004',
    agreementId: 'AG-A',
    partyId: 'p1',
    status: 'partial',
    totalAmount: 5000,
    amountPaid: 1000,
    notesTotal: 0,
    ...over,
  }) as Bill;

const party = {
  _id: 'p1',
  name: 'Mehta Builders',
  sites: [
    { code: 'A', address: 'Site A Road' },
    { code: 'B', address: 'Site B Road' },
  ],
} as Party;

function useApi(payment: Payment = makePayment(), bill: Bill = makeBill()) {
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl(BASE), () => ok(payment)),
    http.get(apiUrl('/businesses/biz-1/bills/b1'), () => ok(bill)),
    http.get(apiUrl('/businesses/biz-1/parties'), () => ok([party]))
  );
}

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/payments/:paymentId" element={<PaymentDetailPage />} />
      <Route path="*" element={<div>elsewhere</div>} />
    </Routes>,
    { preloadedState: signedIn(), route: '/payments/pay1' }
  );
}

const fail = (status: number, message: string) =>
  HttpResponse.json({ success: false, error: { message } }, { status });

describe('PaymentDetailPage', () => {
  it('shows a spinner while loading', () => {
    useApi();
    renderPage();
    expect(screen.getByText('Loading payment…')).toBeInTheDocument();
  });

  it('shows the error', async () => {
    useApi();
    server.use(http.get(apiUrl(BASE), () => fail(404, 'Payment not found')));
    renderPage();
    expect(await screen.findByText(/Payment not found/)).toBeInTheDocument();
  });

  it('renders the summary, tabs and details', async () => {
    useApi();
    renderPage();
    expect(await screen.findByRole('heading', { name: '₹1,000', level: 1 })).toBeVisible();
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual(['Overview', 'History']);
    const strip = screen.getByLabelText('₹1,000 summary');
    expect(await within(strip).findByRole('link', { name: 'Mehta Builders' })).toHaveAttribute(
      'href',
      '/parties/p1'
    );
    expect(await within(strip).findByRole('link', { name: 'INV-2026-27-0004' })).toHaveAttribute(
      'href',
      '/bills/b1'
    );
    expect(within(strip).getByText(/^5 May/)).toBeVisible();
    expect(within(strip).getByText('Bank transfer')).toBeVisible();

    const details = screen.getByRole('heading', { name: 'Payment' }).closest('section')!;
    expect(within(details).getByText('Receipt')).toBeVisible();
    expect(within(details).getByText('UTR123')).toHaveClass('mono');
    expect(within(details).getByText('Site')).toBeVisible();
    expect(screen.getByText('Part payment')).toBeVisible();
    expect(screen.getByText(/^6 May/)).toBeVisible();
  });

  it('shows the site for an on-account payable with placeholders', async () => {
    useApi(makePayment({ type: 'payable', billId: undefined, reference: undefined, notes: '' }));
    renderPage();
    const strip = await screen.findByLabelText('₹1,000 summary');
    expect(await within(strip).findByText('A — Site A Road')).toBeVisible();
    const details = screen.getByRole('heading', { name: 'Payment' }).closest('section')!;
    expect(within(details).getByText('Client payout')).toBeVisible();
    expect(within(details).getAllByText('Not added').length).toBeGreaterThan(0);
  });

  it('labels a payment with no site as the default site', async () => {
    useApi(makePayment({ billId: undefined, siteCode: null }));
    renderPage();
    const strip = await screen.findByLabelText('₹1,000 summary');
    expect(within(strip).getByText('Default site (party address)')).toBeVisible();
  });

  it('edits a bill payment and sends only what changed', async () => {
    useApi();
    const bodies: unknown[] = [];
    server.use(
      http.patch(apiUrl(BASE), async ({ request }) => {
        bodies.push(await request.json());
        return ok(makePayment({ amount: 1500 }));
      })
    );
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit payment' });
    expect(within(dialog).queryByLabelText('Site')).not.toBeInTheDocument();
    const amount = within(dialog).getByLabelText(/Amount/);
    await user.clear(amount);
    await user.type(amount, '1500');
    await user.selectOptions(within(dialog).getByLabelText('Method'), 'upi');
    await user.click(within(dialog).getByRole('button', { name: 'Save payment' }));
    await waitFor(() => expect(bodies).toEqual([{ amount: 1500, method: 'upi' }]));
    expect(await screen.findByText('Payment saved')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('caps the amount at what the bill still owes plus this payment', async () => {
    useApi();
    const { user } = renderPage();
    await screen.findByRole('link', { name: 'INV-2026-27-0004' });
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit payment' });
    const amount = within(dialog).getByLabelText(/Amount/);
    await user.clear(amount);
    await user.type(amount, '5001');
    await user.click(within(dialog).getByRole('button', { name: 'Save payment' }));
    expect(
      await within(dialog).findAllByText('The bill only has ₹5000 left to pay')
    ).not.toHaveLength(0);
  });

  it('closes without a request when nothing changed', async () => {
    useApi();
    let patches = 0;
    server.use(
      http.patch(apiUrl(BASE), () => {
        patches++;
        return ok(makePayment());
      })
    );
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Save payment' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(patches).toBe(0);
  });

  it('moves an on-account payment to another site and shows a refusal', async () => {
    useApi(makePayment({ billId: undefined }));
    const bodies: unknown[] = [];
    server.use(
      http.patch(apiUrl(BASE), async ({ request }) => {
        bodies.push(await request.json());
        return fail(409, 'FY 2025-26 is closed for this site');
      })
    );
    const { user } = renderPage();
    await screen.findAllByText('A — Site A Road');
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit payment' });
    await user.selectOptions(within(dialog).getByLabelText('Site'), '');
    await user.clear(within(dialog).getByLabelText('Reference'));
    await user.type(within(dialog).getByLabelText('Notes'), ' more');
    await user.click(within(dialog).getByRole('button', { name: 'Save payment' }));
    await waitFor(() =>
      expect(bodies).toEqual([{ reference: '', notes: 'Part payment more', siteCode: null }])
    );
    expect(await within(dialog).findByText(/FY 2025-26 is closed/)).toBeVisible();
  });

  it('deletes from More after the dialog and goes back to the list', async () => {
    useApi();
    let deletes = 0;
    server.use(
      http.delete(apiUrl(BASE), () => {
        deletes++;
        return ok({ id: 'pay1' });
      })
    );
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete payment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete payment of ₹1,000?' });
    expect(dialog).toHaveTextContent(/the bills it paid owe this money again/);
    await user.click(within(dialog).getByRole('button', { name: 'Delete payment' }));
    expect(await screen.findByText('elsewhere')).toBeInTheDocument();
    expect(deletes).toBe(1);
  });

  it('shows a toast when the delete fails', async () => {
    useApi(makePayment({ billId: undefined }));
    server.use(http.delete(apiUrl(BASE), () => fail(409, 'Nope')));
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete payment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete payment of ₹1,000?' });
    expect(dialog).toHaveTextContent(/owes this amount again/);
    await user.click(within(dialog).getByRole('button', { name: 'Delete payment' }));
    expect(await screen.findByText(/Nope/)).toBeInTheDocument();
  });

  it('locks a payment on a cancelled bill', async () => {
    useApi(makePayment(), makeBill({ status: 'cancelled' }));
    const { user } = renderPage();
    expect(await screen.findByText('Locked')).toHaveAttribute(
      'title',
      "Payments on a cancelled bill can't change"
    );
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    expect(screen.getByRole('menuitem', { name: /Delete payment/ })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('locks a payment made from a deposit and points to the party deposits', async () => {
    useApi(makePayment({ billId: undefined, depositId: 'd1', method: 'other' }));
    const { user } = renderPage();
    expect(await screen.findByText('Locked')).toHaveAttribute(
      'title',
      "Made from a security deposit: change it from the party's deposits"
    );
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    const details = screen.getByRole('heading', { name: 'Payment' }).closest('section')!;
    expect(within(details).getByText('Deposit adjusted')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Manage in party deposits' })).toHaveAttribute(
      'href',
      '/parties/p1'
    );
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    expect(screen.getByRole('menuitem', { name: /Delete payment/ })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('a deposit received reads as a deposit: no split, nothing left for later bills', async () => {
    useApi(
      makePayment({
        billId: undefined,
        depositId: 'd1',
        kind: 'deposit_received',
        amount: 5000,
        unapplied: 5000,
        allocations: [],
      })
    );
    renderPage();
    expect(await screen.findByText(/Deposit received\. Held apart from bills/)).toBeVisible();
    expect(screen.queryByText(/Adjusted from the party/)).not.toBeInTheDocument();
    expect(screen.queryByText('Split')).not.toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Applied to' })).not.toBeInTheDocument();
    expect(screen.queryByText('Left for later bills')).not.toBeInTheDocument();
  });

  it('a deposit refunded says so', async () => {
    useApi(
      makePayment({
        billId: undefined,
        depositId: 'd1',
        kind: 'deposit_refunded',
        type: 'payable',
        allocations: [],
      })
    );
    renderPage();
    expect(await screen.findByText(/Deposit refunded\. Held apart from bills/)).toBeVisible();
  });

  it('locks a payment dated in a closed year of the bill site', async () => {
    useApi(makePayment({ date: '2026-03-20T00:00:00.000Z' }));
    server.use(
      http.get(apiUrl('/businesses/biz-1/year-close/site'), () =>
        ok({
          closedThrough: {
            fy: '2025-26',
            date: '2026-03-31T00:00:00.000Z',
            lockedThrough: '2026-03-31T00:00:00.000Z',
          },
        })
      )
    );
    renderPage();
    expect(await screen.findByText(/FY 2025-26 is closed for this site/)).toBeVisible();
    expect(screen.getByText('Locked')).toHaveAttribute('title', 'The year is closed for this site');
  });

  it('loads the change history', async () => {
    useApi();
    let url = '';
    server.use(
      http.get(apiUrl('/businesses/biz-1/audit-logs/payment/pay1'), ({ request }) => {
        url = request.url;
        return HttpResponse.json({
          success: true,
          data: [],
          pagination: { page: 1, pageSize: 15, total: 0, totalPages: 1 },
        });
      })
    );
    const { user } = renderPage();
    await user.click(await screen.findByRole('tab', { name: 'History' }));
    await waitFor(() => expect(url).toContain('/audit-logs/payment/pay1'));
  });

  it('lists the bills a split payment paid, and its advance', async () => {
    useApi(
      makePayment({
        billId: undefined,
        amount: 1500,
        allocationMode: 'auto',
        unapplied: 200,
        allocations: [
          { openingSite: null, siteCode: null, amount: 300, source: 'auto' },
          {
            billId: 'b1',
            billNumber: 'INV-2026-27-0004',
            siteCode: 'A',
            amount: 1000,
            source: 'auto',
          },
        ],
      })
    );
    renderPage();
    const table = await screen.findByRole('table', { name: 'Applied to' });
    expect(within(table).getByText('Old balance')).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'INV-2026-27-0004' })).toHaveAttribute(
      'href',
      '/bills/b1'
    );
    expect(within(table).getByText('₹1,000')).toBeInTheDocument();
    expect(within(table).getByText('Left for later bills')).toBeInTheDocument();
    expect(screen.getByText('Automatic')).toBeInTheDocument();
  });

  it('names the bill of a payment split by hand onto one bill, and labels it Set by hand', async () => {
    useApi(
      makePayment({
        billId: undefined,
        allocationMode: 'manual',
        allocations: [
          {
            billId: 'b1',
            billNumber: 'INV-2026-27-0004',
            siteCode: 'A',
            amount: 1000,
            source: 'manual',
          },
        ],
      })
    );
    renderPage();
    const strip = await screen.findByLabelText('₹1,000 summary');
    expect(await within(strip).findByRole('link', { name: 'INV-2026-27-0004' })).toHaveAttribute(
      'href',
      '/bills/b1'
    );
    expect(screen.getByText('Set by hand')).toBeInTheDocument();
  });

  it('names no single bill when the split pays several', async () => {
    useApi(
      makePayment({
        billId: undefined,
        allocations: [
          { billId: 'b1', billNumber: 'INV-1', siteCode: 'A', amount: 600, source: 'auto' },
          { billId: 'b2', billNumber: 'INV-2', siteCode: 'A', amount: 400, source: 'auto' },
        ],
      })
    );
    renderPage();
    const strip = await screen.findByLabelText('₹1,000 summary');
    expect(within(strip).queryByText('Bill')).not.toBeInTheDocument();
    expect(within(strip).getByText('Site')).toBeInTheDocument();
  });
});
