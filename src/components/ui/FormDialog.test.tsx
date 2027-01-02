import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { FormDialog, type FormDialogProps } from './FormDialog';
import { Menu, MenuItem } from './Menu';

function renderDialog(props: Partial<FormDialogProps> = {}) {
  const onClose = vi.fn();
  const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
  const utils = render(
    <MemoryRouter>
      <FormDialog
        isOpen
        onClose={onClose}
        title="Edit party"
        formId="party-form"
        submitLabel="Save party"
        {...props}
      >
        <form id="party-form" onSubmit={onSubmit}>
          <input aria-label="Name" />
          <Menu trigger={p => <button {...p}>Pick</button>}>
            <MenuItem>One</MenuItem>
          </Menu>
        </form>
      </FormDialog>
    </MemoryRouter>
  );
  return { ...utils, onClose, onSubmit, user: userEvent.setup() };
}

describe('FormDialog', () => {
  it('Save submits the form by id and has the specific label', async () => {
    const { user, onSubmit } = renderDialog();
    const save = screen.getByRole('button', { name: 'Save party' });
    expect(save).toHaveAttribute('form', 'party-form');
    expect(save).toHaveAttribute('type', 'submit');
    await user.click(save);
    expect(onSubmit).toHaveBeenCalled();
  });

  it('pins the error with the buttons, outside the scrolling form', () => {
    renderDialog({ error: 'Pick the site.' });
    const error = screen.getByText('Pick the site.');
    const save = screen.getByRole('button', { name: 'Save party' });
    expect(save.parentElement).toContainElement(error);
    expect(error.compareDocumentPosition(save)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('closes at once when the form is clean', async () => {
    const { user, onClose } = renderDialog();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      'Cancel',
      async (user: ReturnType<typeof userEvent.setup>) =>
        user.click(screen.getByRole('button', { name: 'Cancel' })),
    ],
    [
      'the close button',
      async (user: ReturnType<typeof userEvent.setup>) =>
        user.click(screen.getByRole('button', { name: 'Close' })),
    ],
    ['Escape', async (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
  ])('asks before discarding changes on %s', async (_, close) => {
    const { user, onClose } = renderDialog({ isDirty: true });
    await close(user);
    expect(onClose).not.toHaveBeenCalled();
    // In a window of its own, over the form that stays as it was
    expect(screen.getByRole('dialog', { name: 'Discard changes?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save party' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByText('Discard changes?')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save party' })).toBeInTheDocument();
    await close(user);
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Escape on the question goes back to the form, with the page still held', async () => {
    const { user, onClose } = renderDialog({ isDirty: true });
    const name = screen.getByLabelText('Name');
    await user.click(name);
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Keep editing' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(name).toHaveFocus();
    expect(screen.queryByText('Discard changes?')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Edit party' })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(document.body).toHaveAttribute('data-modal-open');
    expect(document.body.style.overflow).toBe('hidden');
  });

  it('the form does not take the focus back from a question opened right away', async () => {
    const frames: FrameRequestCallback[] = [];
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => frames.push(cb));
    const { user } = renderDialog({ isDirty: true });
    await user.keyboard('{Escape}');
    frames.forEach(cb => cb(0));
    raf.mockRestore();
    expect(screen.getByRole('button', { name: 'Keep editing' })).toHaveFocus();
  });

  it('Skip leaves the form, asking first when it has changes', async () => {
    const onSkip = vi.fn();
    const clean = renderDialog({ onSkip });
    await clean.user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(onSkip).toHaveBeenCalledTimes(1);
    clean.unmount();

    const { user, onClose } = renderDialog({ onSkip, isDirty: true });
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(onSkip).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onSkip).toHaveBeenCalledTimes(2);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('asks before discarding on a backdrop click', async () => {
    const { user, onClose, container } = renderDialog({ isDirty: true });
    const overlay = container.ownerDocument.querySelector('[class*="overlay"]') as HTMLElement;
    await user.click(overlay);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('Discard changes?')).toBeInTheDocument();
  });

  it('an Escape handled by a menu inside does not prompt', async () => {
    const { user, onClose } = renderDialog({ isDirty: true });
    // The dialog focuses its first field a frame after opening; let that happen first.
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Pick' }));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.queryByText('Discard changes?')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('cannot close while saving, and Save shows it is busy', async () => {
    const { user, onClose } = renderDialog({ isSaving: true });
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Save party/ })).toHaveAttribute('aria-busy', 'true');
  });

  it('shows a server error above the footer', () => {
    renderDialog({ error: 'Phone number is already used' });
    expect(screen.getByRole('alert')).toHaveTextContent('Phone number is already used');
  });

  it('renders nothing when closed', () => {
    renderDialog({ isOpen: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
