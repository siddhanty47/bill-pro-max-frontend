import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { FORM_MODE, errorList, focusFirstError } from './formUx';
import { FormErrorSummary } from '../ui/FormErrorSummary';

const errors = {
  phone: { type: 'min', message: 'Too short' },
  name: { type: 'required', message: 'Enter a name' },
  items: [undefined, { quantity: { type: 'min', message: 'At least 1' } }],
};

describe('formUx', () => {
  it('validates on blur first, then on every change', () => {
    expect(FORM_MODE).toEqual({ mode: 'onTouched', reValidateMode: 'onChange' });
  });

  it('errorList flattens nested errors in object order', () => {
    expect(errorList(errors as never)).toEqual([
      { name: 'phone', message: 'Too short' },
      { name: 'name', message: 'Enter a name' },
      { name: 'items.1.quantity', message: 'At least 1' },
    ]);
  });

  it('errorList follows a given field order, unknown names last', () => {
    expect(errorList(errors as never, ['name', 'phone']).map(e => e.name)).toEqual([
      'name',
      'phone',
      'items.1.quantity',
    ]);
  });

  it('focusFirstError focuses the first errored field by order', () => {
    const setFocus = vi.fn();
    focusFirstError(errors as never, setFocus, ['name', 'phone']);
    expect(setFocus).toHaveBeenCalledWith('name');
  });

  it('focusFirstError does nothing without errors', () => {
    const setFocus = vi.fn();
    focusFirstError({}, setFocus);
    expect(setFocus).not.toHaveBeenCalled();
  });
});

function Harness() {
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors: formErrors, submitCount },
  } = useForm<{ name: string; phone: string }>({ ...FORM_MODE });
  return (
    <form
      onSubmit={handleSubmit(
        () => {},
        e => focusFirstError(e, setFocus)
      )}
    >
      <FormErrorSummary
        errors={formErrors}
        labels={{ name: 'Name', phone: 'Phone' }}
        show={submitCount > 0}
        setFocus={setFocus}
      />
      <input aria-label="Name" {...register('name', { required: 'Enter a name' })} />
      <input aria-label="Phone" {...register('phone', { required: 'Enter a phone' })} />
      <button type="submit">Save</button>
    </form>
  );
}

describe('FormErrorSummary', () => {
  it('after a failed save lists errors, focuses the first, and each line focuses its field', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.queryByText('Fix these before saving:')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Fix these before saving:')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Phone: Enter a phone' }));
    expect(screen.getByLabelText('Phone')).toHaveFocus();
  });

  it('uses the field path when no label is given', () => {
    render(
      <FormErrorSummary
        errors={errors as never}
        labels={{ items: 'Items' }}
        show
        setFocus={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: 'Items: At least 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'phone: Too short' })).toBeInTheDocument();
  });

  it('renders nothing when hidden or without errors', () => {
    const { container, rerender } = render(
      <FormErrorSummary errors={errors as never} labels={{}} show={false} setFocus={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
    rerender(<FormErrorSummary errors={{}} labels={{}} show setFocus={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
