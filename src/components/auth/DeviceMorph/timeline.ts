/**
 * Phone → landscape → desktop timeline. `frame(p, w, h)` turns progress (0..1) and the stage size
 * into CSS custom properties; DeviceMorph.module.css does the drawing. Pure, so the scroll version
 * (landing footer, bill-pro-max-landing) and this timed version (sign-in screens) share it; keep
 * the two copies in step.
 *
 *   0.00–0.36  phone rises from below, tipped back, and grows to full size
 *   0.40–0.60  phone turns to landscape
 *   0.62–0.86  landscape phone becomes a desktop monitor; the screen switches to the desktop app
 *   0.86–1.00  hold
 */

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

export const PHASES = { rise: [0, 0.36], turn: [0.4, 0.6], morph: [0.62, 0.86] } as const;

/** Design size of the two app screens drawn inside the device. */
export const MOBILE_W = 390;
export const DESKTOP_W = 1280;
export const DESKTOP_H = 800;

export type MorphFrame = Record<`--${string}`, string>;

export function frame(p: number, vw: number, vh: number): MorphFrame {
  const [r0, r1] = PHASES.rise;
  const [t0, t1] = PHASES.turn;
  const [m0, m1] = PHASES.morph;

  const phH = Math.min(vh * 0.7, 720);
  const phW = phH * 0.49;
  const phBezel = phH * 0.016;
  const phRadius = phH * 0.075;
  const monW = Math.min(vw * 0.84, 1100, vh * 0.52 * 1.6);
  const monH = monW / 1.6;
  const monBezel = Math.max(6, monW * 0.011);
  const monRadius = Math.max(8, monW * 0.012);
  const neckH = monH * 0.2;
  const baseH = Math.max(6, monH * 0.025);

  const r = ease(seg(p, r0, r1));
  const t = ease(seg(p, t0, t1));
  const k = ease(seg(p, m0, m1));
  const standT = easeOut(seg(p, 0.7, m1));
  const turnFit = Math.min(1, (vw * 0.92) / phH);

  let w: number, h: number, bezel: number, radius: number, rot: number, scale: number;
  let lift = 0;
  let mW: number, mH: number, mRot: number;
  if (p < m0) {
    w = phW;
    h = phH;
    bezel = phBezel;
    radius = phRadius;
    rot = -90 * t;
    scale = lerp(0.42, 1, r) * lerp(1, turnFit, t);
    mW = phW - 2 * phBezel;
    mH = phH - 2 * phBezel;
    mRot = 0;
  } else {
    // Drawn unrotated from here, matching the turned phone, so the box can grow into a monitor
    w = lerp(phH * turnFit, monW, k);
    h = lerp(phW * turnFit, monH, k);
    bezel = lerp(phBezel * turnFit, monBezel, k);
    radius = lerp(phRadius * turnFit, monRadius, k);
    rot = 0;
    scale = 1;
    lift = lerp(0, -(neckH + baseH) / 2, k);
    mW = (phW - 2 * phBezel) * turnFit;
    mH = (phH - 2 * phBezel) * turnFit;
    mRot = -90;
  }

  const sw = w - 2 * bezel;
  const sh = h - 2 * bezel;
  const mScale = mW / MOBILE_W;
  const px = (n: number) => `${n.toFixed(2)}px`;
  const num = (n: number) => n.toFixed(4);

  return {
    '--rig-y': px(lerp(vh * 0.85, 0, r) + lift),
    '--tilt': `${lerp(26, 0, r).toFixed(2)}deg`,
    '--rot': `${rot.toFixed(2)}deg`,
    '--scale': num(scale),
    '--dev-w': px(w),
    '--dev-h': px(h),
    '--radius': px(radius),
    '--bezel': px(bezel),
    '--screen-radius': px(Math.max(2, radius - bezel)),
    '--island': num(1 - seg(p, m0, m0 + 0.06)),
    '--m-scale': num(mScale),
    '--m-h': px(mH / mScale),
    '--m-rot': `${mRot}deg`,
    // Screen switch: phone layout fades to black, then the desktop app lights up (no overlap)
    '--m-o': num(1 - seg(p, m0, m0 + 0.04)),
    '--d-scale': num(Math.max(sw / DESKTOP_W, sh / DESKTOP_H)),
    '--d-o': num(seg(p, m0 + 0.05, m0 + 0.12)),
    '--neck-w': px(monW * 0.09),
    '--neck-h': px(neckH * standT),
    '--stand-top': px(h / 2 - 2),
    '--base-w': px(monW * 0.3 * Math.max(0.001, standT)),
    '--base-h': px(baseH),
    '--stand-o': num(standT),
    '--glow-o': num(0.4 + 0.6 * r),
  };
}
