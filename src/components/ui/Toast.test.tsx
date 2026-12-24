import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from './Toast';
import { useToast } from './toastContext';
import { readCss } from '../../test/readCss';

function Trigger({ message = 'Party saved' }: { message?: string }) {
  const toast = useToast();
  return <button onClick={() => toast.show(message)}>Save</button>;
}

function Many() {
  const toast = useToast();
  return (
    <button onClick={() => ['One', 'Two', 'Three', 'Four'].forEach(m => toast.show(m, 'info'))}>
      Many
    </button>
  );
}

afterEach(() => vi.useRealTimers());

describe('Toast', () => {
  it('shows the message in a polite status region without moving focus', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );
    const button = screen.getByRole('button', { name: 'Save' });
    await user.click(button);
    expect(screen.getByRole('status')).toHaveTextContent('Party saved');
    expect(button).toHaveFocus();
  });

  it('dismisses itself after 4 seconds', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );
    act(() => screen.getByRole('button', { name: 'Save' }).click());
    expect(screen.getByText('Party saved')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.queryByText('Party saved')).not.toBeInTheDocument();
  });

  it('cancels its timers when the provider unmounts', () => {
    vi.useFakeTimers();
    const { unmount } = render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );
    act(() => screen.getByRole('button', { name: 'Save' }).click());
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('can be dismissed by hand', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Party saved')).not.toBeInTheDocument();
  });

  it('keeps at most three, dropping the oldest', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <Many />
      </ToastProvider>
    );
    await user.click(screen.getByRole('button', { name: 'Many' }));
    expect(screen.queryByText('One')).not.toBeInTheDocument();
    expect(screen.getByText('Two')).toBeInTheDocument();
    expect(screen.getByText('Four')).toBeInTheDocument();
  });

  it('is a no-op outside a provider', async () => {
    const user = userEvent.setup();
    render(<Trigger />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.queryByText('Party saved')).not.toBeInTheDocument();
  });

  it('keeps pinned toasts in the same stack, without a timeout', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider pinned={<p>New version available</p>}>
        <Trigger />
      </ToastProvider>
    );
    act(() => screen.getByRole('button', { name: 'Save' }).click());
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.queryByText('Party saved')).not.toBeInTheDocument();
    expect(screen.getByText('New version available')).toBeInTheDocument();
  });

  it('has a solid background, and pinned toasts step aside while a dialog is open', async () => {
    const css = await readCss('src/components/ui/Toast.module.css');
    expect(css).toMatch(/\.toast\s*\{[^}]*background:\s*var\(--bg-card\)/);
    expect(css).toMatch(/body\[data-modal-open\]\)\s*\.pinned\s*\{\s*display:\s*none/);
  });

  it('runs the action and closes the toast', async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    function Undoable() {
      const toast = useToast();
      return (
        <button
          onClick={() =>
            toast.show('Ravi marked absent', 'success', {
              action: { label: 'Undo', onClick: onUndo },
            })
          }
        >
          Mark
        </button>
      );
    }
    render(
      <ToastProvider>
        <Undoable />
      </ToastProvider>
    );
    await user.click(screen.getByRole('button', { name: 'Mark' }));
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Ravi marked absent')).not.toBeInTheDocument();
  });

  it('keeps a toast with an action for 6 seconds', () => {
    vi.useFakeTimers();
    function Undoable() {
      const toast = useToast();
      return (
        <button
          onClick={() =>
            toast.show('Saved', 'success', { action: { label: 'Undo', onClick: () => {} } })
          }
        >
          Mark
        </button>
      );
    }
    render(
      <ToastProvider>
        <Undoable />
      </ToastProvider>
    );
    act(() => screen.getByRole('button', { name: 'Mark' }).click());
    act(() => vi.advanceTimersByTime(4500));
    expect(screen.getByText('Saved')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });
});
