import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TabPanel, Tabs } from './Tabs';

const TABS = [
  { id: 'a', label: 'Alpha' },
  { id: 'b', label: 'Beta' },
  { id: 'c', label: 'Gamma' },
];

let clock = 0;
afterEach(() => vi.restoreAllMocks());

/** A touch drag from x=200; `ms` = time between each of the moves */
function swipe(el: Element, dx: number, { dy = 0, from = 200, ms = 100, end = true } = {}) {
  clock = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  const at = (x: number, y: number) => [{ identifier: 1, clientX: x, clientY: y }];
  fireEvent.touchStart(el, { touches: at(from, 100) });
  for (const f of [0.25, 0.5, 1]) {
    clock += ms;
    fireEvent.touchMove(el, { touches: at(from + dx * f, 100 + dy * f) });
  }
  if (end) fireEvent.touchEnd(el, { changedTouches: at(from + dx, 100 + dy) });
}

function Pair(props: {
  activeTab: string;
  onChange: (id: string) => void;
  swipe?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <Tabs idPrefix="t" tabs={TABS} activeTab={props.activeTab} onChange={props.onChange} />
      <TabPanel idPrefix="t" tabId={props.activeTab} swipe={props.swipe}>
        {props.children}
      </TabPanel>
    </>
  );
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
    <Pair
      activeTab={tab}
      onChange={id => {
        onChange?.(id);
        setTab(id);
      }}
    >
      {tab === 'a' ? <input aria-label="Note" /> : <p>Panel {tab}</p>}
      {tab === 'b' && <div data-testid="wide">wide</div>}
    </Pair>
  );
}

describe('TabPanel swipe', () => {
  it('touch swipe left moves to the next tab, right to the previous, no wrap', () => {
    const onChange = vi.fn();
    const { unmount } = render(
      <Pair activeTab="a" onChange={onChange}>
        <p>first</p>
      </Pair>
    );
    swipe(screen.getByText('first'), -80);
    expect(onChange).toHaveBeenLastCalledWith('b');
    onChange.mockClear();
    swipe(screen.getByText('first'), 80);
    expect(onChange).not.toHaveBeenCalled();
    unmount();
    render(
      <Pair activeTab="c" onChange={onChange}>
        <p>last</p>
      </Pair>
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

  it('the panel follows the finger 1:1 while dragging, and springs back on cancel', () => {
    render(<Controlled initial="b" />);
    const panel = screen.getByRole('tabpanel');
    const track = panel.parentElement!.parentElement!;
    swipe(panel, -120, { end: false });
    expect(track.style.getPropertyValue('--drag-x')).toBe('-120px');
    fireEvent.touchCancel(panel, {
      changedTouches: [{ identifier: 1, clientX: 80, clientY: 100 }],
    });
    expect(track.style.getPropertyValue('--drag-x')).toBe('');
    expect(track).not.toHaveAttribute('data-drag');
  });

  it('resists past the last tab', () => {
    render(<Controlled initial="c" />);
    const panel = screen.getByRole('tabpanel');
    swipe(panel, -90, { end: false });
    expect(panel.parentElement!.parentElement!.style.getPropertyValue('--drag-x')).toBe('-30px');
  });

  it('a diagonal swipe still changes tab', () => {
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    swipe(screen.getByRole('tabpanel'), -70, { dy: 40 });
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('a short quick flick changes tab; the same distance dragged slowly does not', () => {
    const onChange = vi.fn();
    render(<Controlled initial="b" onChange={onChange} />);
    swipe(screen.getByText('Panel b'), 30, { ms: 400 });
    expect(onChange).not.toHaveBeenCalled();
    swipe(screen.getByText('Panel b'), 30, { ms: 10 });
    expect(onChange).toHaveBeenCalledWith('a');
  });

  it('a mostly vertical move scrolls instead', () => {
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    swipe(screen.getByRole('tabpanel'), -60, { dy: 120 });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ignores touches starting at the left screen edge (system back)', () => {
    const onChange = vi.fn();
    render(<Controlled initial="b" onChange={onChange} />);
    swipe(screen.getByText('Panel b'), 120, { from: 8 });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('the new panel slides in from where the finger let go', () => {
    render(<Controlled />);
    const track = screen.getByRole('tabpanel').parentElement!.parentElement!;
    swipe(screen.getByRole('tabpanel'), -90);
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Beta');
    expect(track).toHaveAttribute('data-release');
    expect(track.style.getPropertyValue('--release-x')).toBe('-90px');
    act(() => {
      fireEvent.animationEnd(screen.getByRole('tabpanel').parentElement!);
    });
    expect(track).not.toHaveAttribute('data-release');
    expect(track.style.getPropertyValue('--release-x')).toBe('');
  });

  it('swipe={false} turns the gesture off', () => {
    const onChange = vi.fn();
    render(
      <Pair activeTab="a" onChange={onChange} swipe={false}>
        <p>first</p>
      </Pair>
    );
    swipe(screen.getByText('first'), -120);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('TabPanel swipe below short content', () => {
  function page(onChange: (id: string) => void, panelSwipe?: boolean) {
    render(
      <main data-testid="page">
        <div data-testid="wrap">
          <Pair activeTab="b" onChange={onChange} swipe={panelSwipe}>
            <p>short</p>
          </Pair>
          <button type="button">After</button>
        </div>
      </main>
    );
  }
  const panelEndsAt = (bottom: number) =>
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ bottom } as DOMRect);

  it('changes tab from the blank page under the panel', () => {
    const onChange = vi.fn();
    page(onChange);
    panelEndsAt(80); // touches are at y = 100
    swipe(screen.getByTestId('page'), -80);
    expect(onChange).toHaveBeenLastCalledWith('c');
    swipe(screen.getByTestId('wrap'), 80);
    expect(onChange).toHaveBeenLastCalledWith('a');
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('still changes one tab per swipe on the panel itself', () => {
    const onChange = vi.fn();
    page(onChange);
    swipe(screen.getByText('short'), -80);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('ignores blank space above the panel, other elements, the screen edge and scrolling', () => {
    const onChange = vi.fn();
    page(onChange);
    const rect = panelEndsAt(300);
    swipe(screen.getByTestId('page'), -80);
    rect.mockReturnValue({ bottom: 80 } as DOMRect);
    swipe(screen.getByRole('button', { name: 'After' }), -80);
    swipe(screen.getByTestId('page'), 80, { from: 10 });
    swipe(screen.getByTestId('page'), -40, { dy: 120 });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('works on a page without a main', () => {
    const onChange = vi.fn();
    render(
      <Pair activeTab="b" onChange={onChange}>
        <p>short</p>
      </Pair>
    );
    panelEndsAt(80);
    swipe(document.body, -80);
    expect(onChange).toHaveBeenCalledExactlyOnceWith('c');
  });

  it('stays off with swipe={false}', () => {
    const onChange = vi.fn();
    page(onChange, false);
    swipe(screen.getByTestId('page'), -80);
    expect(onChange).not.toHaveBeenCalled();
  });
});
