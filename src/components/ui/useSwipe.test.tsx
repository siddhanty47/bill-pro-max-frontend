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

function drag(el: Element, from: [number, number], to: [number, number], pointerType = 'touch') {
  fireEvent.pointerDown(el, { pointerType, pointerId: 1, clientX: from[0], clientY: from[1] });
  fireEvent.pointerMove(el, { pointerType, pointerId: 1, clientX: to[0], clientY: to[1] });
  fireEvent.pointerUp(el, { pointerType, pointerId: 1, clientX: to[0], clientY: to[1] });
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

  it('under the threshold, vertical, mouse, from an input or a horizontal scroller: nothing', () => {
    const { onPrev, onNext } = setup();
    const plain = screen.getByTestId('plain');
    drag(plain, [200, 100], [170, 100]);
    drag(plain, [200, 100], [140, 180]);
    drag(plain, [200, 100], [100, 100], 'mouse');
    drag(screen.getByLabelText('text'), [200, 100], [100, 100]);
    drag(screen.getByTestId('wide'), [200, 100], [100, 100]);
    expect(onNext).not.toHaveBeenCalled();
    expect(onPrev).not.toHaveBeenCalled();
  });

  it('onDrag reports dx and 0 on end', () => {
    const { onDrag } = setup();
    drag(screen.getByTestId('plain'), [200, 100], [140, 100]);
    expect(onDrag.mock.calls.map(c => c[0])).toEqual([-60, 0]);
  });

  it('a cancelled drag resets and commits nothing', () => {
    const { onNext, onDrag } = setup();
    const plain = screen.getByTestId('plain');
    fireEvent.pointerDown(plain, { pointerType: 'pen', pointerId: 2, clientX: 200, clientY: 0 });
    fireEvent.pointerMove(plain, { pointerType: 'pen', pointerId: 2, clientX: 120, clientY: 0 });
    fireEvent.pointerCancel(plain, { pointerType: 'pen', pointerId: 2 });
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

  it('a drag in a portalled sheet or popover (React bubbles it through) does nothing', () => {
    const { onNext } = setup();
    drag(screen.getByText('portalled'), [200, 100], [100, 100]);
    expect(onNext).not.toHaveBeenCalled();
  });

  it('swipe roots keep pinch-zoom', async () => {
    for (const file of [
      'src/components/ui/SwipeTabs.module.css',
      'src/components/attendance/WeekStrip.module.css',
      'src/components/ui/date/CalendarPanel.module.css',
    ]) {
      const css = await readCss(file);
      expect(css).not.toMatch(/touch-action:\s*pan-y;/);
      expect(css).toMatch(/touch-action:\s*pan-y pinch-zoom;/);
    }
  });
});
