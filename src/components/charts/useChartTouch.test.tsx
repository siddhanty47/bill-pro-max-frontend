import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ChartFrame } from './ChartFrame';
import { LineChart } from './LineChart';
import { TabPanel } from '../ui';

/** Stands in for the chart Recharts draws: it hears the finger only when it is being read. */
function setup() {
  const moved = vi.fn();
  const left = vi.fn();
  render(
    <>
      <ChartFrame ariaLabel="Profit" size={{ width: 300, height: 200 }}>
        <div
          className="recharts-wrapper"
          data-testid="chart"
          onTouchMove={moved}
          onMouseLeave={left}
        />
      </ChartFrame>
      <button>Elsewhere</button>
    </>
  );
  return { moved, left, chart: screen.getByTestId('chart') };
}

const at = (x: number, y: number) => ({ touches: [{ identifier: 1, clientX: x, clientY: y }] });

describe('reading a chart with one finger', () => {
  it('gives a sideways slide to the chart and holds the page still, even when it drifts', () => {
    const { moved, chart } = setup();
    fireEvent.touchStart(chart, at(100, 100));
    // fireEvent returns false once the browser's own scrolling was prevented
    expect(fireEvent.touchMove(chart, at(112, 102))).toBe(false);
    expect(fireEvent.touchMove(chart, at(120, 160))).toBe(false);
    expect(moved).toHaveBeenCalledTimes(2);
  });

  it('leaves up and down to the page, with no values popping up', () => {
    const { moved, chart } = setup();
    fireEvent.touchStart(chart, at(100, 100));
    expect(fireEvent.touchMove(chart, at(102, 120))).toBe(true);
    expect(fireEvent.touchMove(chart, at(140, 140))).toBe(true);
    expect(moved).not.toHaveBeenCalled();
  });

  it('leaves a two-finger pinch alone', () => {
    const { moved, chart } = setup();
    const two = {
      touches: [...at(100, 100).touches, { identifier: 2, clientX: 200, clientY: 100 }],
    };
    fireEvent.touchStart(chart, two);
    expect(fireEvent.touchMove(chart, two)).toBe(true);
    expect(moved).not.toHaveBeenCalled();
  });

  it('keeps the value after the finger lifts, until something else is touched', () => {
    const { left, chart } = setup();
    fireEvent.touchStart(chart, at(100, 100));
    fireEvent.touchMove(chart, at(120, 100));
    fireEvent.touchEnd(chart, { changedTouches: at(120, 100).touches });
    fireEvent.touchStart(chart, at(100, 100));
    expect(left).not.toHaveBeenCalled();
    act(() => void fireEvent.touchStart(screen.getByRole('button'), at(10, 400)));
    expect(left).toHaveBeenCalledTimes(1);
  });

  it('measures the room for the value box, below the app header', () => {
    const { chart } = setup();
    const frame = screen.getByRole('img', { name: 'Profit' });
    const top = vi.spyOn(frame, 'getBoundingClientRect');
    top.mockReturnValue({ top: 90 } as DOMRect);
    fireEvent.touchStart(chart, at(100, 100));
    expect(frame.style.getPropertyValue('--tip-room')).toBe('90px');
    top.mockReturnValue({ top: -20 } as DOMRect);
    fireEvent.touchStart(chart, at(100, 100));
    expect(frame.style.getPropertyValue('--tip-room')).toBe('0px');
  });

  it('keeps the tab swipe around it out', () => {
    render(
      <TabPanel idPrefix="x" tabId="a">
        <LineChart
          data={[{ t: '2026-11-01', pct: 60 }]}
          bucket="month"
          y={{ key: 'pct', label: 'On rent' }}
          format={String}
          size={{ width: 300, height: 200 }}
          ariaLabel="On rent"
        />
      </TabPanel>
    );
    expect(screen.getByRole('img', { name: 'On rent' })).toHaveAttribute('data-no-swipe');
  });
});
