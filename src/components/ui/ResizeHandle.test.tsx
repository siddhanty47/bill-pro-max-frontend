import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ResizeHandle } from './ResizeHandle';

const setup = (edge: 'left' | 'right' = 'left', value = 400) => {
  const onChange = vi.fn();
  render(
    <ResizeHandle
      value={value}
      min={320}
      max={640}
      defaultValue={400}
      onChange={onChange}
      edge={edge}
      label="Resize assistant"
    />
  );
  return { onChange, handle: screen.getByRole('separator', { name: 'Resize assistant' }) };
};

describe('ResizeHandle', () => {
  it('renders a separator with aria values', () => {
    const { handle } = setup();
    expect(handle).toHaveAttribute('aria-orientation', 'vertical');
    expect(handle).toHaveAttribute('aria-valuenow', '400');
    expect(handle).toHaveAttribute('aria-valuemin', '320');
    expect(handle).toHaveAttribute('aria-valuemax', '640');
    expect(handle).toHaveAttribute('tabindex', '0');
  });

  it('arrow keys step 16, shift 64', async () => {
    const { onChange, handle } = setup('left');
    handle.focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(onChange).toHaveBeenLastCalledWith(416);
    await userEvent.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    expect(onChange).toHaveBeenLastCalledWith(464);
    await userEvent.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith(384);
  });

  it('right edge grows with ArrowRight', async () => {
    const { onChange, handle } = setup('right');
    handle.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith(416);
  });

  it('home end enter', async () => {
    const { onChange, handle } = setup('left', 500);
    handle.focus();
    await userEvent.keyboard('{Home}');
    expect(onChange).toHaveBeenLastCalledWith(320);
    await userEvent.keyboard('{End}');
    expect(onChange).toHaveBeenLastCalledWith(640);
    await userEvent.keyboard('{Enter}');
    expect(onChange).toHaveBeenLastCalledWith(400);
  });

  it('clamps keyboard steps to the range', async () => {
    const { onChange, handle } = setup('left', 636);
    handle.focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(onChange).toHaveBeenLastCalledWith(640);
  });

  it('double click resets', () => {
    const { onChange, handle } = setup('left', 500);
    fireEvent.doubleClick(handle);
    expect(onChange).toHaveBeenLastCalledWith(400);
  });

  it('drag changes width and clamps', () => {
    const { onChange, handle } = setup('left');
    fireEvent.pointerDown(handle, { clientX: 500, pointerId: 1, button: 0 });
    fireEvent.pointerMove(handle, { clientX: 400, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith(500);
    fireEvent.pointerMove(handle, { clientX: -1000, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith(640);
    fireEvent.pointerUp(handle, { pointerId: 1 });
    onChange.mockClear();
    fireEvent.pointerMove(handle, { clientX: 100, pointerId: 1 });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('sets data-resizing while dragging', () => {
    const { handle } = setup();
    fireEvent.pointerDown(handle, { clientX: 500, pointerId: 1, button: 0 });
    expect(document.body.dataset.resizing).toBe('true');
    fireEvent.pointerUp(handle, { pointerId: 1 });
    expect(document.body.dataset.resizing).toBeUndefined();
  });
});
