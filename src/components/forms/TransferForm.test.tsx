import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';
import { TransferForm } from './TransferForm';
import { renderWithProviders, signedIn } from '../../test/render';
import { actAs } from '../../test/role';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { ChallanTransfer, Inventory, Party } from '../../types';

const agreement = (agreementId: string, siteCode: string, status = 'active') => ({
  agreementId,
  siteCode,
  status,
  startDate: '2026-04-01',
  rates: [],
  terms: {},
});
const parties = [
  {
    _id: 'p1',
    code: 'MEHT',
    name: 'Mehta Builders',
    contact: { person: 'Rakesh' },
    sites: [
      { code: 'S1', address: 'Plot 12' },
      { code: 'S2', address: 'Plot 40' },
    ],
    agreements: [agreement('AG-1', 'S1'), agreement('AG-2', 'S2'), agreement('AG-0', 'S1', 'x')],
  },
  {
    _id: 'p2',
    code: 'OMCO',
    name: 'Om Constructions',
    contact: { person: 'Dev' },
    sites: [{ code: 'T1', address: 'Sector 9' }],
    agreements: [agreement('AG-9', 'T1')],
  },
] as unknown as Party[];

const inventory = [
  { _id: 'i1', code: 'PIPE', name: 'Steel Pipe', unit: 'pcs' },
  { _id: 'i2', code: 'CLMP', name: 'Clamp', unit: 'pcs' },
].map(i => ({ ...i, totalQuantity: 100, quantityHistory: [] })) as unknown as Inventory[];

function setup(initial?: ChallanTransfer) {
  server.use(
    http.get(apiUrl('/businesses/biz-1/challans/items-with-party/p1'), ({ request }) =>
      ok(
        new URL(request.url).searchParams.get('agreementId') === 'AG-1'
          ? [{ itemId: 'i1', itemName: 'Steel Pipe', quantity: 60 }]
          : []
      )
    ),
    http.get(apiUrl('/businesses/biz-1/employees/transporters'), () =>
      ok([{ _id: 't1', name: 'Ramesh', details: { vehicleNumber: 'MH12AB1234' } }])
    ),
    http.get(apiUrl('/businesses/biz-1/year-close/site'), () => ok({ closedThrough: null }))
  );
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const view = renderWithProviders(
    <>
      <TransferForm
        businessId="biz-1"
        parties={parties}
        inventoryItems={inventory}
        initial={initial}
        onSubmit={onSubmit}
        formId="transfer-form"
      />
      <button type="submit" form="transfer-form">
        Save
      </button>
    </>,
    { preloadedState: signedIn() }
  );
  return { ...view, onSubmit };
}
type User = ReturnType<typeof setup>['user'];

const group = (name: string) => screen.getByRole('group', { name });
const save = (user: User) => user.click(screen.getByRole('button', { name: 'Save' }));

async function pickSite(user: User, side: 'From' | 'To', query: string, agreementId: string) {
  await user.type(within(group(side)).getByRole('combobox', { name: /party/i }), query);
  await user.click(await screen.findByRole('option', { name: new RegExp(query, 'i') }));
  await user.selectOptions(within(group(side)).getByLabelText(/^site/i), agreementId);
}
async function pickItem(user: User, quantity: string) {
  await user.type(screen.getByRole('combobox', { name: 'Item 1' }), 'PIPE');
  await user.click(await screen.findByRole('option', { name: /Steel Pipe/ }));
  fireEvent.change(screen.getByLabelText('Item 1 quantity'), { target: { value: quantity } });
}

describe('TransferForm: new', () => {
  it('sends the exact payload; the receiving site pays by default', async () => {
    const { user, onSubmit } = setup();
    await pickSite(user, 'From', 'MEHT', 'AG-1');
    await pickSite(user, 'To', 'OMCO', 'AG-9');
    fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: '2026-06-10' } });
    await pickItem(user, '40');
    expect(screen.getByRole('radio', { name: 'Receiving site' })).toBeChecked();
    expect(
      screen.getByText(/Sending site pays to 9 Jun.*receiving site pays from 10 Jun/)
    ).toBeInTheDocument();
    await save(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit).toHaveBeenCalledWith({
      from: { partyId: 'p1', agreementId: 'AG-1' },
      to: { partyId: 'p2', agreementId: 'AG-9' },
      date: '2026-06-10',
      items: [{ itemId: 'i1', itemName: 'Steel Pipe', quantity: 40 }],
      rentDay: 'receiving',
      chargeTo: 'receiving',
    });
  });

  it('asks who pays the charges only once there is one, and sends the details', async () => {
    const { user, onSubmit } = setup();
    await pickSite(user, 'From', 'MEHT', 'AG-1');
    await pickSite(user, 'To', 'MEHT', 'AG-2');
    await pickItem(user, '10');
    await user.click(screen.getByRole('radio', { name: 'Both' }));
    expect(screen.getByText(/Both sites pay for/)).toBeInTheDocument();

    expect(screen.queryByRole('radiogroup', { name: 'Charge to' })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Cartage'), '900');
    const chargeTo = await screen.findByRole('radiogroup', { name: 'Charge to' });
    await user.click(within(chargeTo).getByRole('radio', { name: 'Sending site' }));
    fireEvent.change(screen.getByLabelText('Transporter'), { target: { value: 'Ramesh' } });
    expect(screen.getByLabelText('Vehicle number')).toHaveValue('MH12AB1234');
    expect(screen.getByText('Prints on both challans')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Notes'), 'By road');
    await save(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      rentDay: 'both',
      chargeTo: 'sending',
      cartageCharge: 900,
      transporterName: 'Ramesh',
      vehicleNumber: 'MH12AB1234',
      notes: 'By road',
    });
  });

  it('never offers the From site again under To', async () => {
    const { user } = setup();
    await pickSite(user, 'From', 'MEHT', 'AG-1');
    await pickSite(user, 'To', 'MEHT', 'AG-2');
    const options = () =>
      within(within(group('To')).getByLabelText(/^site/i))
        .getAllByRole('option')
        .map(o => o.getAttribute('value'));
    expect(options()).toEqual(['', 'AG-2']);
    // Taking To's site under From clears it under To
    await user.selectOptions(within(group('From')).getByLabelText(/^site/i), 'AG-2');
    expect(options()).toEqual(['', 'AG-1']);
    expect(within(group('To')).getByLabelText(/^site/i)).toHaveValue('');
  });

  it('shows what the site holds and flags asking for more', async () => {
    const { user } = setup();
    await pickSite(user, 'From', 'MEHT', 'AG-1');
    await pickItem(user, '60');
    expect(await screen.findByText('60 at this site')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Item 1 quantity'), { target: { value: '61' } });
    expect(await screen.findByText('Only 60 at this site')).toBeInTheDocument();
  });

  it('says what is missing', async () => {
    const { user, onSubmit } = setup();
    await save(user);
    expect((await screen.findAllByText('Select a party')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Pick an item').length).toBeGreaterThan(0);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a date in a closed year of either site', async () => {
    const { user, onSubmit } = setup();
    server.use(
      http.get(apiUrl('/businesses/biz-1/year-close/site'), ({ request }) =>
        ok(
          new URL(request.url).searchParams.get('partyId') === 'p2'
            ? {
                closedThrough: {
                  fy: '2025-26',
                  date: '2026-03-31T00:00:00.000Z',
                  lockedThrough: '2026-03-31T00:00:00.000Z',
                },
              }
            : { closedThrough: null }
        )
      )
    );
    await pickSite(user, 'From', 'MEHT', 'AG-1');
    await pickSite(user, 'To', 'OMCO', 'AG-9');
    await pickItem(user, '5');
    fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: '2026-03-10' } });
    expect(await screen.findByText(/2025-26/)).toBeInTheDocument();
    await save(user);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('TransferForm: edit', () => {
  const half = (over: object) => ({
    partyId: 'p1',
    agreementId: 'AG-1',
    date: '2026-06-10T00:00:00.000Z',
    items: [{ itemId: 'i1', itemName: 'Steel Pipe', quantity: 40 }],
    status: 'confirmed',
    notes: 'Old',
    ...over,
  });
  const transfer = {
    id: 't1',
    rentDay: 'sending',
    chargeTo: 'sending',
    status: 'confirmed',
    from: half({ cartageCharge: 500 }),
    to: half({ partyId: 'p2', agreementId: 'AG-9', cartageCharge: 0 }),
  } as unknown as ChallanTransfer;

  it('is filled in, keeps the sites, and sends no from or to', async () => {
    const { user, onSubmit } = setup(transfer);
    expect(screen.queryByRole('group', { name: 'From' })).not.toBeInTheDocument();
    expect(screen.getByText('Mehta Builders · S1')).toBeInTheDocument();
    expect(screen.getByText('Om Constructions · T1')).toBeInTheDocument();
    expect(screen.getByLabelText('Cartage')).toHaveValue(500);
    // 60 left there + the 40 already moved
    expect(await screen.findByText('100 at this site')).toBeInTheDocument();

    await user.click(screen.getAllByRole('radio', { name: 'Receiving site' })[0]);
    await user.clear(screen.getByLabelText('Cartage'));
    await user.clear(screen.getByLabelText('Notes'));
    await save(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit).toHaveBeenCalledWith({
      date: '2026-06-10',
      items: [{ itemId: 'i1', itemName: 'Steel Pipe', quantity: 40 }],
      rentDay: 'receiving',
      chargeTo: 'sending',
      transporterName: '',
      vehicleNumber: '',
      notes: '',
      cartageCharge: 0,
      loadingCharge: 0,
      unloadingCharge: 0,
    });
  });
});

describe('the form in the yard (staff)', () => {
  it('asks for no charges', async () => {
    actAs('staff');
    const { user } = setup();
    const more = screen.queryByRole('button', { name: /more details/i });
    if (more) await user.click(more);
    expect(await screen.findByLabelText('Vehicle number')).toBeInTheDocument();
    expect(screen.queryByLabelText('Cartage')).not.toBeInTheDocument();
    expect(screen.queryByText('Charge to')).not.toBeInTheDocument();
  });
});
