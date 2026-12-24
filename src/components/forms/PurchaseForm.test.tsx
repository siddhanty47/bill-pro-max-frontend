import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { PurchaseForm } from './PurchaseForm';
import { renderWithProviders, signedIn } from '../../test/render';
import { todayIso } from '../../reports/params';
import type { Business, Inventory, Party, Purchase } from '../../types';
import { formatDay } from '../ui/date/calendar';

const party = (id: string, name: string, roles: string[], stateCode?: string) => ({
  _id: id,
  code: name.slice(0, 4).toUpperCase(),
  name,
  roles,
  contact: { person: 'x', stateCode },
  sites: [],
  agreements: [],
});
const parties = [
  party('c1', 'Alpha Client', ['client'], '09'),
  party('s1', 'Azad Steel', ['supplier'], '09'),
  party('s2', 'Delhi Steel', ['supplier'], '07'),
] as unknown as Party[];
const items = [
  { _id: 'i1', code: 'JACK', name: 'Base jack' },
  { _id: 'i2', code: 'UJAC', name: 'U jack' },
] as unknown as Inventory[];
const business = { _id: 'biz-1', stateCode: '09' } as Business;

const saved: Purchase = {
  _id: 'pu1',
  businessId: 'biz-1',
  supplierPartyId: 's1',
  supplierName: 'Azad Steel',
  date: '2026-04-17T00:00:00.000Z',
  fy: '2026-27',
  items: [{ itemId: 'gone', itemName: 'Old pipe', quantity: 4, costPerUnit: 50, totalCost: 200 }],
  otherCharges: 10,
  gstRate: 18,
  taxMode: 'inter',
  cgst: 0,
  sgst: 0,
  igst: 37.8,
  roundOff: 0.2,
  totalCost: 248,
  addToStock: false,
  invoiceNumber: '9',
  notes: 'late',
  createdAt: '',
  updatedAt: '',
};

function setup(props: Partial<Parameters<typeof PurchaseForm>[0]> = {}) {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const view = renderWithProviders(
    <>
      <PurchaseForm
        parties={parties}
        items={items}
        business={business}
        onSubmit={onSubmit}
        formId="f"
        {...props}
      />
      <button type="submit" form="f">
        Save
      </button>
    </>,
    { preloadedState: signedIn() }
  );
  return { ...view, onSubmit };
}
type User = ReturnType<typeof setup>['user'];
/** A required field's label ends in a star */
const field = (label: string) =>
  screen.getByLabelText((text, el) => text.replace(/\s*\*$/, '') === label && el !== null);
const set = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
const supplierBox = () => screen.getByRole('combobox', { name: /supplier/i });
async function pick(user: User, box: HTMLElement, query: string) {
  await user.clear(box);
  await user.type(box, query);
  await user.click(await screen.findByRole('option', { name: new RegExp(query, 'i') }));
}
const save = (user: User) => user.click(screen.getByRole('button', { name: 'Save' }));
const totals = () => screen.getByRole('group', { name: 'Total' });

async function azadBill(user: User) {
  await pick(user, supplierBox(), 'Azad');
  set('Bill date', '2026-04-17');
  set('Bill no.', '001');
  await pick(user, screen.getByRole('combobox', { name: 'Item 1' }), 'Base');
  set('Item 1 quantity', '200');
  set('Item 1 rate', '231');
  await user.click(screen.getByRole('button', { name: 'Add item' }));
  await pick(user, screen.getByRole('combobox', { name: 'Item 2' }), 'U jack');
  set('Item 2 quantity', '100');
  set('Item 2 rate', '247');
  set('GST %', '18');
}

describe('PurchaseForm', () => {
  it('works out the total and sends only what was typed', async () => {
    const { user, onSubmit } = setup();
    expect(field('Bill date')).toHaveValue(formatDay(todayIso()));
    await azadBill(user);
    const box = within(totals());
    expect(box.getByText('₹70,900')).toBeInTheDocument();
    expect(box.getAllByText('₹6,381')).toHaveLength(2);
    expect(box.getByText('₹83,662')).toBeInTheDocument();
    expect(screen.getByText('₹46,200')).toBeInTheDocument();
    await save(user);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toEqual({
      supplierPartyId: 's1',
      date: '2026-04-17',
      invoiceNumber: '001',
      items: [
        { itemId: 'i1', quantity: 200, costPerUnit: 231 },
        { itemId: 'i2', quantity: 100, costPerUnit: 247 },
      ],
      otherCharges: 0,
      gstRate: 18,
      taxMode: 'intra',
      roundOff: 0,
      addToStock: true,
      notes: '',
    });
  });

  it('lists suppliers before other parties', async () => {
    const { user } = setup();
    await user.click(supplierBox());
    const list = within(await screen.findByRole('listbox'));
    const names = list.getAllByRole('option').map(o => o.textContent);
    expect(names.findIndex(n => n?.includes('Alpha'))).toBe(2);
  });

  it('uses IGST for a supplier in another state, until changed by hand', async () => {
    const { user } = setup();
    await pick(user, supplierBox(), 'Delhi');
    expect(screen.getByLabelText('GST type')).toHaveValue('inter');
    set('Item 1 rate', '100');
    set('GST %', '18');
    expect(within(totals()).getByText('IGST')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('GST type'), 'intra');
    expect(within(totals()).getByText('CGST')).toBeInTheDocument();
    await pick(user, supplierBox(), 'Azad');
    await pick(user, supplierBox(), 'Delhi');
    expect(screen.getByLabelText('GST type')).toHaveValue('intra');
  });

  it('removes rows but never the last one', async () => {
    const { user } = setup();
    expect(screen.getByRole('button', { name: 'Remove item 1' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Add item' }));
    await user.click(screen.getByRole('button', { name: 'Remove item 1' }));
    expect(screen.queryByRole('combobox', { name: 'Item 2' })).not.toBeInTheDocument();
  });

  it('explains what is missing or wrong', async () => {
    const { user, onSubmit } = setup();
    set('Item 1 quantity', '1.5');
    // A future bill date can't even be entered: the box keeps today.
    set('Bill date', '2999-01-01');
    fireEvent.blur(field('Bill date'));
    expect(field('Bill date')).toHaveValue(formatDay(todayIso()));
    set('Round off (₹)', '11');
    await save(user);
    expect(await screen.findAllByText(/Select a supplier/)).not.toHaveLength(0);
    for (const text of [
      /Pick an item/,
      /Whole pieces only/,
      /Enter the rate/,
      /between −10 and 10/,
    ]) {
      expect(screen.getAllByText(text)).not.toHaveLength(0);
    }
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('can leave the stock count alone', async () => {
    const { user, onSubmit } = setup();
    const box = screen.getByRole('checkbox', { name: /Add these pieces to stock/ });
    expect(box).toBeChecked();
    expect(
      screen.getByText('Turn off if these pieces are already in your stock count.')
    ).toBeInTheDocument();
    await azadBill(user);
    await user.click(box);
    await save(user);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].addToStock).toBe(false);
  });

  it('pays now: starts at the total and refuses more', async () => {
    const { user, onSubmit } = setup();
    await azadBill(user);
    await user.click(screen.getByRole('checkbox', { name: 'Paid now' }));
    expect(field('Amount paid (₹)')).toHaveValue(83662);
    set('Amount paid (₹)', '83663');
    await save(user);
    expect(await screen.findAllByText(/More than the total/)).not.toHaveLength(0);
    expect(onSubmit).not.toHaveBeenCalled();
    set('Amount paid (₹)', '40000');
    await user.selectOptions(screen.getByLabelText('Payment method'), 'upi');
    set('Payment reference', 'UTR1');
    await save(user);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].paidNow).toEqual({
      amount: 40000,
      method: 'upi',
      reference: 'UTR1',
    });
  });

  it('keeps the paid amount at the total until it is typed', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('checkbox', { name: 'Paid now' }));
    await azadBill(user);
    await waitFor(() => expect(field('Amount paid (₹)')).toHaveValue(83662));
    set('Amount paid (₹)', '40000');
    set('GST %', '0');
    expect(within(totals()).getAllByText('₹70,900')).toHaveLength(2);
    expect(field('Amount paid (₹)')).toHaveValue(40000);
  });

  it('edits a saved purchase, keeping an item deleted since', async () => {
    const onDirtyChange = vi.fn();
    const { user, onSubmit } = setup({ initial: saved, onDirtyChange });
    expect(screen.getByRole('combobox', { name: 'Item 1' })).toHaveValue('Old pipe');
    expect(screen.getByLabelText('GST type')).toHaveValue('inter');
    expect(screen.queryByRole('checkbox', { name: 'Paid now' })).not.toBeInTheDocument();
    set('Bill no.', '');
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    await save(user);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toEqual({
      supplierPartyId: 's1',
      date: '2026-04-17',
      invoiceNumber: '',
      items: [{ itemId: 'gone', quantity: 4, costPerUnit: 50 }],
      otherCharges: 10,
      gstRate: 18,
      taxMode: 'inter',
      roundOff: 0.2,
      addToStock: false,
      notes: 'late',
    });
  });

  it('starts with the supplier given', async () => {
    setup({ defaultSupplierId: 's2' });
    expect(supplierBox()).toHaveValue('Delhi Steel');
    expect(screen.getByLabelText('GST type')).toHaveValue('inter');
  });
});
