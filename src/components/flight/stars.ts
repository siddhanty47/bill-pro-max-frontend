/** Small stars and confetti on a canvas. Draws only while there is something to draw. */

export interface Star {
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  /** Pull down, per frame */
  fall?: number;
  /** Life lost per frame, of 1 */
  fade?: number;
  size?: number;
  spin?: number;
  /** A piece of paper instead of a star */
  paper?: boolean;
  color: number;
}

type Live = Required<Star> & { life: number; turn: number };

const COLORS = ['--highlight', '--guide-mid', '--guide-to', '--guide-shine', '--tint-teal'];
export const COLOR_COUNT = COLORS.length;

export class Stars {
  private live: Live[] = [];
  private frame = 0;
  private readonly context: CanvasRenderingContext2D | null;
  private readonly colors: string[];
  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const { width, height } = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    this.context = canvas.getContext('2d');
    this.context?.setTransform(ratio, 0, 0, ratio, 0, 0);
    const style = getComputedStyle(canvas);
    this.colors = COLORS.map(c => style.getPropertyValue(c).trim());
  }

  add(stars: Star[]): void {
    if (!this.context) return;
    for (const s of stars) {
      this.live.push({
        vx: 0,
        vy: 0,
        fall: 0,
        fade: 0.02,
        size: 6,
        spin: 0.06,
        paper: false,
        ...s,
        life: 1,
        turn: Math.random() * 6,
      });
    }
    if (!this.frame) this.frame = requestAnimationFrame(this.draw);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.live = [];
  }

  private readonly draw = (): void => {
    const { context: c, canvas } = this;
    if (!c) return;
    c.clearRect(0, 0, canvas.width, canvas.height);
    this.live = this.live.filter(s => s.life > 0);
    for (const s of this.live) {
      s.x += s.vx;
      s.y += s.vy;
      s.vy += s.fall;
      s.vx *= 0.985;
      s.life -= s.fade;
      s.turn += s.spin;
      c.save();
      c.globalAlpha = Math.max(0, Math.min(1, s.life * 1.6));
      c.fillStyle = this.colors[s.color % COLOR_COUNT];
      c.translate(s.x, s.y);
      c.rotate(s.turn);
      if (s.paper) c.fillRect(-s.size / 2, -s.size / 3, s.size, s.size * 0.6);
      else this.star(s.size * (0.4 + Math.max(0, s.life) * 0.6));
      c.restore();
    }
    this.frame = this.live.length ? requestAnimationFrame(this.draw) : 0;
  };

  /** Four points, like the assistant's own sign */
  private star(size: number): void {
    const c = this.context!;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const reach = i % 2 ? size * 0.34 : size;
      c[i ? 'lineTo' : 'moveTo'](Math.cos(angle) * reach, Math.sin(angle) * reach);
    }
    c.closePath();
    c.fill();
  }
}

const around = (count: number, make: (angle: number, i: number) => Star): Star[] =>
  Array.from({ length: count }, (_, i) => make(Math.random() * Math.PI * 2, i));

/** Out of one point, up and then down */
export const confetti = (x: number, y: number): Star[] =>
  around(110, (angle, i) => {
    const speed = 3 + Math.random() * 9;
    return {
      x,
      y,
      vx: Math.cos(angle) * speed * 1.3,
      vy: Math.sin(angle) * speed - 5,
      fall: 0.17,
      fade: 0.007 + Math.random() * 0.006,
      size: 7 + Math.random() * 7,
      paper: i % 3 > 0,
      spin: (Math.random() - 0.5) * 0.3,
      color: i,
    };
  });

/** Where it lands */
export const burst = (x: number, y: number): Star[] =>
  around(46, (angle, i) => {
    const speed = 2 + Math.random() * 6;
    return {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      fall: 0.05,
      fade: 0.014 + Math.random() * 0.012,
      size: 6 + Math.random() * 9,
      spin: 0.12,
      color: i,
    };
  });

/** Left behind between two points of the flight */
export function trail(from: Point, to: Point, scale: number): Star[] {
  const count = Math.min(6, 1 + Math.floor(Math.hypot(to.x - from.x, to.y - from.y) / 7));
  const wide = 70 * scale;
  return around(count, (_, i) => ({
    x: from.x + ((to.x - from.x) * i) / count + (Math.random() - 0.5) * wide,
    y: from.y + ((to.y - from.y) * i) / count + (Math.random() - 0.5) * wide,
    vx: (Math.random() - 0.5) * 0.9,
    vy: (Math.random() - 0.5) * 0.9,
    fall: 0.018,
    fade: 0.013 + Math.random() * 0.012,
    size: 4 + Math.random() * (5 + scale * 7),
    color: Math.floor(Math.random() * COLOR_COUNT),
  }));
}

export type Point = { x: number; y: number };
