import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { ChallanForm } from './ChallanForm';
import { renderWithProviders, signedIn } from '../../test/render';
import { actAs } from '../../test/role';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { Challan, ExtractedChallanData, Inventory, Party } from '../../types';

const party = (over: Partial<Party> = {}) =>
  ({
    _id: 'p1',
    code: 'MEHT',
    name: 'Mehta Builders',
    roles: ['client'],
    contact: { person: 'Rakesh', phone: '98' },
    sites: [{ code: 'S1', address: 'Plot 12', stateCode: '27' }],
    agreements: [
      {
        agreementId: 'AG-1',
        status: 'active',
        siteCode: 'S1',
        startDate: '2026-04-01',
        rates: [{ itemId: 'i1', ratePerDay: 2, openingBalance: 0 }],
        terms: {
          billingCycle: 'monthly',
          deliveryCartage: 500,
          returnCartage: 300,
          loadingCharge: 100,
          unloadingCharge: 50,
        },
      },
      {
        agreementId: 'AG-0',
        status: 'closed',
        siteCode: 'S1',
        startDate: '2025-04-01',
        rates: [],
        terms: {},
      },
    ],
    ...over,
  }) as unknown as Party;

const inv = (over: Partial<Inventory>) =>
  ({
    businessId: 'biz-1',
    category: 'Pipes',
    totalQuantity: 100,
    unit: 'pcs',
    isActive: true,
    quantityHistory: [],
    createdAt: '',
    updatedAt: '',
    ...over,
  }) as Inventory;

const inventory = [
  inv({ _id: 'i1', code: 'PIPE', name: 'Steel Pipe', damageRate: 150, costPrice: 900 }),
  inv({ _id: 'i2', code: 'CLMP', name: 'Clamp', damageRate: 20, costPrice: 40 }),
];

const transporter = {
  _id: 't1',
  name: 'Ramesh',
  type: 'transporter',
  details: { vehicleNumber: 'MH12AB1234' },
};

function setup({
  type = 'delivery' as 'delivery' | 'return',
  parties = [party()],
  challans = [] as Challan[],
  isLoading = false,
  nextNumberFails = false,
  itemsWithPartyFails = false,
} = {}) {
  server.use(
    http.get(apiUrl('/businesses/biz-1/challans/next-number'), () =>
      nextNumberFails
        ? HttpResponse.json({ success: false }, { status: 500 })
        : ok(type === 'delivery' ? 'D-2026-27-0007' : 'R-2026-27-0003')
    ),
    http.get(apiUrl('/businesses/biz-1/challans/items-with-party/p1'), () =>
      itemsWithPartyFails
        ? HttpResponse.json({ success: false }, { status: 500 })
        : ok([{ itemId: 'i1', itemName: 'Steel Pipe', quantity: 12 }])
    ),
    http.get(apiUrl('/businesses/biz-1/employees/transporters'), () => ok([transporter]))
  );
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const onCancel = vi.fn();
  const utils = renderWithProviders(
    <ChallanForm
      businessId="biz-1"
      type={type}
      parties={parties}
      inventoryItems={inventory}
      challans={challans}
      onSubmit={onSubmit}
      onCancel={onCancel}
      isLoading={isLoading}
    />,
    { preloadedState: signedIn() }
  );
  return { ...utils, onSubmit, onCancel };
}

type User = ReturnType<typeof setup>['user'];

const partyInput = () => screen.getByRole('combobox', { name: /^party/i });
/** Item pickers of both grids (items, then loss rows). */
const itemInputs = () => screen.getAllByRole('combobox', { name: /item for row/i });
const qtyInputs = () => screen.getAllByLabelText(/quantity for row/i);
const submit = () => screen.getByRole('button', { name: /^create challan$/i });
const deleteButtons = () => screen.getAllByRole('button', { name: /^remove (loss )?row/i });

async function pickParty(user: User) {
  await user.type(partyInput(), 'MEH');
  await user.click(await screen.findByRole('option', { name: /Mehta Builders/ }));
  await user.selectOptions(screen.getByLabelText(/^agreement/i), 'AG-1');
}

async function pickItem(user: User, input: HTMLElement, query: string, name: RegExp) {
  await user.type(input, query);
  await user.click(await screen.findByRole('option', { name }));
}

describe('ChallanForm', () => {
  it('submits the exact delivery payload', async () => {
    const { user, onSubmit } = setup();
    expect(await screen.findByDisplayValue('7')).toBeInTheDocument();
    expect(screen.getByText('D-2026-27-')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: '2026-11-01' } });
    await pickParty(user);
    await waitFor(() => expect(screen.getByLabelText(/^cartage/i)).toHaveValue(500));
    await pickItem(user, itemInputs()[0], 'pi', /Steel Pipe/);
    const qty = qtyInputs()[0];
    await user.clear(qty);
    await user.click(qty);
    await user.paste('25');
    await user.click(screen.getByLabelText(/^notes/i));
    await user.paste('Handle with care');
    await user.selectOptions(screen.getByLabelText(/^transporter$/i), 't1');
    expect(screen.getByLabelText(/^vehicle number/i)).toHaveValue('MH12AB1234');
    await user.click(submit());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      type: 'delivery',
      partyId: 'p1',
      agreementId: 'AG-1',
      date: '2026-11-01',
      challanSequence: 7,
      items: [{ itemId: 'i1', itemName: 'Steel Pipe', quantity: 25 }],
      damagedItems: undefined,
      notes: 'Handle with care',
      transporterName: 'Ramesh',
      vehicleNumber: 'MH12AB1234',
      cartageCharge: 500,
      loadingCharge: 100,
      unloadingCharge: 50,
    });
  });

  it('submits the exact return payload with damaged items', async () => {
    const { user, onSubmit } = setup({ type: 'return' });
    expect(await screen.findByDisplayValue('3')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: '2026-11-02' } });
    await pickParty(user);
    await waitFor(() => expect(screen.getByLabelText(/^cartage/i)).toHaveValue(300));
    await pickItem(user, itemInputs()[0], 'pi', /Steel Pipe/);

    await user.click(screen.getByRole('button', { name: /add loss item/i }));
    await pickItem(user, itemInputs()[1], 'cl', /Clamp/);
    expect(screen.getByDisplayValue('20')).toBeInTheDocument(); // damage rate
    await user.selectOptions(screen.getByLabelText('Loss type for row 1'), 'short');
    expect(screen.getByDisplayValue('40')).toBeInTheDocument(); // cost price for short
    const lossQty = screen.getByLabelText('Loss quantity for row 1');
    await user.clear(lossQty);
    await user.click(lossQty);
    await user.paste('2');
    await user.click(screen.getByLabelText('Note for row 1'));
    await user.paste('Bent');

    await user.click(submit());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      type: 'return',
      partyId: 'p1',
      agreementId: 'AG-1',
      date: '2026-11-02',
      challanSequence: 3,
      items: [{ itemId: 'i1', itemName: 'Steel Pipe', quantity: 1 }],
      damagedItems: [
        {
          itemId: 'i2',
          itemName: 'Clamp',
          quantity: 2,
          damageRate: 40,
          note: 'Bent',
          lossType: 'short',
        },
      ],
      notes: undefined,
      transporterName: undefined,
      vehicleNumber: undefined,
      cartageCharge: 300,
      loadingCharge: 100,
      unloadingCharge: 50,
    });
  });

  it('submits with blank charges and a blank number as undefined (previously failed silently)', async () => {
    const bare = party();
    bare.agreements = [{ ...bare.agreements![0], terms: { billingCycle: 'monthly' } }] as never;
    const { user, onSubmit } = setup({ parties: [bare] });
    const sequence = await screen.findByDisplayValue('7');
    fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: '2026-11-01' } });
    await pickParty(user);
    await pickItem(user, itemInputs()[0], 'pi', /Steel Pipe/);
    await user.clear(sequence);
    expect(screen.getByLabelText(/^cartage/i)).toHaveValue(null);
    await user.click(submit());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      type: 'delivery',
      partyId: 'p1',
      agreementId: 'AG-1',
      date: '2026-11-01',
      challanSequence: undefined,
      items: [{ itemId: 'i1', itemName: 'Steel Pipe', quantity: 1 }],
      damagedItems: undefined,
      notes: undefined,
      transporterName: undefined,
      vehicleNumber: undefined,
      cartageCharge: undefined,
      loadingCharge: undefined,
      unloadingCharge: undefined,
    });
  });

  it('submits typed charges and an edited number as numbers', async () => {
    const bare = party();
    bare.agreements = [{ ...bare.agreements![0], terms: { billingCycle: 'monthly' } }] as never;
    const { user, onSubmit } = setup({ parties: [bare] });
    const sequence = await screen.findByDisplayValue('7');
    await pickParty(user);
    await pickItem(user, itemInputs()[0], 'pi', /Steel Pipe/);
    await user.clear(sequence);
    await user.click(sequence);
    await user.paste('42');
    await user.click(screen.getByLabelText(/^cartage/i));
    await user.paste('250.5');
    await user.click(screen.getByLabelText(/^loading/i));
    await user.paste('0');
    await user.click(submit());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      challanSequence: 42,
      cartageCharge: 250.5,
      loadingCharge: 0,
      unloadingCharge: undefined,
    });
  });

  describe('other charge', () => {
    async function ready() {
      const bare = party();
      bare.agreements = [{ ...bare.agreements![0], terms: { billingCycle: 'monthly' } }] as never;
      const ctx = setup({ parties: [bare] });
      await screen.findByDisplayValue('7');
      await pickParty(ctx.user);
      await pickItem(ctx.user, itemInputs()[0], 'pi', /Steel Pipe/);
      return ctx;
    }

    it('requires a note when other charge is set', async () => {
      const { user, onSubmit } = await ready();
      await user.click(screen.getByLabelText(/^other charges/i));
      await user.paste('500');
      await user.click(submit());
      expect(await screen.findByText('Add a note for the other charge')).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('sends other charge and note', async () => {
      const { user, onSubmit } = await ready();
      await user.click(screen.getByLabelText(/^other charges/i));
      await user.paste('500');
      await user.click(screen.getByLabelText(/^charge note/i));
      await user.paste('Labour');
      await user.click(submit());
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(onSubmit.mock.calls[0][0]).toMatchObject({
        otherCharge: 500,
        otherChargeNote: 'Labour',
      });
    });

    it('sends no note when other charge is cleared', async () => {
      const { user, onSubmit } = await ready();
      await user.click(screen.getByLabelText(/^charge note/i));
      await user.paste('Labour');
      await user.click(submit());
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(onSubmit.mock.calls[0][0].otherCharge).toBeUndefined();
      expect(onSubmit.mock.calls[0][0].otherChargeNote).toBeUndefined();
    });
  });

  it('stacks grid rows on phones: header row and phone-only cell labels are marked for CSS', async () => {
    const { user } = setup({ type: 'return' });
    await user.click(screen.getByRole('button', { name: /add loss item/i }));
    const items = screen.getByRole('table', { name: 'Items' });
    const [head, row] = within(items).getAllByRole('row');
    expect(head.className).toMatch(/headRow/);
    expect(row.className).toMatch(/itemRow/);
    expect(row).toHaveClass('stack'); // kit Tr stackOnMobile: one divider per stacked row
    const loss = screen.getByRole('table', { name: 'Loss items' });
    expect(within(loss).getAllByRole('row')[1].className).toMatch(/lossRow/);
    // Phone labels repeat the hidden header; the controls keep their own names.
    const labels = row.querySelectorAll('span[aria-hidden="true"]');
    expect([...labels].map(l => l.textContent)).toEqual(['Qty', 'Running']);
    expect(labels[0].className).toMatch(/phoneLabel/);
  });

  it('has no loss section on deliveries', () => {
    setup();
    expect(screen.queryByRole('button', { name: /add loss item/i })).not.toBeInTheDocument();
  });

  it('selects an item with the keyboard and shows the running quantity', async () => {
    const { user } = setup();
    await pickParty(user);
    await user.type(itemInputs()[0], 'pi');
    await screen.findAllByRole('option');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(itemInputs()[0]).toHaveValue('PIPE');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    // Running stock with the party for this agreement (items-with-party API).
    expect(await screen.findByText('12')).toBeInTheDocument();
  });

  describe('over stock: flagged on the row, draft still saves', () => {
    it('flags a return above the running quantity as soon as it is typed', async () => {
      const { user, onSubmit } = setup({ type: 'return' });
      await pickParty(user);
      await pickItem(user, itemInputs()[0], 'PIPE', /Steel Pipe/);
      const qty = screen.getByLabelText('Quantity for row 1');
      await user.clear(qty);
      await user.type(qty, '12');
      expect(screen.queryByText('More than the 12 with the party')).not.toBeInTheDocument();

      await user.type(qty, '5');
      const warning = screen.getByText('More than the 12 with the party');
      expect(warning.closest('[title]')).toHaveAttribute('title', 'More than the party has');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      await user.click(submit());
      await waitFor(() => expect(onSubmit).toHaveBeenCalled());
      expect(onSubmit.mock.calls[0][0].items).toEqual([
        { itemId: 'i1', itemName: 'Steel Pipe', quantity: 125 },
      ]);
    });

    it('flags a delivery above what is in the yard', async () => {
      const { user } = setup();
      await pickParty(user);
      await pickItem(user, itemInputs()[0], 'PIPE', /Steel Pipe/);
      const qty = screen.getByLabelText('Quantity for row 1');
      await user.clear(qty);
      await user.type(qty, '100');
      expect(screen.queryByText('Only 100 in the yard')).not.toBeInTheDocument();

      await user.type(qty, '1');
      expect(screen.getByText('Only 100 in the yard')).toBeInTheDocument();
      expect(screen.getByTitle('Only 100 in the yard')).toHaveTextContent('Yard 100');
    });
  });

  it('shows an unknown running quantity when the items-with-party load fails', async () => {
    const { user } = setup({ itemsWithPartyFails: true });
    await pickParty(user);
    await pickItem(user, itemInputs()[0], 'pi', /PIPE/);
    expect(await screen.findByTitle('With the party now')).toHaveTextContent('–');
  });

  it('adds and removes item rows; the last row cannot be removed', async () => {
    const { user } = setup();
    expect(itemInputs()).toHaveLength(1);
    expect(deleteButtons()[0]).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /add item/i }));
    expect(itemInputs()).toHaveLength(2);
    expect(deleteButtons()[0]).toBeEnabled();
    await user.click(deleteButtons()[1]);
    expect(itemInputs()).toHaveLength(1);
  });

  it('adds up the item quantities as they are typed, and the loss quantities on returns', async () => {
    const { user } = setup({ type: 'return' });
    expect(screen.getByRole('status', { name: 'Items total' })).toHaveTextContent('Total 1');
    await user.click(screen.getByRole('button', { name: /add item/i }));
    const [first, second] = screen.getAllByLabelText(/^quantity for row/i);
    await user.clear(first);
    await user.type(first, '10');
    await user.clear(second);
    await user.type(second, '5');
    expect(screen.getByRole('status', { name: 'Items total' })).toHaveTextContent('Total 15');
    expect(within(screen.getByRole('status', { name: 'Items total' })).getByText('15')).toHaveClass(
      'mono'
    );

    // A cleared quantity counts as 0, not NaN
    await user.clear(second);
    expect(screen.getByRole('status', { name: 'Items total' })).toHaveTextContent('Total 10');

    expect(screen.queryByRole('status', { name: 'Loss total' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /add loss item/i }));
    const loss = screen.getByLabelText('Loss quantity for row 1');
    await user.clear(loss);
    await user.type(loss, '3');
    expect(screen.getByRole('status', { name: 'Loss total' })).toHaveTextContent('Total 3');
  });

  it('removes a loss row', async () => {
    const { user } = setup({ type: 'return' });
    await user.click(screen.getByRole('button', { name: /add loss item/i }));
    expect(itemInputs()).toHaveLength(2);
    await user.click(deleteButtons()[1]);
    expect(itemInputs()).toHaveLength(1);
  });

  it('names each empty or invalid grid row instead of failing silently', async () => {
    const { user, onSubmit } = setup({ type: 'return' });
    await pickParty(user);
    await pickItem(user, itemInputs()[0], 'pi', /Steel Pipe/);
    await user.click(screen.getByRole('button', { name: /add item/i }));
    fireEvent.change(qtyInputs()[0], { target: { value: '1.5' } });
    await user.click(screen.getByRole('button', { name: /add loss item/i }));
    await user.click(submit());
    expect(await screen.findByText('Row 2: Select an item')).toBeInTheDocument();
    expect(screen.getByText('Row 1: Quantity must be a whole number')).toBeInTheDocument();
    expect(screen.getByLabelText('Quantity for row 1')).toHaveAttribute('aria-invalid', 'true');
    // Loss grid has its own message list.
    expect(screen.getAllByText('Row 1: Select an item')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Rate for row 1'), { target: { value: '-1' } });
    fireEvent.change(screen.getByLabelText('Loss quantity for row 1'), { target: { value: '' } });
    await user.click(submit());
    expect(await screen.findByText('Row 1: Select an item')).toBeInTheDocument();
    expect(screen.getByLabelText('Loss quantity for row 1')).toHaveAttribute(
      'aria-invalid',
      'true'
    );
    expect(screen.getByLabelText('Rate for row 1')).toHaveAttribute('aria-invalid', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('marks required header fields with one star and keeps the grid numbers mono', () => {
    setup();
    expect(screen.getByText(/^Party/, { selector: 'label' }).textContent).toBe('Party *');
    expect(screen.getByText(/^Agreement/, { selector: 'label' }).textContent).toBe('Agreement *');
    expect(screen.getByText(/^Date/, { selector: 'label' }).textContent).toBe('Date *');
    expect(qtyInputs()[0].className).toMatch(/mono/);
    expect(screen.getByRole('table', { name: 'Items' })).toBeInTheDocument();
  });

  it('shows required messages and does not submit', async () => {
    const { user, onSubmit } = setup();
    await user.click(submit());
    expect(await screen.findByText('Select a party')).toBeInTheDocument();
    expect(screen.getByText('Select an agreement')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('only lists active agreements and needs a party first', async () => {
    const { user } = setup();
    expect(screen.getByLabelText(/^agreement/i)).toBeDisabled();
    await user.type(partyInput(), 'MEH');
    await user.click(await screen.findByRole('option', { name: /Mehta Builders/ }));
    expect(screen.getByLabelText(/^agreement/i)).toBeEnabled();
    const options = screen.getAllByRole<HTMLOptionElement>('option', { name: /^S1 — Plot 12/ });
    expect(options.map(o => o.value)).toEqual(['AG-1']);
    expect(options[0]).toHaveTextContent(/^S1 — Plot 12 \(from 1 Apr/);
  });

  it('predicts the number locally when the API fails', async () => {
    const existing = [
      { challanNumber: 'D-2026-27-0001' },
      { challanNumber: 'D-2026-27-0002' },
      { challanNumber: 'R-2026-27-0001' },
    ] as Challan[];
    setup({ challans: existing, nextNumberFails: true });
    expect(await screen.findByDisplayValue('3')).toBeInTheDocument();
    expect(screen.getByText('D-2026-27-')).toBeInTheDocument();
  });

  it('disables the controls while saving', () => {
    setup({ isLoading: true });
    expect(partyInput()).toBeDisabled();
    expect(screen.getByRole('button', { name: /^cancel$/i })).toBeDisabled();
  });

  it('clears transporter details when the selection is cleared', async () => {
    const { user } = setup();
    const select = screen.getByLabelText(/^transporter$/i);
    await waitFor(() => expect(within(select).getAllByRole('option')).toHaveLength(2));
    await user.selectOptions(select, 't1');
    expect(screen.getByLabelText(/^transporter name/i)).toHaveValue('Ramesh');
    await user.selectOptions(select, '');
    expect(screen.getByLabelText(/^transporter name/i)).toHaveValue('');
    expect(screen.getByLabelText(/^vehicle number/i)).toHaveValue('');
  });

  it('cancels', async () => {
    const { user, onCancel } = setup();
    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(onCancel).toHaveBeenCalled();
  });

  describe('loss rates from the agreement', () => {
    const withLossRates = () => {
      const p = party();
      const ag = (p as unknown as { agreements: Array<{ agreementId: string; rates: object[] }> })
        .agreements[0];
      ag.rates = [
        { itemId: 'i2', ratePerDay: 1, openingBalance: 0, damageRate: 500, shortRate: 700 },
      ];
      return p;
    };

    it('pre-fills the agreement damage rate, then the short rate on switching', async () => {
      const { user } = setup({ type: 'return', parties: [withLossRates()] });
      await screen.findByDisplayValue('3');
      await pickParty(user);
      await waitFor(() => expect(screen.getByLabelText(/^cartage/i)).toHaveValue(300));
      await user.click(screen.getByRole('button', { name: /add loss item/i }));
      await pickItem(user, itemInputs()[1], 'cl', /Clamp/);
      expect(screen.getByDisplayValue('500')).toBeInTheDocument();
      await user.selectOptions(screen.getByLabelText('Loss type for row 1'), 'short');
      expect(screen.getByDisplayValue('700')).toBeInTheDocument();
    });

    it('uses the scanned agreement for scanned loss items', async () => {
      const { user, container } = setup({ type: 'return', parties: [withLossRates()] });
      server.use(
        http.post(apiUrl('/businesses/biz-1/challans/extract-from-photo'), () =>
          ok({
            type: 'return',
            challanNumber: null,
            date: null,
            partyName: 'Mehta',
            partyId: 'p1',
            agreementId: 'AG-1',
            items: [],
            damagedItems: [{ itemName: 'Clamp', itemId: 'i2', quantity: 2 }],
            transporterName: null,
            vehicleNumber: null,
            cartageAmount: null,
            confidence: 'high',
            warnings: [],
          })
        )
      );
      await screen.findByDisplayValue('3');
      await user.upload(
        container.querySelector('#challan-photo') as HTMLInputElement,
        new File(['x'], 'c.jpg', { type: 'image/jpeg' })
      );
      expect(await screen.findByText('Scan review')).toBeInTheDocument();
      expect(screen.getByDisplayValue('500')).toBeInTheDocument();
    });
  });

  describe('scan from photo', () => {
    const extracted = (over: Partial<ExtractedChallanData> = {}): ExtractedChallanData => ({
      type: 'return',
      challanNumber: 'R-12',
      date: '2026-10-30',
      partyName: 'Mehta',
      partyId: 'p1',
      partyGstin: '27ABCDE1234F1Z5',
      siteAddress: 'Plot 12',
      agreementId: 'AG-1',
      items: [
        { itemName: 'Steel Pipe', itemId: 'i1', quantity: 40 },
        { itemName: 'Mystery bolt', itemId: null, quantity: 3 },
      ],
      damagedItems: [{ itemName: 'Clamp', itemId: 'i2', quantity: 2 }],
      transporterName: 'Suresh',
      vehicleNumber: 'GJ01XY9999',
      cartageAmount: 750,
      confidence: 'medium',
      warnings: ['Quantity column total does not match'],
      ...over,
    });

    const photo = () => new File(['x'], 'challan.jpg', { type: 'image/jpeg' });
    const fileInput = (container: HTMLElement) =>
      container.querySelector('#challan-photo') as HTMLInputElement;

    it('opens the camera from "Take photo" and the gallery from "Scan photo"', async () => {
      const { user, container } = setup();
      const camera = container.querySelector('#challan-camera') as HTMLInputElement;
      expect(camera).toHaveAttribute('capture', 'environment');
      expect(camera).toHaveAttribute('accept', 'image/*');
      const cameraClick = vi.spyOn(camera, 'click');
      const galleryClick = vi.spyOn(fileInput(container), 'click');

      await user.click(screen.getByRole('button', { name: 'Take photo' }));
      expect(cameraClick).toHaveBeenCalledTimes(1);
      await user.click(screen.getByRole('button', { name: 'Scan photo' }));
      expect(galleryClick).toHaveBeenCalledTimes(1);
    });

    it('marks the AI scan buttons with the AI style', () => {
      setup();
      expect(screen.getByRole('button', { name: 'Take photo' })).toHaveClass('ai');
      expect(screen.getByRole('button', { name: 'Scan photo' })).toHaveClass('ai');
    });

    it('uploads a photo taken with the camera', async () => {
      const { user, container } = setup({ type: 'return' });
      server.use(
        http.post(apiUrl('/businesses/biz-1/challans/extract-from-photo'), () => ok(extracted()))
      );
      await user.upload(container.querySelector('#challan-camera') as HTMLInputElement, photo());
      expect(await screen.findByText('Scan review')).toBeInTheDocument();
    });

    it('applies the extracted data and shows the review', async () => {
      const { user, container, onSubmit } = setup({ type: 'return' });
      let uploaded = false;
      server.use(
        http.post(apiUrl('/businesses/biz-1/challans/extract-from-photo'), async ({ request }) => {
          uploaded = (request.headers.get('content-type') ?? '').includes('multipart/form-data');
          return ok(extracted());
        })
      );
      await screen.findByDisplayValue('3');
      await user.upload(fileInput(container), photo());

      expect(await screen.findByText('Scan review')).toBeInTheDocument();
      expect(uploaded).toBe(true);
      expect(partyInput()).toHaveValue('MEHT');
      expect(screen.getByLabelText(/^date/i)).toHaveValue('30/10/2026');
      expect(screen.getByDisplayValue('12')).toBeInTheDocument(); // sequence from "R-12"
      expect(itemInputs().map(i => (i as HTMLInputElement).value)).toEqual([
        'PIPE',
        'Mystery bolt',
        'CLMP',
      ]);
      expect(qtyInputs().map(i => (i as HTMLInputElement).value)).toEqual(['40', '3', '2']);
      expect(screen.getByLabelText(/^vehicle number/i)).toHaveValue('GJ01XY9999');
      expect(screen.getByLabelText(/^transporter name/i)).toHaveValue('Suresh');

      expect(screen.getByText(/medium confidence/i)).toBeInTheDocument();
      expect(screen.getByText('27ABCDE1234F1Z5')).toBeInTheDocument();
      expect(
        within(screen.getByRole('table', { name: 'Read from photo' })).getByText(/Mystery bolt/)
      ).toBeInTheDocument();
      expect(screen.getByText('Quantity column total does not match')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /dismiss/i }));
      expect(screen.queryByText('Scan review')).not.toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('keeps the scanned cartage when no agreement was matched, and submits once fixed', async () => {
      const { user, container, onSubmit } = setup({ type: 'return' });
      server.use(
        http.post(apiUrl('/businesses/biz-1/challans/extract-from-photo'), () =>
          ok(
            extracted({
              agreementId: null,
              items: [{ itemName: 'Steel Pipe', itemId: 'i1', quantity: 40 }],
              damagedItems: [],
              confidence: 'high',
              warnings: [],
            })
          )
        )
      );
      await screen.findByDisplayValue('3');
      await user.upload(fileInput(container), photo());
      expect(await screen.findByText(/high confidence/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/^cartage/i)).toHaveValue(750);
      await user.selectOptions(screen.getByLabelText(/^agreement/i), 'AG-1');
      // Picking the agreement applies its return cartage, as before.
      await waitFor(() => expect(screen.getByLabelText(/^cartage/i)).toHaveValue(300));
      await user.click(submit());
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(onSubmit.mock.calls[0][0]).toEqual({
        type: 'return',
        partyId: 'p1',
        agreementId: 'AG-1',
        date: '2026-10-30',
        challanSequence: 12,
        items: [{ itemId: 'i1', itemName: 'Steel Pipe', quantity: 40 }],
        damagedItems: undefined,
        notes: undefined,
        transporterName: 'Suresh',
        vehicleNumber: 'GJ01XY9999',
        cartageCharge: 300,
        loadingCharge: 100,
        unloadingCharge: 50,
      });
    });

    it('selects the scanned agreement once the party is filled in', async () => {
      const { user, container } = setup({ type: 'return' });
      server.use(
        http.post(apiUrl('/businesses/biz-1/challans/extract-from-photo'), () =>
          ok(
            extracted({
              items: [
                { itemName: 'Steel Pipe', itemId: 'i1', quantity: 40, readAs: 'S. PIPE 3 MTR' },
              ],
              damagedItems: [],
            })
          )
        )
      );
      await screen.findByDisplayValue('3');
      await user.upload(fileInput(container), photo());
      expect(await screen.findByText('Scan review')).toBeInTheDocument();
      await waitFor(() => expect(screen.getByLabelText(/^agreement/i)).toHaveValue('AG-1'));
      expect(
        within(screen.getByRole('table', { name: 'Read from photo' })).getByText(
          'S. PIPE 3 MTR → Steel Pipe'
        )
      ).toBeInTheDocument();
    });

    it('drops a party, agreement or item that is not in this business', async () => {
      const { user, container } = setup({ type: 'return' });
      server.use(
        http.post(apiUrl('/businesses/biz-1/challans/extract-from-photo'), () =>
          ok(
            extracted({
              partyId: 'ghost',
              agreementId: 'AG-GHOST',
              items: [{ itemName: 'Pipe', itemId: 'gone', quantity: 5, readAs: 'S. PIPE' }],
              damagedItems: [],
            })
          )
        )
      );
      await screen.findByDisplayValue('3');
      await user.upload(fileInput(container), photo());
      const review = await screen.findByRole('table', { name: 'Read from photo' });
      expect(within(review).getByText('Mehta. Select it below.')).toBeInTheDocument();
      expect(within(review).getByText('S. PIPE. Select it below.')).toBeInTheDocument();
      expect(partyInput()).toHaveValue('');
      expect(screen.getByLabelText(/^agreement/i)).toHaveValue('');
      expect(itemInputs().map(i => (i as HTMLInputElement).value)).toEqual(['S. PIPE']);
    });

    it('does not select an agreement that belongs to another party', async () => {
      const { user, container } = setup({ type: 'return' });
      server.use(
        http.post(apiUrl('/businesses/biz-1/challans/extract-from-photo'), () =>
          ok(extracted({ agreementId: 'AG-OTHER', damagedItems: [] }))
        )
      );
      await screen.findByDisplayValue('3');
      await user.upload(fileInput(container), photo());
      expect(await screen.findByText('Scan review')).toBeInTheDocument();
      expect(partyInput()).toHaveValue('MEHT');
      expect(screen.getByLabelText(/^agreement/i)).toHaveValue('');
    });

    it('shows the API error', async () => {
      const { user, container } = setup();
      server.use(
        http.post(apiUrl('/businesses/biz-1/challans/extract-from-photo'), () =>
          HttpResponse.json({ success: false, message: 'Could not read photo' }, { status: 422 })
        )
      );
      await user.upload(fileInput(container), photo());
      expect(await screen.findByText('Could not read photo')).toBeInTheDocument();
      expect(screen.queryByText('Scan review')).not.toBeInTheDocument();
    });

    it('rejects photos over 5MB without uploading', async () => {
      const { user, container } = setup();
      const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.jpg', {
        type: 'image/jpeg',
      });
      await user.upload(fileInput(container), big);
      expect(
        await screen.findByText('Image must be under 5MB. Use a smaller photo.')
      ).toBeInTheDocument();
    });
  });

  describe('closed financial year', () => {
    const MESSAGE =
      "FY 2025-26 is closed for this site. Anything dated on or before 31 Mar 2026 can't be changed.";

    function closedSite() {
      const seen: URLSearchParams[] = [];
      server.use(
        http.get(apiUrl('/businesses/biz-1/year-close/site'), ({ request }) => {
          seen.push(new URL(request.url).searchParams);
          return ok({
            closedThrough: {
              fy: '2025-26',
              date: '2026-03-31T00:00:00.000Z',
              lockedThrough: '2026-03-31T00:00:00.000Z',
            },
          });
        })
      );
      return seen;
    }

    async function fillTo(user: User, date: string) {
      fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: date } });
      await pickParty(user);
      await pickItem(user, itemInputs()[0], 'pi', /Steel Pipe/);
    }

    it('refuses a date on 31 Mar of the closed year at the date field', async () => {
      const seen = closedSite();
      const { user, onSubmit } = setup();
      await fillTo(user, '2026-03-31');

      const dateField = screen.getByLabelText(/^date/i);
      await waitFor(() => expect(dateField).toHaveAccessibleDescription(MESSAGE));
      expect(seen[0].get('partyId')).toBe('p1');
      expect(seen[0].get('agreementId')).toBe('AG-1');
      await user.click(submit());
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('accepts 1 Apr after the closed year', async () => {
      const seen = closedSite();
      const { user, onSubmit } = setup();
      await fillTo(user, '2026-04-01');
      await waitFor(() => expect(seen).toHaveLength(1));

      expect(screen.queryByText(MESSAGE)).not.toBeInTheDocument();
      await user.click(submit());
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(onSubmit.mock.calls[0][0].date).toBe('2026-04-01');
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

describe('a site without an agreement', () => {
  const newParty = (agreements: Party['agreements'] = []) =>
    party({
      _id: 'p2',
      code: 'GUPT',
      name: 'Gupta Infra',
      sites: [{ code: 'S9', address: 'Sector 9', stateCode: '27' }],
      agreements,
    } as Partial<Party>);

  function as(role: string) {
    server.use(
      http.get(apiUrl('/businesses/biz-1/members/me'), () =>
        ok({ role, userId: 'u1', employeeId: null })
      )
    );
  }

  async function pickGupta(user: User) {
    await user.type(partyInput(), 'GUP');
    await user.click(await screen.findByRole('option', { name: /Gupta Infra/ }));
  }

  it('makes the agreement from the challan, filled in, and chooses it', async () => {
    as('owner');
    const sent: Record<string, unknown>[] = [];
    server.use(
      http.post(apiUrl('/businesses/biz-1/parties/p2/agreements'), async ({ request }) => {
        sent.push((await request.json()) as Record<string, unknown>);
        return ok(newParty());
      })
    );
    const { user, rerender, onSubmit } = setup({ parties: [party(), newParty()] });
    fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: '2026-11-01' } });
    await pickGupta(user);
    const ask = await screen.findByRole('dialog', { name: 'Create agreement for this site?' });
    await user.click(await within(ask).findByRole('button', { name: 'Create agreement' }));
    const dialog = await screen.findByRole('dialog', { name: 'New agreement for Gupta Infra' });
    await user.click(within(dialog).getByRole('button', { name: 'Create agreement' }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    const saved = sent.at(-1)!;
    expect(saved).toMatchObject({ siteCode: 'S9', startDate: '2026-11-01' });
    expect((saved.rates as { itemId: string }[]).map(r => r.itemId)).toEqual(['i1', 'i2']);
    // The challan itself was not sent by the form on top of it
    expect(onSubmit).not.toHaveBeenCalled();

    const made = { ...party().agreements![0], agreementId: 'AG-9', siteCode: 'S9' };
    rerender(
      <ChallanForm
        businessId="biz-1"
        type="delivery"
        parties={[party(), newParty([made])]}
        inventoryItems={inventory}
        challans={[]}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />
    );
    await waitFor(() => expect(screen.getByLabelText(/^agreement/i)).toHaveValue('AG-9'));
  });

  it('Not now leaves the site in the list to choose later', async () => {
    as('owner');
    const { user } = setup({ parties: [newParty()] });
    await pickGupta(user);
    await user.click(await screen.findByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/^agreement/i), 'new:S9');
    expect(screen.getByLabelText(/^agreement/i)).toHaveValue('');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('sends staff to the owner or a manager', async () => {
    as('staff');
    const { user } = setup({ parties: [newParty()] });
    await pickGupta(user);
    const ask = await screen.findByRole('dialog', { name: 'No agreement for this site' });
    expect(ask).toHaveTextContent('Ask the owner or a manager');
    expect(within(ask).queryByRole('button', { name: 'Create agreement' })).toBeNull();
  });
});

describe('the form in the yard (staff)', () => {
  it('asks for no rate or charge, and names the site instead of the agreement', async () => {
    actAs('staff');
    const { user } = setup({ type: 'return' });
    expect(screen.getByLabelText(/^site/i)).toBeInTheDocument();
    for (const label of ['Cartage', 'Loading', 'Unloading', 'Other charges', 'Charge note'])
      expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add loss item' }));
    expect(screen.getByLabelText('Loss quantity for row 1')).toBeInTheDocument();
    expect(screen.queryByLabelText('Rate for row 1')).not.toBeInTheDocument();
  });
});
