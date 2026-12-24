import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { http } from 'msw';
import { useState, type ComponentType } from 'react';
import {
  AsOfFields,
  CartageFields,
  ChallanRegisterFields,
  DepositsHeldFields,
  MaterialOnRentFields,
  RegisterFields,
  RentCheckFields,
  RevenueFields,
  PeriodFields,
  StockSummaryFields,
} from './BusinessReportFields';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { ReportParams } from '../types';
import type { ReportFieldsProps } from './types';

function mockData() {
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/inventory'), () =>
      ok([
        { _id: 'i1', code: 'PR', name: 'Prop', category: 'Props' },
        { _id: 'i2', code: 'PL', name: 'Plate', category: 'Plates' },
        { _id: 'i3', code: 'PX', name: 'Prop XL', category: 'Props' },
      ])
    ),
    http.get(apiUrl('/businesses/biz-1/parties'), () =>
      ok([{ _id: 'p1', code: 'MEHT', name: 'Mehta', sites: [], agreements: [] }])
    ),
    http.get(apiUrl('/businesses/biz-1/parties/p1'), () =>
      ok({ _id: 'p1', code: 'MEHT', name: 'Mehta', sites: [{ code: 'A' }], agreements: [] })
    )
  );
}

function setup(
  Fields: ComponentType<ReportFieldsProps>,
  initial: ReportParams = {},
  lockedPartyId?: string
) {
  mockData();
  const onChange = vi.fn();
  function Harness() {
    const [params, setParams] = useState(initial);
    return (
      <Fields
        params={params}
        lockedPartyId={lockedPartyId}
        onChange={next => {
          onChange(next);
          setParams(next);
        }}
      />
    );
  }
  const utils = renderWithProviders(<Harness />, { preloadedState: signedIn() });
  return { ...utils, onChange };
}

describe('business report fields', () => {
  it('rent check: the party is required, and changing it clears the site', async () => {
    const { onChange } = setup(RentCheckFields, { partyId: 'p1', siteCode: 'A' });
    const party = screen.getByLabelText(/Party/);
    expect(party).toBeRequired();
    expect(within(party).getByRole('option', { name: 'Choose a party' })).toBeInTheDocument();
    expect(screen.getByLabelText(/From/)).toBeRequired();
    await screen.findByRole('option', { name: 'A' });
    fireEvent.change(party, { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({});
  });

  it('deposits held: a checkbox adds and removes all=true', () => {
    const { onChange } = setup(DepositsHeldFields);
    const box = screen.getByRole('checkbox', { name: 'Include sites with nothing held' });
    fireEvent.click(box);
    expect(onChange).toHaveBeenLastCalledWith({ all: 'true' });
    fireEvent.click(box);
    expect(onChange).toHaveBeenLastCalledWith({});
  });

  it('stock summary: categories from the inventory, once each, sorted', async () => {
    const { user, onChange } = setup(StockSummaryFields);
    const select = screen.getByRole('combobox', { name: 'Category' });
    await within(select).findByRole('option', { name: 'Props' });
    expect(
      within(select)
        .getAllByRole('option')
        .map(o => o.textContent)
    ).toEqual(['All categories', 'Plates', 'Props']);
    await user.selectOptions(select, 'Props');
    expect(onChange).toHaveBeenLastCalledWith({ category: 'Props' });
    await user.selectOptions(select, '');
    expect(onChange).toHaveBeenLastCalledWith({});
  });

  it('material on rent: group by, item, party then site; changing party clears site', async () => {
    const { user, onChange } = setup(MaterialOnRentFields, { asOf: '2026-11-30' });
    expect(screen.getByRole('combobox', { name: 'Site' })).toBeDisabled();
    const group = screen.getByRole('combobox', { name: 'Group by' });
    expect(group).toHaveValue('item');
    await user.selectOptions(group, 'party');
    expect(onChange).toHaveBeenLastCalledWith({ asOf: '2026-11-30', groupBy: 'party' });
    await user.selectOptions(group, 'matrix');
    expect(onChange).toHaveBeenLastCalledWith({ asOf: '2026-11-30', groupBy: 'matrix' });

    const items = screen.getByRole('combobox', { name: 'Item' });
    await within(items).findByRole('option', { name: 'Prop (PR)' });
    await user.selectOptions(items, 'i1');
    const party = screen.getByRole('combobox', { name: 'Party' });
    await within(party).findByRole('option', { name: 'Mehta (MEHT)' });
    await user.selectOptions(party, 'p1');
    const site = screen.getByRole('combobox', { name: 'Site' });
    await within(site).findByRole('option', { name: 'A' });
    await user.selectOptions(site, 'A');
    expect(onChange).toHaveBeenLastCalledWith({
      asOf: '2026-11-30',
      groupBy: 'matrix',
      itemId: 'i1',
      partyId: 'p1',
      siteCode: 'A',
    });
    await user.selectOptions(party, '');
    expect(onChange).toHaveBeenLastCalledWith({
      asOf: '2026-11-30',
      groupBy: 'matrix',
      itemId: 'i1',
    });
  });

  it('material on rent locked to a party hides the party picker', () => {
    setup(MaterialOnRentFields, { asOf: '2026-11-30', partyId: 'p1' }, 'p1');
    expect(screen.queryByRole('combobox', { name: 'Party' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Site' })).toBeEnabled();
  });

  it('as of and period fields write their dates', () => {
    const asOf = setup(AsOfFields);
    fireEvent.change(screen.getByLabelText(/^As of/), { target: { value: '2026-11-30' } });
    expect(asOf.onChange).toHaveBeenLastCalledWith({ asOf: '2026-11-30' });
    asOf.unmount();

    const period = setup(PeriodFields, { from: '2026-04-01', to: '2026-11-30' });
    fireEvent.change(screen.getByLabelText(/^To/), { target: { value: '' } });
    fireEvent.blur(screen.getByLabelText(/^To/));
    expect(period.onChange).toHaveBeenLastCalledWith({ from: '2026-04-01' });
  });

  it('register fields: period, party then site, locked party hides the picker', async () => {
    const { user, onChange, unmount } = setup(RegisterFields, {
      from: '2026-04-01',
      to: '2026-11-30',
    });
    const party = screen.getByRole('combobox', { name: 'Party' });
    await within(party).findByRole('option', { name: 'Mehta (MEHT)' });
    await user.selectOptions(party, 'p1');
    const site = screen.getByRole('combobox', { name: 'Site' });
    await within(site).findByRole('option', { name: 'A' });
    await user.selectOptions(site, 'A');
    expect(onChange).toHaveBeenLastCalledWith({
      from: '2026-04-01',
      to: '2026-11-30',
      partyId: 'p1',
      siteCode: 'A',
    });
    unmount();
    setup(RegisterFields, { from: '2026-04-01', to: '2026-11-30', partyId: 'p1' }, 'p1');
    expect(screen.queryByRole('combobox', { name: 'Party' })).not.toBeInTheDocument();
  });

  it('revenue and cartage group by; unknown group falls back to the default', async () => {
    const rev = setup(RevenueFields, { from: '2026-04-01', to: '2026-11-30', groupBy: 'x' });
    expect(screen.getByRole('combobox', { name: 'Group by' })).toHaveValue('month');
    await rev.user.selectOptions(screen.getByRole('combobox', { name: 'Group by' }), 'item');
    expect(rev.onChange).toHaveBeenLastCalledWith(expect.objectContaining({ groupBy: 'item' }));
    rev.unmount();
    const cart = setup(CartageFields, { from: '2026-04-01', to: '2026-11-30' });
    expect(screen.getByRole('combobox', { name: 'Group by' })).toHaveValue('party');
    await cart.user.selectOptions(screen.getByRole('combobox', { name: 'Group by' }), 'vehicle');
    expect(cart.onChange).toHaveBeenLastCalledWith(expect.objectContaining({ groupBy: 'vehicle' }));
  });

  it('challan register type select sets and clears challanType', async () => {
    const { user, onChange } = setup(ChallanRegisterFields, {
      from: '2026-04-01',
      to: '2026-11-30',
    });
    const type = screen.getByRole('combobox', { name: 'Type' });
    await user.selectOptions(type, 'return');
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ challanType: 'return' }));
    await user.selectOptions(type, '');
    expect(onChange.mock.lastCall?.[0]).not.toHaveProperty('challanType');
  });
});
