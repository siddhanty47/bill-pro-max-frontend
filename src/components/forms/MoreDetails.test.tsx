import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { describe, expect, it } from 'vitest';
import { Field, FormErrorSummary, Input } from '../ui';
import { focusFirstError } from './formUx';
import { MoreDetails } from './MoreDetails';

const ITEMS = [{ label: 'Cost price' }, { label: 'HSN code' }, { label: 'Description' }];
const section = () => screen.getByText('More details').closest('details')!;

describe('MoreDetails', () => {
  it('starts closed, says what is inside, and opens on a press', async () => {
    const user = userEvent.setup();
    render(<MoreDetails items={ITEMS}>x</MoreDetails>);
    expect(section()).not.toHaveAttribute('open');
    expect(screen.getByText('Cost price, HSN code, description')).toBeInTheDocument();
    await user.click(screen.getByText('More details'));
    expect(section()).toHaveAttribute('open');
  });

  it('shows the values once something is filled', () => {
    render(
      <MoreDetails
        label="Extra"
        items={[
          { label: 'Cost price', value: '₹450' },
          { label: 'HSN code', value: '' },
          { label: 'Description', value: 'Painted' },
        ]}
      >
        x
      </MoreDetails>
    );
    expect(screen.getByText('Extra')).toBeInTheDocument();
    expect(screen.getByText('Cost price: ₹450 · Description: Painted')).toBeInTheDocument();
  });

  it('opens and focuses a field with a mistake, on save and from the summary', async () => {
    const user = userEvent.setup();
    function Form() {
      const {
        register,
        handleSubmit,
        setFocus,
        formState: { errors, submitCount },
      } = useForm<{ hsn: string }>();
      return (
        <form
          onSubmit={handleSubmit(
            () => {},
            e => focusFirstError(e, setFocus)
          )}
        >
          <FormErrorSummary
            errors={errors}
            labels={{ hsn: 'HSN code' }}
            show={submitCount > 0}
            setFocus={setFocus}
          />
          <MoreDetails items={ITEMS}>
            <Field label="HSN code">
              <Input {...register('hsn', { required: 'Enter a code' })} />
            </Field>
          </MoreDetails>
          <button>Save</button>
        </form>
      );
    }
    render(<Form />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(section()).toHaveAttribute('open');
    expect(screen.getByLabelText('HSN code')).toHaveFocus();

    await user.click(screen.getByText('More details'));
    expect(section()).not.toHaveAttribute('open');
    await user.click(screen.getByRole('button', { name: 'HSN code: Enter a code' }));
    expect(section()).toHaveAttribute('open');
    expect(screen.getByLabelText('HSN code')).toHaveFocus();
  });
});
