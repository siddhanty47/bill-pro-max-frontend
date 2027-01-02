import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { endFlight, startFlight } from './flight';
import { FlightLayer } from './FlightLayer';
import { ease, pathOf, pointAt } from './path';
import { burst, confetti, Stars, trail } from './stars';

const box = { left: 900, top: 10, width: 100, height: 40, right: 1000, bottom: 50, x: 900, y: 10 };
const from = { x: 500, y: 400, size: 200 };

function lessMotion(on: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: on && q.includes('reduced-motion'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(box as DOMRect);
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([box] as never);
});
afterEach(() => {
  act(() => endFlight());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const app = (
  <>
    <button data-look="assistant">Assistant</button>
    <FlightLayer />
  </>
);

describe('FlightLayer', () => {
  it('with less motion lights the button and says what it is for', async () => {
    lessMotion(true);
    render(app);
    expect(screen.queryByText('I live here now.')).not.toBeInTheDocument();
    act(() => startFlight(from));
    expect(await screen.findByText('I live here now.')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Assistant' });
    expect(button).toHaveAttribute('data-glow');
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByText('I live here now.')).not.toBeInTheDocument();
    expect(button).not.toHaveAttribute('data-glow');
  });

  it('flies there first, and a tap on the button ends it', async () => {
    lessMotion(false);
    startFlight(from);
    const { container } = render(app);
    expect(container.querySelector('[data-mood="happy"]')).toBeInTheDocument();
    expect(await screen.findByText('I live here now.', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(container.querySelector('[data-mood="happy"]')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    expect(screen.queryByText('I live here now.')).not.toBeInTheDocument();
  }, 10000);

  it('gives up when there is no button', async () => {
    lessMotion(false);
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) =>
      setTimeout(() => f(performance.now() + 10000))
    );
    startFlight(from);
    const { container } = render(<FlightLayer />);
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});

describe('The way', () => {
  it.each([
    [1280, 800],
    [390, 800],
  ])('starts and ends where it should at %i wide', (width, height) => {
    const to = { x: 950, y: 30 };
    const path = pathOf(from, to, width, height);
    expect(pointAt(path, 0)).toEqual({ x: 500, y: 400 });
    expect(pointAt(path, 1)).toEqual(to);
    expect(pointAt(path, 0.3).x).toBeLessThan(500);
    expect([ease(0), ease(0.5), ease(1)]).toEqual([0, 0.5, 1]);
  });
});

describe('Stars', () => {
  it('draws until they are gone', () => {
    const calls: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => calls.push(f));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const names = ['setTransform', 'clearRect', 'save', 'restore', 'translate', 'rotate', 'fillRect', 'beginPath', 'moveTo', 'lineTo', 'closePath', 'fill']; // prettier-ignore
    const context = Object.fromEntries(names.map(n => [n, vi.fn()]));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
    const stars = new Stars(document.createElement('canvas'));
    stars.add([...confetti(1, 1), ...burst(1, 1), ...trail({ x: 0, y: 0 }, { x: 50, y: 0 }, 1)]);
    expect(calls).toHaveLength(1);
    for (let i = 0; i < calls.length; i++) calls[i](0);
    expect(calls.length).toBeGreaterThan(50);
    expect(calls.length).toBeLessThan(200);
    expect(context.fillRect).toHaveBeenCalled();
    expect(context.fill).toHaveBeenCalled();
    stars.stop();
  });
});
