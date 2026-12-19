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

describe('stock and payment drafts', () => {
  it('a new-item form needs a code and a whole quantity, then saves numbers', async () => {
    const { onSave, user } = setup(
      draft('inventoryItem', {
        code: 'JACK',
        name: 'Base jack',
        category: 'Jacks',
        totalQuantity: 40,
        unit: 'pcs',
      })
    );

    expect(screen.getByText('New item')).toBeInTheDocument();
    await user.clear(screen.getByLabelText(/^Code/));
    await user.clear(screen.getByLabelText(/^Quantity/));
    await user.type(screen.getByLabelText(/^Quantity/), '2.5');
    await user.click(screen.getByRole('button', { name: 'Save item' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a code')).toBeInTheDocument();
    expect(screen.getByText('Enter a whole number of 0 or more')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Code/), 'BJ');
    await user.clear(screen.getByLabelText(/^Quantity/));
    await user.type(screen.getByLabelText(/^Quantity/), '50');
    await user.type(screen.getByLabelText('Rate/day'), '1.5');
    await user.click(screen.getByRole('button', { name: 'Save item' }));

    expect(onSave).toHaveBeenCalledWith({
      code: 'BJ',
      name: 'Base jack',
      category: 'Jacks',
      totalQuantity: 50,
      unit: 'pcs',
      defaultRatePerDay: 1.5,
    });
  });

  it('an edit-item form has no quantity and keeps the item id', async () => {
    const { onSave, user } = setup(
      draft('inventoryItem', {
        itemId: 'i1',
        code: 'PROP',
        name: 'Prop 2x2',
        category: 'Props',
        unit: 'pcs',
        defaultRatePerDay: 3,
        damageRate: 0,
      })
    );

    expect(screen.getByText('Edit item')).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Quantity/)).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('Rate/day'));
    await user.type(screen.getByLabelText('Rate/day'), '4');
    await user.click(screen.getByRole('button', { name: 'Save item' }));

    expect(onSave).toHaveBeenCalledWith({
      itemId: 'i1',
      code: 'PROP',
      name: 'Prop 2x2',
      category: 'Props',
      unit: 'pcs',
      defaultRatePerDay: 4,
      damageRate: 0,
    });
  });

  it('an item form checks the HSN and can clear one the item had', async () => {
    const { onSave, user } = setup(
      draft('inventoryItem', {
        itemId: 'i1',
        code: 'PROP',
        name: 'Prop',
        category: 'Props',
        unit: 'pcs',
        hsnCode: '7308',
      })
    );
    const hsn = screen.getByLabelText(/^HSN code/);
    expect(hsn).toHaveValue('7308');
    await user.type(hsn, '4');
    await user.click(screen.getByRole('button', { name: 'Save item' }));
    expect(screen.getByText('HSN is 4, 6 or 8 digits')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    await user.clear(hsn);
    await user.click(screen.getByRole('button', { name: 'Save item' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ itemId: 'i1', hsnCode: '' }));
  });

  it('keeps a request to clear the HSN that the assistant already filled in', async () => {
    const { onSave, user } = setup(
      draft('inventoryItem', {
        itemId: 'i1',
        code: 'PROP',
        name: 'Prop',
        category: 'Props',
        unit: 'pcs',
        hsnCode: '',
      })
    );
    await user.click(screen.getByRole('button', { name: 'Save item' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ hsnCode: '' }));
  });

  it('a payment form names the party and bill and saves amount, method and reference', async () => {
    const { onSave, user } = setup(
      draft('payment', {
        partyId: 'p1',
        partyName: 'Mehta Builders',
        billId: 'b1',
        billNumber: 'B-77',
        amount: 400,
        method: 'upi',
        type: 'receivable',
        date: '2026-06-02',
      })
    );

    expect(screen.getByText('Record payment')).toBeInTheDocument();
    expect(screen.getByText('Mehta Builders · B-77')).toBeInTheDocument();
    await user.clear(screen.getByLabelText(/^Amount/));
    await user.type(screen.getByLabelText(/^Amount/), '0');
    await user.click(screen.getByRole('button', { name: 'Save payment' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Enter an amount above 0')).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/^Amount/));
    await user.type(screen.getByLabelText(/^Amount/), '450');
    await user.selectOptions(screen.getByLabelText(/^Method/), 'cheque');
    await user.type(screen.getByLabelText('Reference'), 'CHQ 1123');
    await user.click(screen.getByRole('button', { name: 'Save payment' }));

    expect(onSave).toHaveBeenCalledWith({
      partyId: 'p1',
      partyName: 'Mehta Builders',
      billId: 'b1',
      billNumber: 'B-77',
      amount: 450,
      method: 'cheque',
      type: 'receivable',
      date: '2026-06-02',
      reference: 'CHQ 1123',
    });
  });

  it('switching a payment to paid out drops its bill link', async () => {
    const { onSave, user } = setup(
      draft('payment', {
        partyId: 'p1',
        partyName: 'Mehta Builders',
        billId: 'b1',
        billNumber: 'B-77',
        amount: 400,
        method: 'cash',
        type: 'receivable',
        date: '2026-06-02',
      })
    );

    await user.selectOptions(screen.getByLabelText(/^Type/), 'payable');
    expect(screen.getByText('Mehta Builders')).toBeInTheDocument();
    expect(screen.queryByText(/B-77/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save payment' }));

    expect(onSave).toHaveBeenCalledWith({
      partyId: 'p1',
      partyName: 'Mehta Builders',
      amount: 400,
      method: 'cash',
      type: 'payable',
      date: '2026-06-02',
    });
  });

  it('an answered payment draft collapses to its title', () => {
    render(
      <DraftBlock
        block={draft('payment', { partyName: 'Mehta Builders', amount: 10, type: 'payable' })}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        disabled={false}
        outcome="confirmed"
      />
    );
    expect(screen.getByText('Record payment')).toBeInTheDocument();
    expect(screen.getByText('Confirmed')).toBeInTheDocument();
  });
});
