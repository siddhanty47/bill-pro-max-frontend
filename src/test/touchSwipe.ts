/** A one-finger sideways touch swipe for gesture tests (useSwipe listens to touch events). */
import { fireEvent } from '@testing-library/react';

export function touchSwipe(el: Element, dx: number, { from = 200, y = 50 } = {}) {
  const at = (x: number) => [{ identifier: 1, clientX: x, clientY: y }];
  fireEvent.touchStart(el, { touches: at(from) });
  fireEvent.touchMove(el, { touches: at(from + dx / 2) });
  fireEvent.touchMove(el, { touches: at(from + dx) });
  fireEvent.touchEnd(el, { changedTouches: at(from + dx) });
}
