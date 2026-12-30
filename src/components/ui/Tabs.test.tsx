import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tabs, TabPanel } from './Tabs';

const TABS = [
  { id: 'bills', label: 'Bills' },
  { id: 'challans', label: 'Challans' },
];

describe('Tabs', () => {
  it('renders a tablist with tabs and marks the active one', () => {
    render(<Tabs tabs={TABS} activeTab="challans" onChange={vi.fn()} />);
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByRole('tab', { name: 'Challans' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Bills' })).toHaveAttribute('aria-selected', 'false');
  });

  it('calls onChange with the tab id', async () => {
    const onChange = vi.fn();
    render(<Tabs tabs={TABS} activeTab="bills" onChange={onChange} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Challans' }));
    expect(onChange).toHaveBeenCalledWith('challans');
  });

  it('uses a roving tabindex and moves with arrow keys, Home and End', async () => {
    const onChange = vi.fn();
    const tabs = [...TABS, { id: 'payments', label: 'Payments' }];
    const user = userEvent.setup();
    render(<Tabs tabs={tabs} activeTab="bills" onChange={onChange} />);
    expect(screen.getByRole('tab', { name: 'Bills' })).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tab', { name: 'Challans' })).toHaveAttribute('tabindex', '-1');

    screen.getByRole('tab', { name: 'Bills' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith('challans');
    expect(screen.getByRole('tab', { name: 'Challans' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(onChange).toHaveBeenLastCalledWith('payments');
    await user.keyboard('{End}');
    expect(onChange).toHaveBeenLastCalledWith('payments');
    await user.keyboard('{Home}');
    expect(onChange).toHaveBeenLastCalledWith('bills');
    onChange.mockClear();
    await user.keyboard('a');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps the first tab tabbable when activeTab matches no tab', () => {
    render(<Tabs tabs={TABS} activeTab="nope" onChange={vi.fn()} />);
    expect(screen.getByRole('tab', { name: 'Bills' })).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tab', { name: 'Challans' })).toHaveAttribute('tabindex', '-1');
  });

  it('wires tabs to panels when given an idPrefix', () => {
    render(
      <>
        <Tabs tabs={TABS} activeTab="bills" onChange={vi.fn()} idPrefix="party" />
        <TabPanel idPrefix="party" tabId="bills" className="extra">
          Bill list
        </TabPanel>
      </>
    );
    const tab = screen.getByRole('tab', { name: 'Bills' });
    expect(tab).toHaveAttribute('id', 'party-tab-bills');
    expect(tab).toHaveAttribute('aria-controls', 'party-panel-bills');
    expect(screen.getByRole('tab', { name: 'Challans' })).toHaveAttribute(
      'aria-controls',
      'party-panel-challans'
    );
    const panel = screen.getByRole('tabpanel', { name: 'Bills' });
    expect(panel).toHaveAttribute('id', 'party-panel-bills');
    expect(panel).toHaveAttribute('tabindex', '0');
    expect(panel).toHaveClass('extra');
    expect(panel).toHaveTextContent('Bill list');
  });

  it('omits id wiring without an idPrefix', () => {
    render(<Tabs tabs={TABS} activeTab="bills" onChange={vi.fn()} />);
    const tab = screen.getByRole('tab', { name: 'Bills' });
    expect(tab).not.toHaveAttribute('id');
    expect(tab).not.toHaveAttribute('aria-controls');
  });

  it('shows a count after the label', () => {
    render(
      <Tabs
        tabs={[
          { id: 'bills', label: 'Bills', count: 12 },
          { id: 'about', label: 'About' },
        ]}
        activeTab="about"
        onChange={vi.fn()}
      />
    );
    expect(screen.getByRole('tab', { name: 'Bills 12' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'About' })).toBeInTheDocument();
  });

  it('fades the trailing edge only while the row overflows', () => {
    render(<Tabs tabs={TABS} activeTab="bills" onChange={vi.fn()} />);
    const list = screen.getByRole('tablist');
    expect(list.className).not.toMatch(/scrollable/);

    Object.defineProperty(list, 'scrollWidth', { configurable: true, value: 600 });
    Object.defineProperty(list, 'clientWidth', { configurable: true, value: 300 });
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(list.className).toMatch(/scrollable/);

    act(() => {
      list.scrollLeft = 300;
      list.dispatchEvent(new Event('scroll'));
    });
    expect(list.className).not.toMatch(/scrollable/);
  });
});

describe('Tabs overflow fade on content growth', () => {
  it('re-measures when a count arrives after mount', () => {
    const { rerender } = render(<Tabs tabs={TABS} activeTab="bills" onChange={vi.fn()} />);
    const list = screen.getByRole('tablist');
    expect(list.className).not.toMatch(/scrollable/);
    // The counts make the row wider than its box, with no resize or scroll event.
    Object.defineProperty(list, 'scrollWidth', { configurable: true, value: 600 });
    Object.defineProperty(list, 'clientWidth', { configurable: true, value: 300 });
    rerender(
      <Tabs
        tabs={[
          { id: 'bills', label: 'Bills', count: 1200 },
          { id: 'challans', label: 'Challans', count: 3400 },
        ]}
        activeTab="bills"
        onChange={vi.fn()}
      />
    );
    expect(list.className).toMatch(/scrollable/);
  });

  it('observes the row and every tab, and disconnects on unmount', () => {
    const observed: Element[] = [];
    let callback: () => void = () => {};
    const disconnect = vi.fn();
    class FakeObserver {
      constructor(cb: () => void) {
        callback = cb;
      }
      observe(el: Element) {
        observed.push(el);
      }
      disconnect = disconnect;
      unobserve() {}
    }
    vi.stubGlobal('ResizeObserver', FakeObserver);
    try {
      const { unmount } = render(<Tabs tabs={TABS} activeTab="bills" onChange={vi.fn()} />);
      const list = screen.getByRole('tablist');
      expect(observed).toEqual([list, ...screen.getAllByRole('tab')]);
      // A tab grows (e.g. its label wraps into a wider font): the observer fires.
      Object.defineProperty(list, 'scrollWidth', { configurable: true, value: 600 });
      Object.defineProperty(list, 'clientWidth', { configurable: true, value: 300 });
      act(() => callback());
      expect(list.className).toMatch(/scrollable/);
      // The active tab got wider (a web font arrived): the underline follows.
      Object.defineProperty(screen.getByRole('tab', { name: 'Bills' }), 'offsetWidth', {
        configurable: true,
        value: 124,
      });
      act(() => callback());
      expect(list.style.getPropertyValue('--indicator-w')).toBe('100px');
      unmount();
      expect(disconnect).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('the indicator sits under the active tab', () => {
    const offsets = (el: HTMLElement, left: number, width: number) => {
      Object.defineProperty(el, 'offsetLeft', { configurable: true, value: left });
      Object.defineProperty(el, 'offsetWidth', { configurable: true, value: width });
    };
    const spy = vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockReturnValue(100);
    const spyW = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(80);
    const { rerender } = render(<Tabs tabs={TABS} activeTab="challans" onChange={vi.fn()} />);
    const nav = screen.getByRole('tablist');
    expect(nav.style.getPropertyValue('--indicator-x')).toBe('112px');
    expect(nav.style.getPropertyValue('--indicator-w')).toBe('56px');
    spy.mockRestore();
    spyW.mockRestore();
    offsets(screen.getByRole('tab', { name: 'Bills' }), 0, 60);
    rerender(<Tabs tabs={TABS} activeTab="bills" onChange={vi.fn()} />);
    expect(nav.style.getPropertyValue('--indicator-x')).toBe('12px');
    expect(nav.style.getPropertyValue('--indicator-w')).toBe('36px');
  });
});

describe('Tabs, active tab past the edge', () => {
  const TABS = ['a', 'b', 'c', 'd'].map(id => ({ id, label: id }));
  // Four 100px tabs in a 200px row
  const box = (name: 'offsetLeft' | 'offsetWidth', get: (el: HTMLElement) => number) =>
    vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) {
      return get(this);
    });

  it('scrolls the row to show it, both ways, and leaves a visible one alone', () => {
    const spies = [
      box('offsetLeft', el => TABS.findIndex(t => t.id === el.textContent) * 100),
      box('offsetWidth', () => 100),
    ];
    const width = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')!;
    Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, value: 200 });
    try {
      const { rerender } = render(<Tabs tabs={TABS} activeTab="a" onChange={() => {}} />);
      const row = screen.getByRole('tablist');
      expect(row.scrollLeft).toBe(0);
      rerender(<Tabs tabs={TABS} activeTab="c" onChange={() => {}} />);
      expect(row.scrollLeft).toBe(148);
      rerender(<Tabs tabs={TABS} activeTab="b" onChange={() => {}} />);
      expect(row.scrollLeft).toBe(52);
      rerender(<Tabs tabs={TABS} activeTab="b" onChange={() => {}} />);
      expect(row.scrollLeft).toBe(52);
    } finally {
      spies.forEach(s => s.mockRestore());
      Object.defineProperty(Element.prototype, 'clientWidth', width);
    }
  });
});
