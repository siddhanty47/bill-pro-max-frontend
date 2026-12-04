import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { http } from 'msw';
import { useState } from 'react';
import { PartyScopeFields } from './PartyScopeFields';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { Party, ReportParams } from '../types';

const party = (over: Partial<Party> = {}): Party =>
  ({
    _id: 'p1',
    code: 'MEHT',
    name: 'Mehta Builders',
    sites: [{ code: 'PLOT', address: 'Plot 12' }],
    agreements: [{ agreementId: 'AG-001', siteCode: 'PLOT' }],
    ...over,
  }) as Party;

function mockParties(parties: Party[]) {
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/parties'), () => ok(parties)),
    http.get(apiUrl('/businesses/biz-1/parties/:id'), ({ params }) =>
      ok(parties.find(p => p._id === params.id))
    )
  );
}

function Harness({
  initial,
  lockedPartyId,
  onChange,
}: {
  initial: ReportParams;
  lockedPartyId?: string;
  onChange: (p: ReportParams) => void;
}) {
  const [params, setParams] = useState(initial);
  return (
    <PartyScopeFields
      params={params}
      lockedPartyId={lockedPartyId}
      onChange={next => {
        setParams(next);
        onChange(next);
      }}
    />
  );
}

describe('PartyScopeFields', () => {
  it('PartyScopeFields emits one scope key', async () => {
    mockParties([party()]);
    const onChange = vi.fn();
    const { user } = renderWithProviders(
      <Harness initial={{ partyId: 'p1' }} onChange={onChange} />,
      {
        preloadedState: signedIn(),
      }
    );
    const scope = await screen.findByRole('combobox', { name: 'Site or agreement' });
    await screen.findByRole('option', { name: 'PLOT' });
    await user.selectOptions(scope, 'site:PLOT');
    await user.selectOptions(scope, 'agreement:AG-001');
    expect(onChange).toHaveBeenLastCalledWith({ partyId: 'p1', agreementId: 'AG-001' });
  });

  it('shows only "Whole party" and the default site for a party with no sites', async () => {
    mockParties([party({ sites: [], agreements: [] })]);
    renderWithProviders(<Harness initial={{ partyId: 'p1' }} onChange={vi.fn()} />, {
      preloadedState: signedIn(),
    });
    const scope = await screen.findByRole('combobox', { name: 'Site or agreement' });
    expect(Array.from((scope as HTMLSelectElement).options).map(o => o.textContent)).toEqual([
      'Whole party',
      'Default site (party address)',
    ]);
  });

  it('picks a party and clears its scope', async () => {
    mockParties([party(), party({ _id: 'p2', name: 'Shah Infra', code: 'SHAH' })]);
    const onChange = vi.fn();
    const { user } = renderWithProviders(
      <Harness initial={{ partyId: 'p1', siteCode: 'PLOT' }} onChange={onChange} />,
      { preloadedState: signedIn() }
    );
    const select = await screen.findByRole('combobox', { name: 'Party' });
    await screen.findByRole('option', { name: 'Shah Infra (SHAH)' });
    await user.selectOptions(select, 'p2');
    expect(onChange).toHaveBeenLastCalledWith({ partyId: 'p2' });
  });

  it('hides the party select when the party is locked', async () => {
    mockParties([party()]);
    renderWithProviders(<Harness initial={{}} lockedPartyId="p1" onChange={vi.fn()} />, {
      preloadedState: signedIn(),
    });
    await screen.findByRole('option', { name: 'PLOT' });
    expect(screen.queryByRole('combobox', { name: 'Party' })).not.toBeInTheDocument();
  });

  it('sets the dates', async () => {
    mockParties([party()]);
    const onChange = vi.fn();
    renderWithProviders(<Harness initial={{ partyId: 'p1' }} onChange={onChange} />, {
      preloadedState: signedIn(),
    });
    fireEvent.change(screen.getByLabelText(/^From/), { target: { value: '2026-04-01' } });
    expect(onChange).toHaveBeenLastCalledWith({ partyId: 'p1', from: '2026-04-01' });
  });
});
