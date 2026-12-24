/** Geometry of the kit Sparkline: points to an SVG path in a w×h box. */
export const round = (n: number) => Number(n.toFixed(2));

/** y of `v` in a box `h` tall: the highest value at `pad`, the lowest at `h - pad`. */
export function scaleY(values: number[], h: number, pad: number) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  return (v: number) => (max === min ? h / 2 : pad + ((max - v) / (max - min)) * (h - 2 * pad));
}

/** SVG path through `values`, spread evenly over `w`; one point draws a flat line. */
export function sparkPath(values: number[], w: number, h: number, pad: number): string {
  if (values.length === 0) return '';
  const y = scaleY(values, h, pad);
  const pts = values.length === 1 ? [values[0], values[0]] : values;
  return pts
    .map((v, i) => `${i ? 'L' : 'M'}${round((i / (pts.length - 1)) * w)},${round(y(v))}`)
    .join(' ');
}
