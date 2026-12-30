import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeviceMorph } from './DeviceMorph';
import { DESKTOP_H, DESKTOP_W, PHONE_W } from './Screens';
import { PHASES, frame } from './timeline';

const num = (v: string) => parseFloat(v);

describe('timeline frame', () => {
  const W = 800;
  const H = 900;

  it('starts with a small phone below the stage, tipped back, showing the mobile app', () => {
    const f = frame(0, W, H);
    expect(num(f['--rig-y'])).toBeCloseTo(H * 0.85);
    expect(num(f['--tilt'])).toBe(26);
    expect(num(f['--scale'])).toBeCloseTo(0.42);
    expect(num(f['--m-o'])).toBe(1);
    expect(num(f['--d-o'])).toBe(0);
    expect(num(f['--island'])).toBe(1);
    expect(num(f['--dev-h'])).toBeGreaterThan(num(f['--dev-w']));
  });

  it('has the phone upright at full size once risen', () => {
    const f = frame(PHASES.rise[1], W, H);
    expect(num(f['--rig-y'])).toBe(0);
    expect(num(f['--tilt'])).toBe(0);
    expect(num(f['--scale'])).toBe(1);
    expect(num(f['--rot'])).toBe(0);
    expect(num(f['--m-scale'])).toBeCloseTo((num(f['--dev-w']) - 2 * num(f['--bezel'])) / PHONE_W);
  });

  it('turns the phone to landscape, shrinking it to fit a narrow stage', () => {
    expect(num(frame(PHASES.turn[1], W, H)['--rot'])).toBe(-90);
    expect(num(frame(PHASES.turn[1], 390, 844)['--scale'])).toBeLessThan(1);
  });

  it('ends as an unrotated monitor on a stand showing the desktop app', () => {
    const f = frame(1, W, H);
    const w = num(f['--dev-w']);
    const h = num(f['--dev-h']);
    expect(w / h).toBeCloseTo(1.6);
    expect(num(f['--rot'])).toBe(0);
    expect(f['--m-rot']).toBe('-90deg');
    expect(num(f['--m-o'])).toBe(0);
    expect(num(f['--d-o'])).toBe(1);
    expect(num(f['--island'])).toBe(0);
    expect(num(f['--stand-o'])).toBe(1);
    expect(num(f['--neck-h'])).toBeGreaterThan(0);
    const sw = w - 2 * num(f['--bezel']);
    expect(num(f['--d-scale'])).toBeCloseTo(
      Math.max(sw / DESKTOP_W, (h - 2 * num(f['--bezel'])) / DESKTOP_H),
      3
    );
  });

  it('never shows both screens at once', () => {
    for (let p = 0; p <= 1; p += 0.01) {
      const f = frame(p, W, H);
      expect(Math.min(num(f['--m-o']), num(f['--d-o']))).toBe(0);
    }
  });

  it('clamps progress outside 0..1', () => {
    expect(frame(-1, W, H)).toEqual(frame(0, W, H));
    expect(frame(2, W, H)).toEqual(frame(1, W, H));
  });
});

describe('DeviceMorph', () => {
  let rafs: FrameRequestCallback[] = [];
  const runFrame = (now: number) => {
    const queued = rafs;
    rafs = [];
    act(() => queued.forEach(cb => cb(now)));
  };

  beforeEach(() => {
    rafs = [];
    vi.spyOn(performance, 'now').mockReturnValue(0);
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => rafs.push(cb));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const stage = () => screen.getByTestId('device-morph');

  it('is decorative and draws both app screens', () => {
    render(<DeviceMorph />);
    expect(stage()).toHaveAttribute('aria-hidden', 'true');
    expect(stage()).toHaveAttribute('data-ready', 'true');
    expect(screen.getByText('Money to collect')).toBeInTheDocument();
    expect(screen.getByText('Needs attention')).toBeInTheDocument();
  });

  it('plays from the phone to the desktop over the duration, then stops', () => {
    render(<DeviceMorph duration={1000} />);
    expect(stage().style.getPropertyValue('--m-o')).toBe('1.0000');
    runFrame(250 + 500);
    expect(stage().style.getPropertyValue('--rot')).not.toBe('');
    runFrame(250 + 1000);
    expect(stage().style.getPropertyValue('--d-o')).toBe('1.0000');
    expect(rafs).toHaveLength(0);
  });

  it('shows the finished desktop straight away under reduced motion', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce') }));
    render(<DeviceMorph />);
    expect(stage().style.getPropertyValue('--d-o')).toBe('1.0000');
    expect(rafs).toHaveLength(0);
  });

  it('re-measures when the stage resizes', () => {
    const observers: ResizeObserverCallback[] = [];
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: ResizeObserverCallback) {
          observers.push(cb);
        }
        observe() {}
        disconnect = disconnect;
      }
    );
    const { unmount } = render(<DeviceMorph />);
    expect(observers).toHaveLength(1);
    act(() => observers[0]([], {} as ResizeObserver));
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});
