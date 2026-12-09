import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AssistantDraftBlock } from '../../../types';
import { DraftBlock } from '.';

const draft = (values: Record<string, unknown>) =>
  ({
    type: 'draft',
    form: 'quotation',
    toolName: 't',
    toolCallId: 'c1',
    values,
  }) as AssistantDraftBlock;

const setup = (block: AssistantDraftBlock) => {
  const onSave = vi.fn();
  render(<DraftBlock block={block} onSave={onSave} onCancel={vi.fn()} disabled={false} />);
  return { onSave, user: userEvent.setup() };
};

const base = {
  partyId: 'p1',
  partyName: 'Mehta Builders',
  siteCode: 'A',
  startDate: '2026-12-15',
  billingCycle: 'monthly',
  paymentDueDays: 15,
  rates: [
    { itemId: 'i1', itemName: 'Prop 2x2', ratePerDay: 2 },
    { itemId: 'i2', itemName: 'Plate 3x2', ratePerDay: 1.5, damageRate: 300 },
  ],
};

describe('quotation draft', () => {
  it('a new quote checks rates and saves every line with replaceRates', async () => {
    const { onSave, user } = setup(draft(base));

    expect(screen.getByText('New quotation')).toBeInTheDocument();
    expect(screen.getByText('Mehta Builders · A')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Rate a day for Prop 2x2'));
    await user.type(screen.getByLabelText(/^Security deposit/), '-5');
    await user.click(screen.getByRole('button', { name: 'Save quotation' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getAllByText('Enter 0 or more')).toHaveLength(2);

    await user.type(screen.getByLabelText('Rate a day for Prop 2x2'), '2.5');
    await user.clear(screen.getByLabelText(/^Security deposit/));
    await user.type(screen.getByLabelText(/^Security deposit/), '5000');
    await user.type(screen.getByLabelText('Short rate for Prop 2x2'), '400');
    await user.click(screen.getByRole('button', { name: 'Remove Plate 3x2' }));
    await user.click(screen.getByRole('button', { name: 'Save quotation' }));

    expect(onSave).toHaveBeenCalledWith({
      ...base,
      securityDeposit: 5000,
      rates: [{ itemId: 'i1', itemName: 'Prop 2x2', ratePerDay: 2.5, shortRate: 400 }],
      replaceRates: true,
    });
  });

  it('an edit needs a valid-until date and clears an emptied note', async () => {
    const { onSave, user } = setup(
      draft({
        ...base,
        quotationId: 'q1',
        quotationNumber: 'QT/2026-27/0001',
        validUntil: '2027-01-14',
        notes: 'Old note',
      })
    );

    expect(screen.getByText('Edit quotation')).toBeInTheDocument();
    await user.clear(screen.getByLabelText(/^Valid until/));
    await user.clear(screen.getByLabelText(/^Payment due days/));
    await user.type(screen.getByLabelText(/^Payment due days/), '400');
    await user.click(screen.getByRole('button', { name: 'Save quotation' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Pick a date')).toBeInTheDocument();
    expect(screen.getByText('Enter 0 to 365 days')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Valid until/), '2027-02-28');
    await user.clear(screen.getByLabelText(/^Payment due days/));
    await user.type(screen.getByLabelText(/^Payment due days/), '30');
    await user.selectOptions(screen.getByLabelText(/^Billing/), 'weekly');
    await user.clear(screen.getByLabelText(/^Notes/));
    await user.click(screen.getByRole('button', { name: 'Save quotation' }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        quotationId: 'q1',
        validUntil: '2027-02-28',
        paymentDueDays: 30,
        billingCycle: 'weekly',
        notes: '',
        replaceRates: true,
      })
    );
  });

  it('collapses to its title once answered', () => {
    render(
      <DraftBlock
        block={draft({ ...base, quotationId: 'q1' })}
        outcome="cancelled"
        onSave={vi.fn()}
        onCancel={vi.fn()}
        disabled={false}
      />
    );
    expect(screen.getByText('Edit quotation')).toBeInTheDocument();
  });
});
