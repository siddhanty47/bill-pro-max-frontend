import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AssistantDraftBlock } from '../../../types';
import { DraftBlock } from '.';

const draft = (form: AssistantDraftBlock['form'], values: Record<string, unknown>) =>
  ({ type: 'draft', form, toolName: 't', toolCallId: 'c1', values }) as AssistantDraftBlock;

const setup = (block: AssistantDraftBlock) => {
  const onSave = vi.fn();
  render(<DraftBlock block={block} onSave={onSave} onCancel={vi.fn()} disabled={false} />);
  return { onSave, user: userEvent.setup() };
};

describe('party drafts', () => {
  const party = draft('party', {
    partyId: 'p1',
    code: 'MEHTA',
    name: 'Mehta Builders',
    contactPerson: 'Ravi',
    phone: '9000000001',
    email: 'ravi@example.com',
  });

  it('an edit-party form saves the edited contact', async () => {
    const { onSave, user } = setup(party);

    expect(screen.getByText('Edit party')).toBeInTheDocument();
    expect(screen.getByText('MEHTA')).toBeInTheDocument();
    await user.clear(screen.getByLabelText(/^Phone/));
    await user.type(screen.getByLabelText(/^Phone/), '9111111111');
    await user.type(screen.getByLabelText('GSTIN'), '27ABCDE1234F1Z5');
    await user.click(screen.getByRole('button', { name: 'Save party' }));

    expect(onSave).toHaveBeenCalledWith({
      partyId: 'p1',
      code: 'MEHTA',
      name: 'Mehta Builders',
      contactPerson: 'Ravi',
      phone: '9111111111',
      email: 'ravi@example.com',
      gstin: '27ABCDE1234F1Z5',
    });
  });

  it('an edit-party form needs a name and a valid email', async () => {
    const { onSave, user } = setup(party);

    await user.clear(screen.getByLabelText(/^Name/));
    await user.clear(screen.getByLabelText('Email'));
    await user.type(screen.getByLabelText('Email'), 'not-an-email');
    await user.click(screen.getByRole('button', { name: 'Save party' }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a name')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email')).toBeInTheDocument();
  });

  it('a new-site form saves the address and an optional state code', async () => {
    const { onSave, user } = setup(
      draft('site', { partyId: 'p1', partyName: 'Mehta Builders', address: 'Plot 9' })
    );

    expect(screen.getByText('New site')).toBeInTheDocument();
    await user.type(screen.getByLabelText('State code'), '2');
    await user.click(screen.getByRole('button', { name: 'Add site' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Enter 2 digits')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('State code'));
    await user.type(screen.getByLabelText('State code'), '27');
    await user.click(screen.getByRole('button', { name: 'Add site' }));
    expect(onSave).toHaveBeenCalledWith({
      partyId: 'p1',
      partyName: 'Mehta Builders',
      address: 'Plot 9',
      stateCode: '27',
    });
  });

  it('a rates form shows the current rate and saves the new ones and the reason', async () => {
    const { onSave, user } = setup(
      draft('agreementRates', {
        agreementId: 'AG-A',
        partyName: 'Mehta Builders',
        siteCode: 'A',
        effectiveDate: '2026-09-01',
        rates: [
          { itemId: 'i1', itemName: 'Prop 2x2', currentRate: 2, ratePerDay: 3 },
          { itemId: 'i2', itemName: 'Plate 3x2', currentRate: 1, ratePerDay: 1.5 },
        ],
        confirmNegative: true,
      })
    );

    expect(screen.getByText('Change rates')).toBeInTheDocument();
    expect(screen.getByText('Mehta Builders · AG-A')).toBeInTheDocument();
    expect(screen.getByText('Now ₹2 a day')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('New rate for Prop 2x2'));
    await user.type(screen.getByLabelText('New rate for Prop 2x2'), '-1');
    await user.click(screen.getByRole('button', { name: 'Save rates' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Enter 0 or more')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('New rate for Prop 2x2'));
    await user.type(screen.getByLabelText('New rate for Prop 2x2'), '2.5');
    await user.click(screen.getByRole('button', { name: 'Remove Plate 3x2' }));
    await user.type(screen.getByLabelText('Reason'), 'New rate card');
    await user.click(screen.getByRole('button', { name: 'Save rates' }));

    expect(onSave).toHaveBeenCalledWith({
      agreementId: 'AG-A',
      partyName: 'Mehta Builders',
      siteCode: 'A',
      effectiveDate: '2026-09-01',
      rates: [{ itemId: 'i1', itemName: 'Prop 2x2', currentRate: 2, ratePerDay: 2.5 }],
      confirmNegative: true,
      reason: 'New rate card',
    });
  });

  it('answered party drafts collapse to their titles', () => {
    render(
      <DraftBlock
        block={draft('site', { partyName: 'X', address: 'Y' })}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        disabled={false}
        outcome="confirmed"
      />
    );
    expect(screen.getByText('New site')).toBeInTheDocument();
    expect(screen.getByText('Confirmed')).toBeInTheDocument();
  });
});
