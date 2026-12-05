import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { QuotationForm } from './QuotationForm';
import { renderWithProviders } from '../../test/render';
import { todayIso } from '../../reports/params';
import { addDaysIso } from '../../utils/quotationTerms';
import type { BusinessSettings, Inventory, Party, Quotation } from '../../types';

const inv = (over: Partial<Inventory>) =>
  ({
    _id: 'i1',
    code: 'CUP2',
    name: 'Cuplock 2m',
    category: 'Scaffolding',
    unit: 'pcs',
    defaultRatePerDay: 5,
    damageRate: 400,
    costPrice: 1450,
    isActive: true,
    ...over,
  }) as Inventory;

const items = [
  inv({}),
  inv({
    _id: 'i2',
    code: 'PROP',
    name: 'Steel prop',
    defaultRatePerDay: 3,
    damageRate: undefined,
    costPrice: undefined,
  }),
  inv({ _id: 'i3', code: 'LAD', name: 'Ladder', category: 'Access', defaultRatePerDay: 2 }),
  inv({ _id: 'i4', code: 'OLD', name: 'Old board', category: 'Access', isActive: false }),
];

const party = (over: Partial<Party>) =>
  ({
    _id: 'p1',
    code: 'MEH',
    name: 'Mehta Builders',
    roles: ['client'],
    contact: { person: 'Ravi', phone: '98200' },
    sites: [
      { code: 'S1', address: 'Plot 12 Andheri East' },
      { code: 'S2', address: 'Tower B Powai' },
    ],
    agreements: [{ agreementId: 'AG-1', siteCode: 'S1', status: 'active' }],
    isActive: true,
    ...over,
  }) as unknown as Party;

const parties = [
  party({}),
  party({ _id: 'p2', code: 'SUP', name: 'Steel Supplier', roles: ['supplier'], agreements: [] }),
];

const settings = (over: Partial<BusinessSettings> = {}) =>
  ({ billingCycle: 'monthly', defaultPaymentDueDays: 15, ...over }) as BusinessSettings;

function setup(props: Partial<React.ComponentProps<typeof QuotationForm>> = {}) {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const onCancel = vi.fn();
  const utils = renderWithProviders(
    <QuotationForm
      mode="create"
      parties={parties}
      inventoryItems={items}
      businessSettings={settings()}
      onSubmit={onSubmit}
      onCancel={onCancel}
      {...props}
    />
  );
  return { ...utils, onSubmit, onCancel };
}

const submitButton = () => screen.getByRole('button', { name: /^(create|save) quotation$/i });
const today = todayIso();
const plus30 = addDaysIso(today, 30);

async function pickParty(user: UserEvent, query = 'MEH', name = /Mehta Builders/) {
  await user.type(screen.getByRole('combobox', { name: /^party/i }), query);
  await user.click(await screen.findByRole('option', { name }));
}

const siteSelect = () => screen.getByRole('combobox', { name: /^site$/i });

const defaultTerms = {
  billingCycle: 'monthly',
  paymentDueDays: 15,
  securityDeposit: 0,
  deliveryCartage: 0,
  returnCartage: 0,
  loadingCharge: 0,
  unloadingCharge: 0,
};

describe('QuotationForm', () => {
  it('submits an existing party and site with category-added rates', async () => {
    const { user, onSubmit } = setup({ businessSettings: settings({ quotationTerms: 'Line A' }) });
    await pickParty(user);
    await user.selectOptions(siteSelect(), 'S2');
    fireEvent.change(screen.getByLabelText(/proposed start/i), { target: { value: '2027-01-10' } });
    const deposit = screen.getByLabelText(/security deposit/i);
    await user.clear(deposit);
    await user.type(deposit, '5000');
    await user.click(screen.getByRole('checkbox', { name: /scaffolding/i }));
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    const [rate, damage, short] = within(rows[0]).getAllByRole('spinbutton');
    expect(damage).toHaveValue(400);
    expect(short).toHaveValue(1450);
    await user.clear(rate);
    await user.type(rate, '6.5');
    await user.type(screen.getByLabelText(/internal notes/i), 'Call Monday');

    await user.click(submitButton());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      partyId: 'p1',
      siteCode: 'S2',
      quoteDate: today,
      validUntil: plus30,
      startDate: '2027-01-10',
      terms: { ...defaultTerms, securityDeposit: 5000 },
      rates: [
        { itemId: 'i1', ratePerDay: 6.5, damageRate: 400, shortRate: 1450 },
        { itemId: 'i2', ratePerDay: 3, damageRate: 0, shortRate: 0 },
      ],
      termsText: 'Line A',
      notes: 'Call Monday',
    });
  });

  it('submits a new party with its site', async () => {
    const { user, onSubmit } = setup();
    await user.click(screen.getByRole('button', { name: /new party/i }));
    expect(screen.queryByRole('combobox', { name: /^party/i })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/^party name/i), 'Shah Infra');
    await user.type(screen.getByLabelText(/contact person/i), 'Amit');
    await user.type(screen.getByLabelText(/^phone/i), '99887');
    await user.type(screen.getByLabelText(/^email/i), 'amit@shah.in');
    await user.type(screen.getByLabelText(/^gstin/i), '27ABCDE1234F1Z5');
    await user.type(screen.getByLabelText(/^office address/i), 'Fort, Mumbai');
    await user.type(screen.getByLabelText(/^site address/i), 'Plot 4 Thane');
    await user.type(screen.getByLabelText(/^state code/i), '27');
    await user.click(screen.getByRole('checkbox', { name: /access/i }));
    await user.click(submitButton());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const body = onSubmit.mock.calls[0][0];
    expect(body.partyId).toBeUndefined();
    expect(body.siteCode).toBeUndefined();
    expect(body.newParty).toEqual({
      name: 'Shah Infra',
      contact: {
        person: 'Amit',
        phone: '99887',
        email: 'amit@shah.in',
        gst: '27ABCDE1234F1Z5',
        address: 'Fort, Mumbai',
        stateCode: '27',
      },
      site: { address: 'Plot 4 Thane', stateCode: '27' },
    });
    // Inactive items are never offered
    expect(body.rates).toEqual([{ itemId: 'i3', ratePerDay: 2, damageRate: 400, shortRate: 1450 }]);
  });

  it('requires the new party fields', async () => {
    const { user, onSubmit } = setup();
    await user.click(screen.getByRole('button', { name: /new party/i }));
    await user.type(screen.getByLabelText(/^state code/i), '7');
    await user.click(submitButton());
    expect(await screen.findAllByText('Party name is required')).not.toHaveLength(0);
    expect(screen.getAllByText('Contact person is required')).not.toHaveLength(0);
    expect(screen.getAllByText('Phone is required')).not.toHaveLength(0);
    expect(screen.getAllByText('Site address is required')).not.toHaveLength(0);
    expect(screen.getAllByText('State code must be 2 digits')).not.toHaveLength(0);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits a new site for an existing party', async () => {
    const { user, onSubmit } = setup();
    await pickParty(user);
    await user.selectOptions(siteSelect(), '__new__');
    await user.type(screen.getByLabelText(/^new site address/i), 'Sector 9 Vashi');
    await user.type(screen.getByLabelText(/^site state code/i), '27');
    await user.click(screen.getByRole('checkbox', { name: /access/i }));
    await user.click(submitButton());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const body = onSubmit.mock.calls[0][0];
    expect(body.partyId).toBe('p1');
    expect(body.siteCode).toBeUndefined();
    expect(body.newSite).toEqual({ address: 'Sector 9 Vashi', stateCode: '27' });
  });

  it('shows the active agreement notice and other open quotes on the site', async () => {
    const openQuotesBySite = vi.fn((_p: string, s: string) =>
      s === 'S1' ? ['QT/2026-27/0003'] : []
    );
    const { user } = setup({ openQuotesBySite });
    await pickParty(user);
    await user.selectOptions(siteSelect(), 'S2');
    expect(screen.queryByText(/active agreement/i)).not.toBeInTheDocument();
    await user.selectOptions(siteSelect(), 'S1');
    expect(
      screen.getByText(
        'This site has an active agreement. Marking this quote active will replace it from the start date.'
      )
    ).toBeInTheDocument();
    expect(screen.getByText(/QT\/2026-27\/0003/)).toBeInTheDocument();
    expect(openQuotesBySite).toHaveBeenCalledWith('p1', 'S1');
  });

  it('only offers client parties', async () => {
    const { user } = setup();
    await user.type(screen.getByRole('combobox', { name: /^party/i }), 'S');
    expect(screen.queryByRole('option', { name: /Steel Supplier/ })).not.toBeInTheDocument();
  });

  it('pre-fills terms from the business setting, also when it loads later', () => {
    const { rerender } = setup({ businessSettings: undefined });
    expect((screen.getByLabelText(/terms and conditions/i) as HTMLTextAreaElement).value).toContain(
      'This quotation is valid until'
    );
    rerender(
      <QuotationForm
        mode="create"
        parties={parties}
        inventoryItems={items}
        businessSettings={settings({ quotationTerms: 'Our own terms' })}
        onSubmit={vi.fn()}
      />
    );
    expect(screen.getByLabelText(/terms and conditions/i)).toHaveValue('Our own terms');
  });

  it('pre-fills the default terms without a baked-in date and keeps user edits', async () => {
    const { user } = setup({ businessSettings: settings({ quotationTerms: '' }) });
    const terms = screen.getByLabelText(/terms and conditions/i) as HTMLTextAreaElement;
    expect(terms.value).toContain('This quotation is valid until the date shown above.');
    expect(terms.value).toContain('within 15 days of invoice');

    // Valid until follows the quote date until the user sets it; the T&C never carry the date
    fireEvent.change(screen.getByLabelText(/^quote date/i), { target: { value: '2027-02-01' } });
    expect(screen.getByLabelText(/^valid until/i)).toHaveValue('2027-03-03');
    expect(terms.value).not.toMatch(/\d{4}/);

    await user.type(terms, ' Extra.');
    fireEvent.change(screen.getByLabelText(/^valid until/i), { target: { value: '2027-04-01' } });
    fireEvent.change(screen.getByLabelText(/^quote date/i), { target: { value: '2027-02-05' } });
    expect(screen.getByLabelText(/^valid until/i)).toHaveValue('2027-04-01');
    expect(terms.value).toContain('valid until the date shown above.');
    expect(terms.value).toMatch(/ Extra\.$/);
  });

  it('refuses a valid-until date before the quote date', async () => {
    const { user, onSubmit } = setup();
    await pickParty(user);
    await user.selectOptions(siteSelect(), 'S2');
    await user.click(screen.getByRole('checkbox', { name: /access/i }));
    fireEvent.change(screen.getByLabelText(/^quote date/i), { target: { value: '2027-02-01' } });
    fireEvent.change(screen.getByLabelText(/^valid until/i), { target: { value: '2027-01-01' } });
    await user.click(submitButton());
    expect(
      (await screen.findAllByText('Valid until cannot be before the quote date')).length
    ).toBeGreaterThan(0);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks for a party, a site and at least one item', async () => {
    const { user, onSubmit } = setup();
    await user.click(submitButton());
    expect((await screen.findAllByText('Select a party')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Add at least one item').length).toBeGreaterThan(0);
    await pickParty(user);
    await user.click(submitButton());
    expect((await screen.findAllByText('Select a site')).length).toBeGreaterThan(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('removes a single item row and unticks a category', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('checkbox', { name: /scaffolding/i }));
    await user.click(screen.getByRole('button', { name: /remove steel prop/i }));
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2);
    // Partly selected: ticking adds the rest back, ticking again clears the category
    const box = screen.getByRole('checkbox', { name: /scaffolding/i }) as HTMLInputElement;
    expect(box.indeterminate).toBe(true);
    await user.click(box);
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(3);
    await user.click(box);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('edits a quotation without the new party option and sends only changes', async () => {
    const initial = {
      _id: 'q1',
      quotationNumber: 'QT/2026-27/0004',
      partyId: 'p1',
      partyCode: 'MEH',
      partyName: 'Mehta Builders',
      siteCode: 'S2',
      quoteDate: '2026-12-01T00:00:00.000Z',
      validUntil: '2026-12-31T00:00:00.000Z',
      startDate: '2027-01-01T00:00:00.000Z',
      terms: { billingCycle: 'weekly', paymentDueDays: 30 },
      rates: [{ itemId: 'i3', ratePerDay: 2, damageRate: 10, shortRate: 20 }],
      termsText: 'Saved terms',
      notes: 'n',
    } as unknown as Quotation;
    const openQuotesBySite = vi.fn(() => ['QT/2026-27/0004', 'QT/2026-27/0007']);
    const { user, onSubmit } = setup({
      mode: 'edit',
      initial,
      openQuotesBySite,
      businessSettings: settings({ quotationTerms: 'Other' }),
    });
    expect(screen.queryByRole('button', { name: /new party/i })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /^party/i })).toHaveValue('MEH');
    expect(siteSelect()).toHaveValue('S2');
    expect(screen.getByLabelText(/^valid until/i)).toHaveValue('2026-12-31');
    expect(screen.getByLabelText(/terms and conditions/i)).toHaveValue('Saved terms');
    // The quote itself is not listed among the other open quotes
    expect(screen.getByText(/QT\/2026-27\/0007/)).toBeInTheDocument();
    expect(screen.queryByText(/QT\/2026-27\/0004/)).not.toBeInTheDocument();

    const rate = within(within(screen.getByRole('table')).getAllByRole('row')[1]).getAllByRole(
      'spinbutton'
    )[0];
    await user.clear(rate);
    await user.type(rate, '2.5');
    await user.click(submitButton());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      rates: [{ itemId: 'i3', ratePerDay: 2.5, damageRate: 10, shortRate: 20 }],
    });
  });

  it('sends party and site together when the site changes on edit', async () => {
    const initial = {
      _id: 'q1',
      quotationNumber: 'QT/2026-27/0004',
      partyId: 'p1',
      partyCode: 'MEH',
      siteCode: 'S2',
      quoteDate: '2026-12-01',
      validUntil: '2026-12-31',
      startDate: '2027-01-01',
      terms: defaultTerms,
      rates: [{ itemId: 'i3', ratePerDay: 2 }],
      termsText: '',
    } as unknown as Quotation;
    const { user, onSubmit } = setup({ mode: 'edit', initial });
    await user.selectOptions(siteSelect(), 'S1');
    await user.click(submitButton());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ partyId: 'p1', siteCode: 'S1' });
  });

  it('renders no actions inside a form dialog and reports dirtiness', async () => {
    const onDirtyChange = vi.fn();
    const { user, onCancel } = setup({ formId: 'qf', onDirtyChange });
    expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/internal notes/i), 'x');
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(true));
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('cancels', async () => {
    const { user, onCancel } = setup();
    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onCancel).toHaveBeenCalled();
  });
});
