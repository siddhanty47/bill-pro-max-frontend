import { fireEvent, render, screen } from '@testing-library/react';
import { createPortal } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readCss } from '../../test/readCss';
import { useSwipe } from './useSwipe';

function Harness(props: Parameters<typeof useSwipe>[0]) {
  const swipe = useSwipe(props);
  return (
    <div data-testid="root" {...swipe}>
      <div data-testid="plain">plain</div>
      <div data-testid="wide">wide</div>
      <input aria-label="text" />
      <div role="dialog" aria-modal="true">
        <p>in dialog</p>
      </div>
      {createPortal(<p>portalled</p>, document.body)}
    </div>
  );
}

const at = (x: number, y: number, identifier = 1) => [{ identifier, clientX: x, clientY: y }];

/** Slow enough (300ms per move) that only the distance counts, not a flick */
function drag(el: Element, from: [number, number], to: [number, number]) {
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  fireEvent.touchStart(el, { touches: at(...from) });
  now += 300;
  fireEvent.touchMove(el, { touches: at(...to) });
  now += 300;
  fireEvent.touchEnd(el, { changedTouches: at(...to) });
}

function setup() {
  const onPrev = vi.fn();
  const onNext = vi.fn();
  const onDrag = vi.fn();
  render(<Harness onPrev={onPrev} onNext={onNext} onDrag={onDrag} />);
  const wide = screen.getByTestId('wide');
  Object.defineProperty(wide, 'scrollWidth', { configurable: true, value: 500 });
  Object.defineProperty(wide, 'clientWidth', { configurable: true, value: 100 });
  wide.style.overflowX = 'auto';
  return { onPrev, onNext, onDrag };
}

afterEach(() => vi.restoreAllMocks());

describe('useSwipe', () => {
  it('touch swipe left past 50px calls onNext', () => {
    const { onPrev, onNext } = setup();
    drag(screen.getByTestId('plain'), [200, 100], [140, 100]);
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onPrev).not.toHaveBeenCalled();
  });

  it('swipe right calls onPrev', () => {
    const { onPrev, onNext } = setup();
    drag(screen.getByTestId('plain'), [100, 100], [170, 100]);
    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(onNext).not.toHaveBeenCalled();
  });

  it('under the threshold, vertical, from an input or a horizontal scroller: nothing', () => {
    const { onPrev, onNext } = setup();
    const plain = screen.getByTestId('plain');
    drag(plain, [200, 100], [170, 100]);
    drag(plain, [200, 100], [140, 180]);
    drag(screen.getByLabelText('text'), [200, 100], [100, 100]);
    drag(screen.getByTestId('wide'), [200, 100], [100, 100]);
    expect(onNext).not.toHaveBeenCalled();
    expect(onPrev).not.toHaveBeenCalled();
  });

  it('a quick short flick commits; the same flick held still before lifting does not', () => {
    const { onNext } = setup();
    const plain = screen.getByTestId('plain');
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const flick = (holdMs: number) => {
      now = 0;
      fireEvent.touchStart(plain, { touches: at(200, 100) });
      now = 30;
      fireEvent.touchMove(plain, { touches: at(185, 100) });
      now = 60;
      fireEvent.touchMove(plain, { touches: at(170, 100) });
      now += holdMs;
      fireEvent.touchEnd(plain, { changedTouches: at(170, 100) });
    };
    flick(300);
    expect(onNext).not.toHaveBeenCalled();
    flick(10);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('onDrag reports dx and 0 on end', () => {
    const { onDrag } = setup();
    drag(screen.getByTestId('plain'), [200, 100], [140, 100]);
    expect(onDrag.mock.calls.map(c => c[0])).toEqual([-60, 0]);
  });

  it('a cancelled drag resets and commits nothing', () => {
    const { onNext, onDrag } = setup();
    const plain = screen.getByTestId('plain');
    fireEvent.touchStart(plain, { touches: at(200, 0, 2) });
    fireEvent.touchMove(plain, { touches: at(120, 0, 2) });
    fireEvent.touchCancel(plain, { changedTouches: at(120, 0, 2) });
    expect(onNext).not.toHaveBeenCalled();
    expect(onDrag.mock.calls.map(c => c[0])).toEqual([-80, 0]);
  });
});

describe('useSwipe ignores what is not part of the page', () => {
  it('a drag inside a dialog in the swipe root does nothing', () => {
    const { onNext, onDrag } = setup();
    drag(screen.getByText('in dialog'), [200, 100], [100, 100]);
    expect(onNext).not.toHaveBeenCalled();
    expect(onDrag).not.toHaveBeenCalled();
  });

  it('a second finger or a move of another touch is not a swipe', () => {
    const { onNext } = setup();
    const plain = screen.getByTestId('plain');
    fireEvent.touchStart(plain, { touches: [...at(200, 0), ...at(300, 0, 2)] });
    fireEvent.touchMove(plain, { touches: at(100, 0) });
    fireEvent.touchEnd(plain, { changedTouches: at(100, 0) });
    fireEvent.touchStart(plain, { touches: at(200, 0) });
    fireEvent.touchMove(plain, { touches: at(100, 0, 9) });
    fireEvent.touchEnd(plain, { changedTouches: at(100, 0, 9) });
    expect(onNext).not.toHaveBeenCalled();
  });

  it('claims a sideways move so the page does not scroll under it', () => {
    setup();
    const plain = screen.getByTestId('plain');
    fireEvent.touchStart(plain, { touches: at(200, 100) });
    const move = new TouchEvent('touchmove', { cancelable: true, bubbles: true });
    Object.defineProperty(move, 'touches', { value: at(170, 105) });
    plain.dispatchEvent(move);
    expect(move.defaultPrevented).toBe(true);
  });

  it('a drag in a portalled sheet or popover (outside the swipe root) does nothing', () => {
    const { onNext } = setup();
    drag(screen.getByText('portalled'), [200, 100], [100, 100]);
    expect(onNext).not.toHaveBeenCalled();
  });

  it('swipe roots keep pinch-zoom', async () => {
    for (const file of [
      'src/components/ui/Tabs.module.css',
      'src/components/attendance/WeekStrip.module.css',
      'src/components/ui/date/CalendarPanel.module.css',
    ]) {
      const css = await readCss(file);
      expect(css).not.toMatch(/touch-action:\s*pan-y;/);
      expect(css).toMatch(/touch-action:\s*pan-y pinch-zoom;/);
    }
  });
});
