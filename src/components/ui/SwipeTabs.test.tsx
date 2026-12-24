import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { SwipeTabs } from './SwipeTabs';

const TABS = [
  { id: 'a', label: 'Alpha' },
  { id: 'b', label: 'Beta' },
  { id: 'c', label: 'Gamma' },
];

function swipe(el: Element, dx: number) {
  const base = { pointerType: 'touch', pointerId: 1, clientY: 100 };
  fireEvent.pointerDown(el, { ...base, clientX: 200 });
  fireEvent.pointerMove(el, { ...base, clientX: 200 + dx });
  fireEvent.pointerUp(el, { ...base, clientX: 200 + dx });
}

function Controlled({
  initial = 'a',
  onChange,
}: {
  initial?: string;
  onChange?: (id: string) => void;
}) {
  const [tab, setTab] = useState(initial);
  return (
    <SwipeTabs
      idPrefix="t"
      tabs={TABS}
      activeTab={tab}
      onChange={id => {
        onChange?.(id);
        setTab(id);
      }}
    >
      {tab === 'a' ? <input aria-label="Note" /> : <p>Panel {tab}</p>}
      {tab === 'b' && <div data-testid="wide">wide</div>}
    </SwipeTabs>
  );
}

describe('SwipeTabs', () => {
  it('touch swipe left moves to the next tab, right to the previous, no wrap', () => {
    const onChange = vi.fn();
    const { unmount } = render(
      <SwipeTabs idPrefix="t" tabs={TABS} activeTab="a" onChange={onChange}>
        <p>first</p>
      </SwipeTabs>
    );
    swipe(screen.getByText('first'), -80);
    expect(onChange).toHaveBeenLastCalledWith('b');
    onChange.mockClear();
    swipe(screen.getByText('first'), 80);
    expect(onChange).not.toHaveBeenCalled();
    unmount();
    render(
      <SwipeTabs idPrefix="t" tabs={TABS} activeTab="c" onChange={onChange}>
        <p>last</p>
      </SwipeTabs>
    );
    swipe(screen.getByText('last'), -80);
    expect(onChange).not.toHaveBeenCalled();
    swipe(screen.getByText('last'), 80);
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('renders only the active panel, labelled by its tab', async () => {
    render(<Controlled />);
    await userEvent.click(screen.getByRole('tab', { name: 'Beta' }));
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAccessibleName('Beta');
    expect(panel.parentElement!.className).toMatch(/next/);
    fireEvent.animationEnd(panel.parentElement!);
    expect(document.querySelectorAll('[role="tabpanel"]')).toHaveLength(1);
  });

  it('slides back the other way when moving to an earlier tab', async () => {
    render(<Controlled initial="c" />);
    await userEvent.click(screen.getByRole('tab', { name: 'Alpha' }));
    expect(screen.getByRole('tabpanel').parentElement!.className).toMatch(/prev/);
  });

  it('a stateful panel keeps its state across the slide', async () => {
    const user = userEvent.setup();
    render(<Controlled />);
    const input = screen.getByLabelText('Note');
    await user.type(input, 'abc');
    await user.click(screen.getByRole('tab', { name: 'Beta' }));
    const outgoing = document.querySelector('input')!;
    expect(outgoing).toBe(input);
    expect(outgoing).toHaveValue('abc');
  });

  it('a swipe starting inside a horizontal scroller does not change tab', () => {
    const onChange = vi.fn();
    render(<Controlled initial="b" onChange={onChange} />);
    const wide = screen.getByTestId('wide');
    Object.defineProperty(wide, 'scrollWidth', { configurable: true, value: 500 });
    Object.defineProperty(wide, 'clientWidth', { configurable: true, value: 100 });
    wide.style.overflowX = 'auto';
    swipe(wide, -80);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('the panel follows the finger while dragging', () => {
    render(<Controlled initial="b" />);
    const panel = screen.getByRole('tabpanel');
    const track = panel.parentElement!.parentElement!;
    const base = { pointerType: 'touch', pointerId: 1, clientY: 100 };
    fireEvent.pointerDown(panel, { ...base, clientX: 200 });
    fireEvent.pointerMove(panel, { ...base, clientX: 170 });
    expect(track.style.getPropertyValue('--drag-x')).toBe('-30px');
    fireEvent.pointerCancel(panel, base);
    expect(track.style.getPropertyValue('--drag-x')).toBe('');
  });
});
