import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { http } from 'msw';
import { useState, type ComponentType } from 'react';
import {
  AsOfFields,
  MaterialOnRentFields,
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
    await user.click(screen.getByRole('radio', { name: 'Party & site' }));
    expect(onChange).toHaveBeenLastCalledWith({ asOf: '2026-11-30', groupBy: 'party' });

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
      groupBy: 'party',
      itemId: 'i1',
      partyId: 'p1',
      siteCode: 'A',
    });
    await user.selectOptions(party, '');
    expect(onChange).toHaveBeenLastCalledWith({
      asOf: '2026-11-30',
      groupBy: 'party',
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
    expect(period.onChange).toHaveBeenLastCalledWith({ from: '2026-04-01' });
  });
});
