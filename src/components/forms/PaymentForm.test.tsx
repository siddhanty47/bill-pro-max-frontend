import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';
import { PaymentForm } from './PaymentForm';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { AllocationPreview, Bill, OpenDue, Party } from '../../types';
import { todayKey } from '../../utils/istDay';

/** Last preview request body, and what the preview answers */
let previewBody: Record<string, unknown> | null = null;
let previewAnswer: AllocationPreview = { rows: [], unapplied: 0 };
const DUES: OpenDue[] = [
  {
    kind: 'opening',
    openingSite: null,
    siteCode: null,
    dueDate: '2025-04-01',
    amount: 300,
    left: 300,
  },
  {
    kind: 'bill',
    billId: 'b1',
    billNumber: 'B-001',
    siteCode: null,
    dueDate: '2026-10-01',
    amount: 5000,
    left: 4000,
  },
];

beforeEach(() => {
  previewBody = null;
  previewAnswer = {
    rows: [
      {
        kind: 'opening',
        openingSite: null,
        siteCode: null,
        dueDate: '2025-04-01',
        amount: 300,
        full: true,
        source: 'auto',
      },
      {
        kind: 'bill',
        billId: 'b1',
        billNumber: 'B-001',
        siteCode: null,
        dueDate: '2026-10-01',
        amount: 1200,
        full: false,
        source: 'auto',
      },
    ],
    unapplied: 0,
  };
  server.use(
    http.post(apiUrl('/businesses/biz-1/payments/allocation-preview'), async ({ request }) => {
      previewBody = (await request.json()) as Record<string, unknown>;
      return ok(previewAnswer);
    }),
    http.get(apiUrl('/businesses/biz-1/payments/open-dues'), () => ok(DUES))
  );
});

const party = (over: Partial<Party> = {}) =>
  ({
    _id: 'p1',
    code: 'MEHT',
    name: 'Mehta Builders',
    roles: ['client'],
    contact: { person: 'Rakesh', phone: '9820041275' },
    sites: [],
    ...over,
  }) as Party;

const bill = (over: Partial<Bill> = {}) =>
  ({
    _id: 'b1',
    partyId: 'p1',
    billNumber: 'B-001',
    status: 'sent',
    totalAmount: 5000,
    amountPaid: 1000,
    ...over,
  }) as Bill;

const PARTIES = [
  party(),
  party({ _id: 'p2', code: 'SUPP', name: 'Supply Co', roles: ['supplier'] }),
];

function setup(opts: { advance?: boolean } = {}) {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const onCancel = vi.fn();
  const onSubmitAdvance = vi.fn().mockResolvedValue(undefined);
  const utils = renderWithProviders(
    <PaymentForm
      parties={PARTIES}
      bills={[bill(), bill({ _id: 'b2', billNumber: 'B-002', status: 'paid' })]}
      onSubmit={onSubmit}
      onCancel={onCancel}
      {...(opts.advance && { onSubmitAdvance })}
    />,
    { preloadedState: signedIn() }
  );
  return { ...utils, onSubmit, onCancel, onSubmitAdvance };
}

const today = todayKey();

describe('PaymentForm', () => {
  async function pickMehta(user: ReturnType<typeof setup>['user']) {
    await user.type(screen.getByPlaceholderText(/party code/i), 'MEH');
    await user.click(await screen.findByRole('option', { name: /Mehta Builders/ }));
  }

  it('submits the exact payload for money received (applied automatically)', async () => {
    const { user, onSubmit } = setup();
    await pickMehta(user);
    await user.type(screen.getByLabelText(/^amount/i), '1500.5');
    await user.selectOptions(screen.getByLabelText(/payment method/i), 'upi');
    await user.type(screen.getByLabelText(/reference/i), 'UTR123');
    await user.type(screen.getByLabelText(/^notes/i), 'Part payment');
    await user.click(screen.getByRole('button', { name: /^record payment$/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      type: 'receivable',
      partyId: 'p1',
      siteCode: null,
      amount: 1500.5,
      method: 'upi',
      reference: 'UTR123',
      date: today,
      notes: 'Part payment',
    });
  });

  it('shows where the money will go', async () => {
    const { user } = setup();
    await pickMehta(user);
    await user.type(screen.getByLabelText(/^amount/i), '1500');
    const list = await screen.findByRole('table', { name: 'Applies to' });
    expect(within(list).getByText('Old balance')).toBeInTheDocument();
    expect(within(list).getByText('B-001')).toBeInTheDocument();
    expect(within(list).getByText('₹1,200')).toBeInTheDocument();
    expect(within(list).getByText('Part')).toBeInTheDocument();
    expect(previewBody).toMatchObject({ partyId: 'p1', amount: 1500, date: today });
  });

  it('shows what is left for later bills when more than is owed', async () => {
    previewAnswer = { ...previewAnswer, unapplied: 250 };
    const { user } = setup();
    await pickMehta(user);
    await user.type(screen.getByLabelText(/^amount/i), '1750');
    const list = await screen.findByRole('table', { name: 'Applies to' });
    expect(within(list).getByText('Left for later bills')).toBeInTheDocument();
    expect(within(list).getByText('₹250')).toBeInTheDocument();
  });

  it('records money marked as an advance apart from bills', async () => {
    const { user, onSubmit, onSubmitAdvance } = setup({ advance: true });
    await pickMehta(user);
    await user.type(screen.getByLabelText(/^amount/i), '2000');
    await screen.findByRole('table', { name: 'Applies to' });
    await user.click(
      within(screen.getByRole('radiogroup', { name: 'Record as' })).getByRole('radio', {
        name: 'Advance',
      })
    );
    expect(screen.queryByRole('table', { name: 'Applies to' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^record payment$/i }));
    await waitFor(() => expect(onSubmitAdvance).toHaveBeenCalledTimes(1));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onSubmitAdvance.mock.calls[0][0]).toEqual({
      partyId: 'p1',
      data: {
        kind: 'received',
        purpose: 'advance',
        siteCode: null,
        amount: 2000,
        method: 'bank_transfer',
        date: today,
      },
    });
  });

  it('offers no advance for money paid out', async () => {
    const { user } = setup({ advance: true });
    expect(screen.getByRole('radiogroup', { name: 'Record as' })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/payment type/i), 'payable');
    expect(screen.queryByRole('radiogroup', { name: 'Record as' })).not.toBeInTheDocument();
  });

  it('typing an amount makes the split manual and sends it', async () => {
    const { user, onSubmit } = setup();
    await pickMehta(user);
    await user.type(screen.getByLabelText(/^amount/i), '1500');
    await screen.findByRole('table', { name: 'Applies to' });
    await user.click(screen.getByRole('button', { name: 'Change split' }));
    const billBox = await screen.findByLabelText('Amount for B-001');
    await user.clear(billBox);
    await user.type(billBox, '1500');
    await user.clear(screen.getByLabelText('Amount for Old balance'));
    await user.click(screen.getByRole('button', { name: /^record payment$/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      allocations: [{ billId: 'b1', amount: 1500 }],
    });
  });

  it('back to automatic sends no split', async () => {
    const { user, onSubmit } = setup();
    await pickMehta(user);
    await user.type(screen.getByLabelText(/^amount/i), '1500');
    await screen.findByRole('table', { name: 'Applies to' });
    await user.click(screen.getByRole('button', { name: 'Change split' }));
    await user.clear(await screen.findByLabelText('Amount for B-001'));
    await user.click(screen.getByRole('button', { name: 'Back to automatic' }));
    await user.click(screen.getByRole('button', { name: /^record payment$/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].allocations).toBeUndefined();
  });

  it('refuses a split above the payment', async () => {
    const { user, onSubmit } = setup();
    await pickMehta(user);
    await user.type(screen.getByLabelText(/^amount/i), '1500');
    await screen.findByRole('table', { name: 'Applies to' });
    await user.click(screen.getByRole('button', { name: 'Change split' }));
    const billBox = await screen.findByLabelText('Amount for B-001');
    await user.clear(billBox);
    await user.type(billBox, '1400');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The split adds up to more than the payment'
    );
    await user.click(screen.getByRole('button', { name: /^record payment$/i }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('a payment from a bill pays that bill and keeps its site', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const p = party({
      sites: [{ code: 'KSDT', address: 'Tower road' }],
      agreements: [{ agreementId: 'AG-T', siteCode: 'KSDT' }] as never,
    });
    const { user } = renderWithProviders(
      <PaymentForm
        parties={[p]}
        bills={[bill({ agreementId: 'AG-T' })]}
        defaultPartyId="p1"
        defaultBillId="b1"
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
      { preloadedState: signedIn() }
    );
    expect(screen.getByLabelText(/^site/i)).toHaveValue('KSDT');
    expect(screen.getByLabelText(/^site/i)).toBeDisabled();
    await user.type(screen.getByLabelText(/^amount/i), '400');
    await user.click(screen.getByRole('button', { name: /^record payment$/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ billId: 'b1', amount: 400 });
  });

  it('submits a payable to a supplier with omitted optionals', async () => {
    const { user, onSubmit } = setup();
    await user.selectOptions(screen.getByLabelText(/payment type/i), 'payable');
    await user.type(screen.getByPlaceholderText('Party code or name'), 'SUP');
    await user.click(await screen.findByRole('option', { name: /Supply Co/ }));
    await user.type(screen.getByLabelText(/^amount/i), '200');
    expect(screen.queryByRole('table', { name: 'Applies to' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^record payment$/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      type: 'payable',
      partyId: 'p2',
      siteCode: null,
      amount: 200,
      method: 'bank_transfer',
      reference: undefined,
      date: today,
      notes: undefined,
    });
  });

  it('offers every party for a payout, but only clients for money received', async () => {
    const { user } = setup();
    await user.type(screen.getByPlaceholderText('Party code or name'), 'S');
    expect(screen.queryByRole('option', { name: /Supply Co/ })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/payment type/i), 'payable');
    await user.clear(screen.getByPlaceholderText('Party code or name'));
    await user.type(screen.getByPlaceholderText('Party code or name'), 'M');
    expect(await screen.findAllByRole('option')).not.toHaveLength(0);
    expect(screen.getByRole('option', { name: /Mehta/ })).toBeInTheDocument();
  });

  it('keeps a client when switching to a payout, and drops a hand-set split', async () => {
    const { user, onSubmit } = setup();
    await user.type(screen.getByPlaceholderText('Party code or name'), 'MEH');
    await user.click(await screen.findByRole('option', { name: /Mehta/ }));
    await user.type(screen.getByLabelText(/^amount/i), '500');
    await screen.findByRole('table', { name: 'Applies to' });
    await user.click(screen.getByRole('button', { name: 'Change split' }));
    await screen.findByLabelText('Amount for B-001');
    await user.selectOptions(screen.getByLabelText(/payment type/i), 'payable');
    expect(screen.queryByLabelText('Amount for B-001')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^record payment$/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      type: 'payable',
      partyId: 'p1',
      amount: 500,
    });
    expect(onSubmit.mock.calls[0][0].allocations).toBeUndefined();
  });

  it('shows validation messages and does not submit', async () => {
    const { user, onSubmit } = setup();
    await user.click(screen.getByRole('button', { name: /^record payment$/i }));
    expect(await screen.findByText('Select a party')).toBeInTheDocument();
    expect(screen.getByText('Enter an amount')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejects a zero amount with the positive-amount message', async () => {
    const { user, onSubmit } = setup();
    await user.type(screen.getByLabelText(/^amount/i), '0');
    await user.click(screen.getByRole('button', { name: /^record payment$/i }));
    expect(await screen.findByText('Amount must be positive')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('labels the party autocomplete with exactly one star', () => {
    setup();
    const input = screen.getByLabelText(/^party/i);
    expect(input).toHaveAttribute('role', 'combobox');
    expect(input).toHaveAttribute('aria-required', 'true');
    expect(screen.getByText(/^Party/, { selector: 'label' }).textContent).toBe('Party *');
  });

  it('cancels', async () => {
    const { user, onCancel } = setup();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });

  describe('site', () => {
    const siteParty = (over: Partial<Party> = {}) =>
      party({
        _id: 'p3',
        code: 'KSD',
        name: 'KSD Construction',
        sites: [
          { code: 'KSDT', address: 'Tower road' },
          { code: 'KSDW', address: 'West road' },
        ],
        agreements: [{ agreementId: 'AG-T', siteCode: 'KSDT' }] as Party['agreements'],
        ...over,
      });

    function setupSites(p: Party) {
      const onSubmit = vi.fn().mockResolvedValue(undefined);
      const utils = renderWithProviders(
        <PaymentForm
          parties={[p]}
          bills={[bill({ _id: 'b9', partyId: p._id, agreementId: 'AG-T', billNumber: 'B-009' })]}
          onSubmit={onSubmit}
          onCancel={vi.fn()}
        />,
        { preloadedState: signedIn() }
      );
      return { ...utils, onSubmit };
    }

    async function pick(user: ReturnType<typeof setupSites>['user'], code: string) {
      await user.type(screen.getByPlaceholderText(/party code/i), code);
      await user.click(await screen.findByRole('option', { name: new RegExp(code) }));
    }

    it('lets any site be picked for money received', async () => {
      const { user } = setupSites(siteParty());
      await pick(user, 'KSD');
      await user.selectOptions(screen.getByLabelText(/^site/i), 'KSDT');
      expect(screen.getByLabelText(/^site/i)).not.toBeDisabled();
    });

    it('preselects the only site of a one-site party', async () => {
      const { user, onSubmit } = setupSites(
        siteParty({ sites: [{ code: 'KSDT', address: 'Tower road' }] })
      );
      await pick(user, 'KSD');
      await user.type(screen.getByLabelText(/^amount/i), '700');
      await user.click(screen.getByRole('button', { name: /^record payment$/i }));
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(onSubmit.mock.calls[0][0]).toMatchObject({ siteCode: 'KSDT' });
    });

    it('keeps a one-site party with a legacy opening total on the default site', async () => {
      const { user } = setupSites(
        siteParty({ sites: [{ code: 'KSDT', address: 'Tower road' }], openingBalance: 500 })
      );
      await pick(user, 'KSD');
      expect(screen.getByLabelText(/^site/i)).toHaveValue('');
    });

    it('sends the default site as null', async () => {
      const { user, onSubmit } = setupSites(siteParty());
      await pick(user, 'KSD');
      await user.selectOptions(screen.getByLabelText(/^site/i), 'KSDW');
      await user.selectOptions(screen.getByLabelText(/^site/i), '');
      await user.type(screen.getByLabelText(/^amount/i), '70');
      await user.click(screen.getByRole('button', { name: /^record payment$/i }));
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(onSubmit.mock.calls[0][0]).toMatchObject({ siteCode: null });
    });
  });

  it('defaults the date to today in India, even just after midnight', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // 01:30 IST on 1 Dec = 20:00 UTC on 30 Nov; the browser is in India
    vi.setSystemTime(new Date('2026-11-30T20:00:00.000Z'));
    const tz = process.env.TZ;
    process.env.TZ = 'Asia/Kolkata';
    try {
      setup();
      expect(screen.getByLabelText(/^Date/)).toHaveValue('01/12/2026');
    } finally {
      process.env.TZ = tz;
      vi.useRealTimers();
    }
  });
});
