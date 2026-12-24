import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { renderWithProviders, signedIn } from '../../test/render';
import { CloseSiteDialog } from './CloseSiteDialog';
import type { Account, ClosurePreview } from '../../types';

const BASE = '/businesses/biz-1/site-closures';

const ACCOUNTS: Account[] = [
  {
    _id: 'cash1',
    name: 'Cash in hand',
    kind: 'cash',
    openingBalance: 0,
    openingDate: '2000-01-01',
    isActive: true,
    isDefault: true,
    balance: 0,
  },
];

const preview = (over: Partial<ClosurePreview> = {}): ClosurePreview => ({
  partyId: 'p1',
  partyName: 'Acme',
  agreementId: 'A1',
  siteCode: 'X',
  agreementIds: ['A1'],
  closeDate: '2026-12-10',
  windowFrom: '2026-11-01',
  lastIssuedTo: '2026-10-31',
  lostRent: [
    { month: '2026-11', agreementId: 'A1', from: '2026-11-01', to: '2026-11-30', amount: 600 },
    { month: '2026-12', agreementId: 'A1', from: '2026-12-01', to: '2026-12-10', amount: 200 },
  ],
  lostRentTotal: 800,
  items: [
    { itemId: 'i1', itemName: 'Plate', atSite: 10, owned: 100, unitValue: 700, noCost: false },
    { itemId: 'i2', itemName: 'Clamp', atSite: -2, owned: 50, unitValue: 0, noCost: true },
  ],
  money: [{ purpose: 'security', held: 5000, billsOwe: 1000 }],
  drafts: [{ billId: 'b9', billNumber: 'INV-0009' }],
  ...over,
});

function useApi(
  data: ClosurePreview = preview(),
  reply: () => Response = () =>
    HttpResponse.json({ success: true, data: { _id: 'sc1', money: [] } }, { status: 201 })
) {
  const posts: unknown[] = [];
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Patel' }])),
    http.get(apiUrl('/businesses/biz-1/accounts'), () => ok(ACCOUNTS)),
    http.get(apiUrl(`${BASE}/preview`), () => ok(data)),
    http.post(apiUrl(BASE), async ({ request }) => {
      posts.push(await request.json());
      return reply();
    })
  );
  return posts;
}

function renderDialog(onClose = vi.fn()) {
  const view = renderWithProviders(
    <CloseSiteDialog isOpen onClose={onClose} agreementId="A1" partyName="Acme" siteCode="X" />,
    { preloadedState: signedIn() }
  );
  return { ...view, onClose };
}

const dialog = () => screen.getByRole('dialog');

describe('CloseSiteDialog', () => {
  it('shows lost rent months and their total, not counted in profit, and drafts to delete', async () => {
    useApi();
    renderDialog();
    expect(await screen.findByText('November 2026')).toBeInTheDocument();
    expect(screen.getByText('December 2026')).toBeInTheDocument();
    expect(screen.getAllByText('₹800').length).toBeGreaterThan(0);
    expect(screen.getByText('Not billed, not counted in profit')).toBeInTheDocument();
    expect(screen.getByText(/INV-0009/)).toBeInTheDocument();
  });

  it('works out lost from returned, values it, and shows No cost set', async () => {
    useApi();
    const { user } = renderDialog();
    const returned = await screen.findByLabelText('Returned Plate');
    expect(returned).toHaveValue(10);
    await user.clear(returned);
    await user.type(returned, '6');
    expect(screen.getByLabelText('Lost Plate')).toHaveTextContent('4');
    expect(screen.getAllByText('₹2,800').length).toBeGreaterThan(0);
    expect(screen.getByText('No cost set')).toBeInTheDocument();
  });

  it('asks for a reason before sending', async () => {
    const posts = useApi();
    const { user } = renderDialog();
    await screen.findByText('November 2026');
    await user.click(within(dialog()).getByRole('button', { name: 'Close site' }));
    expect((await screen.findAllByText('Reason is required')).length).toBeGreaterThan(0);
    expect(posts).toHaveLength(0);
  });

  it('caps what is set against bills at what they owe', async () => {
    const posts = useApi();
    const { user } = renderDialog();
    const adjust = await screen.findByLabelText('Set against bills (₹)');
    await user.type(adjust, '1500');
    await user.type(screen.getByLabelText(/^Reason/), 'Client stopped paying');
    await user.click(within(dialog()).getByRole('button', { name: 'Close site' }));
    expect((await screen.findAllByText('Up to ₹1,000')).length).toBeGreaterThan(0);
    expect(posts).toHaveLength(0);
  });

  it('sends the closure and toasts Site closed', async () => {
    const posts = useApi();
    const { user, onClose } = renderDialog();
    const returned = await screen.findByLabelText('Returned Plate');
    await user.clear(returned);
    await user.type(returned, '6');
    await user.type(screen.getByLabelText('Set against bills (₹)'), '1000');
    await user.click(screen.getByRole('radio', { name: 'Refund' }));
    await user.type(screen.getByLabelText(/^Reason/), 'Client stopped paying');
    await user.click(within(dialog()).getByRole('button', { name: 'Close site' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({
      agreementId: 'A1',
      closeDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      reason: 'Client stopped paying',
      items: [{ itemId: 'i1', returned: 6, lost: 4 }],
      money: [
        {
          purpose: 'security',
          adjust: 1000,
          rest: 'refund',
          refund: { date: expect.any(String), method: 'cash', accountId: 'cash1' },
        },
      ],
    });
    expect(await screen.findByText('Site closed')).toBeInTheDocument();
    expect(onClose).toHaveBeenCalled();
  });

  it('shows the preview error, e.g. a close date inside an issued bill', async () => {
    server.use(
      http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Patel' }])),
      http.get(apiUrl('/businesses/biz-1/accounts'), () => ok(ACCOUNTS)),
      http.get(apiUrl(`${BASE}/preview`), () =>
        HttpResponse.json(
          {
            success: false,
            error: {
              code: 'CLOSE_DATE_BILLED',
              message:
                'The close date must be after 31 Oct 2026, the last day an issued bill covers',
            },
          },
          { status: 409 }
        )
      )
    );
    renderDialog();
    expect(await screen.findByText(/The close date must be after 31 Oct 2026/)).toBeInTheDocument();
  });

  it('says to record a failed refund from Deposits', async () => {
    useApi(preview(), () =>
      HttpResponse.json(
        {
          success: true,
          data: {
            _id: 'sc1',
            money: [{ purpose: 'security', action: 'refund', status: 'failed', amount: 5000 }],
          },
        },
        { status: 201 }
      )
    );
    const { user } = renderDialog();
    await screen.findByText('November 2026');
    await user.click(screen.getByRole('radio', { name: 'Refund' }));
    await user.type(screen.getByLabelText(/^Reason/), 'Client stopped paying');
    await user.click(within(dialog()).getByRole('button', { name: 'Close site' }));
    expect(
      await screen.findByText('Site closed. Security refund failed: record it from Deposits.')
    ).toBeInTheDocument();
  });

  it("the close date can't be emptied, so the refund and loss entries stay", async () => {
    useApi();
    renderDialog();
    await screen.findByText('November 2026');
    const close = screen.getByLabelText(/Close date/);
    const before = (close as HTMLInputElement).value;
    fireEvent.change(close, { target: { value: '' } });
    fireEvent.blur(close);
    expect(close).toHaveValue(before);
    expect(screen.getByText('November 2026')).toBeInTheDocument();
  });
});
