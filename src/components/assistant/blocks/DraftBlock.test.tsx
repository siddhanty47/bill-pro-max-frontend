import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AssistantDraftBlock } from '../../../types';
import { DraftBlock } from '.';

const createDraft: AssistantDraftBlock = {
  type: 'draft',
  form: 'challan',
  toolName: 'create_challan',
  toolCallId: 'c1',
  values: {
    type: 'delivery',
    partyId: 'p1',
    partyName: 'Mehta Builders',
    agreementId: 'AG-A',
    date: '2026-04-07',
    items: [
      { itemId: 'i1', itemName: 'Prop 2x2', quantity: 2 },
      { itemId: 'i2', itemName: 'Plate 3x2', quantity: 5 },
    ],
    transporterName: 'Ravi',
    notes: 'Gate 2',
  },
};

const itemsDraft: AssistantDraftBlock = {
  type: 'draft',
  form: 'challanItems',
  toolName: 'update_challan_items',
  toolCallId: 'u1',
  values: {
    challanId: 'ch1',
    challanNumber: 'DC/0007',
    items: [{ itemId: 'i1', itemName: 'Prop 2x2', quantity: 9 }],
  },
};

const setup = (block: AssistantDraftBlock) => {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  render(<DraftBlock block={block} onSave={onSave} onCancel={onCancel} disabled={false} />);
  return { onSave, onCancel, user: userEvent.setup() };
};

describe('DraftBlock', () => {
  it('a challan draft shows the party read-only and saves the edited values', async () => {
    const { onSave, user } = setup(createDraft);

    expect(screen.getByText('Delivery challan')).toBeInTheDocument();
    expect(screen.getByText('Mehta Builders')).toBeInTheDocument();
    const qty = screen.getByLabelText('Quantity of Prop 2x2');
    await user.clear(qty);
    await user.type(qty, '12');
    await user.click(screen.getByRole('button', { name: 'Remove Plate 3x2' }));
    await user.clear(screen.getByLabelText('Transporter'));
    await user.type(screen.getByLabelText('Vehicle'), 'MH12AB1234');
    await user.type(screen.getByLabelText('Reason'), 'Late entry');
    await user.click(screen.getByRole('button', { name: 'Save challan' }));

    expect(onSave).toHaveBeenCalledWith({
      type: 'delivery',
      partyId: 'p1',
      partyName: 'Mehta Builders',
      agreementId: 'AG-A',
      date: '2026-04-07',
      items: [{ itemId: 'i1', itemName: 'Prop 2x2', quantity: 12 }],
      vehicleNumber: 'MH12AB1234',
      notes: 'Gate 2',
      reason: 'Late entry',
    });
  });

  it('refuses a quantity below one and keeps the last line', async () => {
    const { onSave, user } = setup(itemsDraft);

    expect(screen.getByText('Edit challan items')).toBeInTheDocument();
    expect(screen.getByText('DC/0007')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Prop 2x2' })).toBeDisabled();
    await user.clear(screen.getByLabelText('Quantity of Prop 2x2'));
    await user.type(screen.getByLabelText('Quantity of Prop 2x2'), '0');
    await user.click(screen.getByRole('button', { name: 'Save items' }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a whole number of 1 or more')).toBeInTheDocument();
  });

  it('saves an items draft without a reason key when none is typed', async () => {
    const { onSave, user } = setup(itemsDraft);

    await user.click(screen.getByRole('button', { name: 'Save items' }));

    expect(onSave).toHaveBeenCalledWith({
      challanId: 'ch1',
      challanNumber: 'DC/0007',
      items: [{ itemId: 'i1', itemName: 'Prop 2x2', quantity: 9 }],
    });
  });

  it('Cancel declines, and an answered draft collapses to its title and outcome', async () => {
    const { onCancel, user } = setup(itemsDraft);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();

    render(
      <DraftBlock
        block={createDraft}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        disabled={false}
        outcome="confirmed"
      />
    );
    expect(screen.getAllByText('Delivery challan')).toHaveLength(1);
    expect(screen.getByText('Confirmed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save challan' })).not.toBeInTheDocument();
  });

  it('a return challan draft asks for a date', async () => {
    const { onSave, user } = setup({
      ...createDraft,
      values: { ...createDraft.values, type: 'return', date: '' },
    });

    expect(screen.getByText('Return challan')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save challan' }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Pick a date')).toBeInTheDocument();
  });

  const billDraft: AssistantDraftBlock = {
    type: 'draft',
    form: 'bill',
    toolName: 'generate_bill',
    toolCallId: 'g1',
    values: {
      partyId: 'p1',
      partyName: 'Mehta Builders',
      agreementId: 'AG-A',
      periodStart: '2026-09-01',
      periodEnd: '2026-09-30',
      billDate: '2026-09-30',
    },
  };

  it('a bill draft edits the period, discount and notes and saves them', async () => {
    const { onSave, user } = setup(billDraft);

    expect(screen.getByText('New bill')).toBeInTheDocument();
    expect(screen.getByText('Mehta Builders · AG-A')).toBeInTheDocument();
    await user.clear(screen.getByLabelText(/^To/));
    await user.type(screen.getByLabelText(/^To/), '2026-09-15');
    await user.type(screen.getByLabelText('Discount %'), '5');
    await user.type(screen.getByLabelText('Notes'), 'Half month');
    await user.click(screen.getByRole('button', { name: 'Generate bill' }));

    expect(onSave).toHaveBeenCalledWith({
      partyId: 'p1',
      partyName: 'Mehta Builders',
      agreementId: 'AG-A',
      periodStart: '2026-09-01',
      periodEnd: '2026-09-15',
      billDate: '2026-09-30',
      discountRate: 5,
      notes: 'Half month',
    });
  });

  it('a bill draft refuses a period that ends before it starts and a bad discount', async () => {
    const { onSave, user } = setup(billDraft);

    await user.clear(screen.getByLabelText(/^To/));
    await user.type(screen.getByLabelText(/^To/), '2026-08-15');
    await user.type(screen.getByLabelText('Discount %'), '120');
    await user.click(screen.getByRole('button', { name: 'Generate bill' }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('End on or after the start')).toBeInTheDocument();
    expect(screen.getByText('Enter 0 to 100')).toBeInTheDocument();
  });

  it('an answered bill draft collapses to its outcome', () => {
    render(
      <DraftBlock
        block={billDraft}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        disabled={false}
        outcome="cancelled"
      />
    );
    expect(screen.getByText('New bill')).toBeInTheDocument();
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
  });
});
