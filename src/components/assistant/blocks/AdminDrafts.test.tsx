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

describe('admin drafts', () => {
  it('a new-employee form needs a vehicle for a transporter and saves numbers', async () => {
    const { onSave, user } = setup(
      draft('employee', { name: 'Raju', type: 'transporter', salaryType: 'monthly' })
    );

    expect(screen.getByText('New employee')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save employee' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Enter the vehicle number')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Vehicle/), 'MH12AB1234');
    await user.type(screen.getByLabelText(/^Monthly salary/), '15000');
    await user.click(screen.getByRole('button', { name: 'Save employee' }));

    expect(onSave).toHaveBeenCalledWith({
      name: 'Raju',
      type: 'transporter',
      salaryType: 'monthly',
      vehicleNumber: 'MH12AB1234',
      monthlySalary: 15000,
    });
  });

  it('an edit-employee form keeps the id and switches to a daily rate', async () => {
    const { onSave, user } = setup(
      draft('employee', {
        employeeId: 'e1',
        name: 'Asha',
        type: 'worker',
        salaryType: 'monthly',
        monthlySalary: 9000,
      })
    );

    expect(screen.getByText('Edit employee')).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Vehicle/)).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/^Salary type/), 'daily');
    await user.type(screen.getByLabelText(/^Daily rate/), '400');
    await user.click(screen.getByRole('button', { name: 'Save employee' }));

    expect(onSave).toHaveBeenCalledWith({
      employeeId: 'e1',
      name: 'Asha',
      type: 'worker',
      salaryType: 'daily',
      dailyRate: 400,
    });
  });

  it('a settings form checks the deadline and saves the edited settings', async () => {
    const { onSave, user } = setup(
      draft('businessSettings', {
        signatoryName: 'R. Mehta',
        creditNoteDeadline: '11-30',
        defaultPaymentDueDays: 15,
      })
    );

    expect(screen.getByText('Business settings')).toBeInTheDocument();
    await user.clear(screen.getByLabelText(/^Credit-note deadline/));
    await user.type(screen.getByLabelText(/^Credit-note deadline/), '02-30');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Use MM-DD, a real day like 11-30')).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/^Credit-note deadline/));
    await user.type(screen.getByLabelText(/^Credit-note deadline/), '12-31');
    await user.type(screen.getByLabelText('Invoice terms'), 'Pay in 15 days');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    expect(onSave).toHaveBeenCalledWith({
      signatoryName: 'R. Mehta',
      creditNoteDeadline: '12-31',
      defaultPaymentDueDays: 15,
      invoiceTerms: 'Pay in 15 days',
    });
  });

  it('a settings form checks the GST codes; an emptied one is left unchanged', async () => {
    const { onSave, user } = setup(
      draft('businessSettings', { sacCode: '997313', defaultHsnCode: '730840' })
    );
    const sac = screen.getByLabelText(/^SAC/);
    const hsn = screen.getByLabelText(/^Default HSN/);
    await user.clear(sac);
    await user.type(sac, '123');
    await user.clear(hsn);
    await user.type(hsn, '12345');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(screen.getByText('SAC is 6 digits starting with 99')).toBeInTheDocument();
    expect(screen.getByText('HSN is 4, 6 or 8 digits')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    await user.clear(sac);
    await user.type(sac, '997319');
    await user.clear(hsn);
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(onSave).toHaveBeenCalledWith({ sacCode: '997319' });
  });

  it('answered admin drafts collapse to their titles', () => {
    render(
      <DraftBlock
        block={draft('employee', { employeeId: 'e1', name: 'Asha', type: 'worker' })}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        disabled={false}
        outcome="confirmed"
      />
    );
    expect(screen.getByText('Edit employee')).toBeInTheDocument();
  });
});
