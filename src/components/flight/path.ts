/** The way from the middle of the screen to the assistant button: out to the side, then up and over. */
import type { Point } from './stars';

export type Path = { from: Point; out: Point; over: Point; to: Point };

export function pathOf(from: Point, to: Point, width: number, height: number): Path {
  const narrow = width < 700;
  return {
    from,
    out: narrow
      ? { x: from.x - width * 0.8, y: from.y + 40 }
      : { x: from.x - width * 0.45, y: from.y + height * 0.18 },
    over: narrow
      ? { x: to.x + width * 0.25, y: from.y - height * 0.3 }
      : { x: from.x + width * 0.1, y: to.y - 8 },
    to,
  };
}

export function pointAt({ from, out, over, to }: Path, t: number): Point {
  const r = 1 - t;
  const mix = (a: number, b: number, c: number, d: number) =>
    r * r * r * a + 3 * r * r * t * b + 3 * r * t * t * c + t * t * t * d;
  return { x: mix(from.x, out.x, over.x, to.x), y: mix(from.y, out.y, over.y, to.y) };
}

/** Slow, fast, slow */
export const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
