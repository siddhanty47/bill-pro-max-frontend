import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { BusinessDetailPage } from './BusinessDetailPage';
import { pickChoice } from '../test/pickChoice';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { Business } from '../types';

const BASE = '/businesses/biz-1';

const makeBusiness = (over: Partial<Business> = {}): Business =>
  ({
    _id: 'biz-1',
    name: 'Shree Scaffolding',
    ownerUserId: 'u1',
    address: '12 Market Road',
    phone: '9876543210',
    email: 'hello@shree.test',
    gst: '27ABCDE1234F1Z5',
    stateCode: '27',
    settings: {
      billingCycle: 'monthly',
      currency: 'INR',
      defaultTaxRate: 18,
      defaultSgstRate: 9,
      defaultCgstRate: 9,
      defaultIgstRate: 0,
      defaultPaymentDueDays: 15,
    },
    isActive: true,
    createdAt: '2025-01-05T08:30:00.000Z',
    updatedAt: '2025-02-06T08:30:00.000Z',
    ...over,
  }) as Business;

function useApi(business: Business = makeBusiness()) {
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl(BASE), () => ok(business))
  );
}

function capture() {
  const bodies: unknown[] = [];
  server.use(
    http.patch(apiUrl(BASE), async ({ request }) => {
      bodies.push(await request.json());
      return ok(makeBusiness());
    })
  );
  return bodies;
}

function renderPage(preloadedState = signedIn()) {
  return renderWithProviders(
    <Routes>
      <Route path="/business" element={<BusinessDetailPage />} />
      <Route path="/" element={<div>dashboard</div>} />
    </Routes>,
    { preloadedState, route: '/business' }
  );
}

describe('BusinessDetailPage', () => {
  it('redirects to the dashboard without a business', async () => {
    useApi();
    renderPage(signedIn(''));
    expect(await screen.findByText('dashboard')).toBeInTheDocument();
  });

  it('shows a spinner then the error with a retry', async () => {
    useApi();
    server.use(
      http.get(apiUrl(BASE), () =>
        HttpResponse.json({ success: false, error: { message: 'Business gone' } }, { status: 404 })
      )
    );
    renderPage();
    expect(screen.getByText('Loading business…')).toBeInTheDocument();
    expect(await screen.findByText(/Business gone/)).toBeInTheDocument();
  });

  const sectionOf = (title: string) =>
    screen.getByRole('heading', { name: title }).closest('section')!;

  async function editSection(user: ReturnType<typeof renderPage>['user'], title: string) {
    const sec = await waitFor(() => sectionOf(title));
    await user.click(within(sec).getByRole('button', { name: 'Edit' }));
    return screen.findByRole('dialog');
  }

  it('renders header, one status chip, tabs, summary and record info', async () => {
    useApi();
    renderPage();
    expect(
      await screen.findByRole('heading', { name: 'Shree Scaffolding', level: 1 })
    ).toBeVisible();
    expect(screen.getAllByText('Active')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Back to Dashboard' })).toHaveAttribute('href', '/');
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual(['Overview', 'History']);
    const strip = screen.getByLabelText('Shree Scaffolding summary');
    expect(within(strip).getByText('27ABCDE1234F1Z5')).toBeVisible();
    expect(within(strip).getByText('Monthly')).toBeVisible();
    expect(within(sectionOf('Contact and address')).getByText('9876543210')).toHaveClass('mono');
    const info = sectionOf('Record info');
    expect(within(info).getByText('5 Jan 2025')).toBeVisible();
    expect(within(info).getByText('6 Feb 2025')).toBeVisible();
  });

  it('shows an inactive status and placeholders for missing fields', async () => {
    useApi(makeBusiness({ isActive: false, address: undefined, gst: undefined }));
    renderPage();
    expect(await screen.findByText('Inactive')).toBeVisible();
    expect(screen.getAllByText('Not added').length).toBeGreaterThanOrEqual(2);
  });

  it('each section has its own Edit, and no field edits inline', async () => {
    useApi();
    renderPage();
    for (const title of ['Contact and address', 'Billing settings', 'Documents (PDF)']) {
      const sec = await waitFor(() => sectionOf(title));
      expect(
        within(sec)
          .getAllByRole('button')
          .map(b => b.textContent)
      ).toEqual(['Edit']);
    }
  });

  it('contact: saves only the changed fields', async () => {
    useApi();
    const bodies = capture();
    const { user } = renderPage();
    const dialog = await editSection(user, 'Contact and address');
    expect(dialog).toHaveAccessibleName('Edit contact and address');
    const phone = within(dialog).getByLabelText('Phone');
    expect(phone).toHaveAttribute('inputmode', 'tel');
    await user.clear(phone);
    await user.type(phone, '9000000000');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(bodies).toEqual([{ phone: '9000000000' }]));
    expect(await screen.findByText('Business saved')).toBeInTheDocument();
  });

  it('contact: upper-cases a PAN and refuses a malformed one', async () => {
    useApi();
    const bodies = capture();
    const { user } = renderPage();
    const dialog = await editSection(user, 'Contact and address');
    const pan = within(dialog).getByLabelText(/PAN/);
    await user.type(pan, 'ABC');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      (await within(dialog).findAllByText(/PAN looks like ABCDE1234F/)).length
    ).toBeGreaterThan(0);
    expect(bodies).toEqual([]);
    await user.clear(pan);
    await user.type(pan, 'abcde1234f');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(bodies).toEqual([{ pan: 'ABCDE1234F' }]));
  });

  it('billing: sends only the changed settings (the server merges the rest)', async () => {
    useApi();
    const bodies = capture();
    const { user } = renderPage();
    const dialog = await editSection(user, 'Billing settings');
    const due = within(dialog).getByLabelText('Payment due');
    await user.clear(due);
    await user.type(due, '30');
    await pickChoice(user, 'Billing cycle', 'Weekly', within(dialog));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(bodies).toEqual([{ settings: { defaultPaymentDueDays: 30, billingCycle: 'weekly' } }])
    );
  });

  describe('credit note deadline', () => {
    it('shows the default 30 Nov with the GST helper when unset', async () => {
      useApi();
      renderPage();
      const row = (await screen.findByText('Credit note deadline')).closest('div')!;
      expect(within(row).getByText('30 Nov', { selector: 'dd *, dd' })).toBeVisible();
      expect(
        within(row).getByText(
          "Credit notes are refused after this day following the year's end (GST). Default 30 Nov."
        )
      ).toBeVisible();
    });

    it('saves a valid MM-DD alone', async () => {
      useApi(
        makeBusiness({ settings: { ...makeBusiness().settings, creditNoteDeadline: '09-30' } })
      );
      const bodies = capture();
      const { user } = renderPage();
      const dialog = await editSection(user, 'Billing settings');
      const input = within(dialog).getByLabelText(/Credit note deadline/);
      expect(input).toHaveValue('09-30');
      await user.clear(input);
      await user.type(input, '10-31');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(bodies).toEqual([{ settings: { creditNoteDeadline: '10-31' } }]));
    });

    it.each([
      ['02-29', 'Not a calendar day'],
      ['13-01', 'Use MM-DD, e.g. 11-30'],
      ['30 Nov', 'Use MM-DD, e.g. 11-30'],
    ])('refuses %s without calling the API', async (value, message) => {
      useApi();
      const bodies = capture();
      const { user } = renderPage();
      const dialog = await editSection(user, 'Billing settings');
      const input = within(dialog).getByLabelText(/Credit note deadline/);
      await user.clear(input);
      await user.type(input, value);
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      expect((await within(dialog).findAllByText(new RegExp(message))).length).toBeGreaterThan(0);
      expect(bodies).toEqual([]);
    });
  });

  describe('SAC and default HSN', () => {
    it('shows the defaults for a business that has none saved', async () => {
      useApi();
      renderPage();
      const sac = (await screen.findByText('SAC (rental service)')).closest('div')!;
      expect(within(sac).getByText('995457')).toBeVisible();
      const hsn = screen.getByText('Default HSN (goods)').closest('div')!;
      expect(within(hsn).getByText('730840')).toBeVisible();
    });

    it('prefills both and saves only the one changed', async () => {
      useApi();
      const bodies = capture();
      const { user } = renderPage();
      const dialog = await editSection(user, 'Billing settings');
      const sac = within(dialog).getByLabelText(/^SAC/);
      expect(sac).toHaveValue('995457');
      expect(within(dialog).getByLabelText(/^Default HSN/)).toHaveValue('730840');
      await user.clear(sac);
      await user.type(sac, '997319');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(bodies).toEqual([{ settings: { sacCode: '997319' } }]));
    });

    it.each([
      [/^SAC/, '730840', 'SAC is 6 digits starting with 99'],
      [/^SAC/, '', 'SAC is 6 digits starting with 99'],
      [/^Default HSN/, '12345', 'HSN is 4, 6 or 8 digits'],
      [/^Default HSN/, '', 'HSN is 4, 6 or 8 digits'],
    ])('refuses %s = %j without calling the API', async (label, value, message) => {
      useApi();
      const bodies = capture();
      const { user } = renderPage();
      const dialog = await editSection(user, 'Billing settings');
      const input = within(dialog).getByLabelText(label);
      await user.clear(input);
      if (value) await user.type(input, value);
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      expect((await within(dialog).findAllByText(new RegExp(message))).length).toBeGreaterThan(0);
      expect(bodies).toEqual([]);
    });
  });

  it('documents: saves the signatory as a setting, trimmed', async () => {
    useApi();
    const bodies = capture();
    const { user } = renderPage();
    const dialog = await editSection(user, 'Documents (PDF)');
    await user.type(within(dialog).getByLabelText(/Signatory name/), '  Ramesh Kumar  ');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(bodies).toEqual([{ settings: { signatoryName: 'Ramesh Kumar' } }]));
  });

  it('documents: shows the saved quotation terms on the detail page', async () => {
    useApi(
      makeBusiness({
        settings: { ...makeBusiness().settings, quotationTerms: 'Valid for 30 days' },
      })
    );
    renderPage();
    const sec = await waitFor(() => sectionOf('Documents (PDF)'));
    expect(within(sec).getByText('Quotation terms')).toBeVisible();
    expect(within(sec).getByText('Valid for 30 days')).toBeVisible();
  });

  it('documents: saves quotation terms as a setting, trimmed', async () => {
    useApi();
    const bodies = capture();
    const { user } = renderPage();
    const dialog = await editSection(user, 'Documents (PDF)');
    await user.type(within(dialog).getByLabelText('Quotation terms'), '  Valid for 30 days  ');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(bodies).toEqual([{ settings: { quotationTerms: 'Valid for 30 days' } }])
    );
  });

  it('closing a changed section asks before discarding', async () => {
    useApi();
    const bodies = capture();
    const { user } = renderPage();
    const dialog = await editSection(user, 'Contact and address');
    await user.type(within(dialog).getByLabelText('GST'), 'x');
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Discard changes?' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  it('loads the change history for the business', async () => {
    useApi();
    let url = '';
    server.use(
      http.get(apiUrl('/businesses/biz-1/audit-logs/business/biz-1'), ({ request }) => {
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
    await waitFor(() => expect(url).toContain('/audit-logs/business/biz-1'));
  });
});

describe('BusinessDetailPage: logo', () => {
  const asRole = (role: string) =>
    server.use(
      http.get(apiUrl(`${BASE}/members/me`), () => ok({ role, userId: 'u1', employeeId: null }))
    );

  it('the owner can remove the logo', async () => {
    useApi(makeBusiness({ logo: '/images/a1' }));
    asRole('owner');
    let removed = false;
    server.use(
      http.delete(apiUrl(`${BASE}/logo`), () => {
        removed = true;
        return ok(makeBusiness());
      })
    );
    const { user } = renderPage();
    expect(await screen.findByRole('button', { name: 'Change logo' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(removed).toBe(true));
    expect(await screen.findByText('Your logo was removed')).toBeInTheDocument();
  });

  it('others do not see the section', async () => {
    useApi();
    asRole('manager');
    renderPage();
    expect(await screen.findByText('12 Market Road')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Logo' })).not.toBeInTheDocument();
  });
});

describe('BusinessDetailPage: delete', () => {
  const asRole = (role: string) =>
    server.use(
      http.get(apiUrl(`${BASE}/members/me`), () => ok({ role, userId: 'u1', employeeId: null }))
    );

  async function openDelete() {
    const { user, store } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Delete business' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete business' });
    return { user, store, dialog: within(dialog) };
  }

  it('asks the owner for the name, then deletes and opens the next business', async () => {
    useApi();
    asRole('owner');
    let deleted = 0;
    server.use(
      http.get(apiUrl('/businesses'), () =>
        ok([...(deleted ? [] : [makeBusiness()]), makeBusiness({ _id: 'biz-2', name: 'Other' })])
      ),
      http.delete(apiUrl(BASE), () => {
        deleted++;
        return ok(null);
      })
    );
    const { user, store, dialog } = await openDelete();
    expect(dialog.getByText(/for 30 days/)).toBeInTheDocument();

    await user.type(dialog.getByRole('textbox'), 'Shree');
    await user.click(dialog.getByRole('button', { name: 'Delete business' }));
    expect(dialog.getByText('Type "Shree Scaffolding" to delete it')).toBeInTheDocument();
    expect(deleted).toBe(0);

    await user.type(dialog.getByRole('textbox'), ' scaffolding');
    await user.click(dialog.getByRole('button', { name: 'Delete business' }));
    expect(await screen.findByText('dashboard')).toBeInTheDocument();
    expect(deleted).toBe(1);
    expect(store.getState().auth.currentBusinessId).toBe('biz-2');
  });

  it('shows why a delete failed and stays', async () => {
    useApi();
    asRole('owner');
    server.use(
      http.delete(apiUrl(BASE), () =>
        HttpResponse.json({ success: false, error: { message: 'Not now' } }, { status: 500 })
      )
    );
    const { user, dialog } = await openDelete();
    await user.type(dialog.getByRole('textbox'), 'Shree Scaffolding');
    await user.click(dialog.getByRole('button', { name: 'Delete business' }));
    expect(await dialog.findByText('Not now')).toBeInTheDocument();
  });

  it('is not offered to a manager', async () => {
    useApi();
    asRole('manager');
    renderPage();
    expect(await screen.findByText('12 Market Road')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete business' })).not.toBeInTheDocument();
  });
});
