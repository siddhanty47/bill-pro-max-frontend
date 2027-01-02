/**
 * @file Over the app after setup: the assistant gets small, flies in a curve to its button and goes
 * in. The button lights up and says what it is for. With less motion only the light and the words.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { Guide } from '../pictures';
import { Button } from '../ui';
import { endFlight, onFlight, waitingFlight, type FlightFrom } from './flight';
import { ease, pathOf, pointAt } from './path';
import { burst, Stars, trail, type Point } from './stars';
import styles from './FlightLayer.module.css';

const SIZE = 160;
/** A small bow before it goes */
const BOW_MS = 420;
const FLY_MS = 1750;
/** The page may still be loading */
const FIND_MS = 3000;
const HINT_AFTER_MS = 900;
const GLOW = 'data-glow';

const button = (): HTMLElement | undefined =>
  [...document.querySelectorAll<HTMLElement>('[data-look="assistant"]')].find(
    b => b.getClientRects().length > 0
  );

export function FlightLayer() {
  const from = useSyncExternalStore(onFlight, waitingFlight, () => null);
  return from && <Flight from={from} />;
}

type Landed = { x: number; y: number; width: number; height: number };

function Flight({ from }: { from: FlightFrom }) {
  const still = useMediaQuery('(prefers-reduced-motion: reduce)');
  const canvas = useRef<HTMLCanvasElement>(null);
  const figure = useRef<HTMLDivElement>(null);
  const [landed, setLanded] = useState<Landed>();
  const [hint, setHint] = useState(false);

  useEffect(() => {
    const stars = new Stars(canvas.current!);
    let frame = 0;
    let timer = 0;
    let target: HTMLElement | undefined;
    const began = performance.now();

    const land = () => {
      const box = target!.getBoundingClientRect();
      target!.setAttribute(GLOW, '');
      if (!still) stars.add(burst(box.left + box.width / 2, box.top + box.height / 2));
      setLanded({ x: box.left, y: box.top, width: box.width, height: box.height });
      timer = window.setTimeout(() => setHint(true), still ? 0 : HINT_AFTER_MS);
    };

    const fly = () => {
      const box = target!.getBoundingClientRect();
      const to = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      const path = pathOf(from, to, window.innerWidth, window.innerHeight);
      const big = from.size / SIZE;
      const start = performance.now();
      let last: Point = from;
      const move = (at: Point, x: number, y: number, turn: number) => {
        figure.current!.style.transform = `translate(${at.x - SIZE / 2}px, ${at.y - SIZE / 2}px) scale(${x}, ${y}) rotate(${turn}deg)`;
      };
      const step = (now: number) => {
        const passed = now - start;
        if (passed < BOW_MS) {
          const bow = Math.sin((Math.max(0, passed) / BOW_MS) * Math.PI);
          move(
            { x: from.x, y: from.y + bow * 14 },
            big * (1 + bow * 0.08),
            big * (1 - bow * 0.14),
            0
          );
        } else {
          const t = Math.min(1, (passed - BOW_MS) / FLY_MS);
          const p = ease(t);
          const at = pointAt(path, p);
          const scale = big * (1 - p) * (1 - p * 0.25) + 0.15 * p;
          move(at, scale, scale, (Math.max(0, p - 0.55) / 0.45) * 540);
          stars.add(trail(last, at, scale));
          last = at;
          if (t === 1) {
            land();
            return;
          }
        }
        frame = requestAnimationFrame(step);
      };
      step(start);
    };

    const find = (now: number) => {
      target = button();
      if (target) {
        if (still) land();
        else fly();
      } else if (now - began > FIND_MS) endFlight();
      else frame = requestAnimationFrame(find);
    };
    frame = requestAnimationFrame(find);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      stars.stop();
      target?.removeAttribute(GLOW);
    };
  }, [from, still]);

  // A tap on the button itself is the best answer to the hint
  useEffect(() => {
    if (!hint) return;
    const close = (e: MouseEvent) => {
      if ((e.target as Element).closest('[data-look="assistant"]')) endFlight();
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [hint]);

  const below = landed && landed.y < window.innerHeight / 2;
  return (
    <div className={styles.layer}>
      <canvas ref={canvas} className={styles.stars} aria-hidden="true" />
      {!landed && !still && (
        <div
          ref={node => {
            figure.current = node;
            if (node && !node.style.transform) {
              node.style.transform = `translate(${from.x - SIZE / 2}px, ${from.y - SIZE / 2}px) scale(${from.size / SIZE})`;
            }
          }}
          className={styles.figure}
        >
          <Guide mood="happy" />
        </div>
      )}
      {hint && landed && (
        <div
          className={styles.hint}
          role="status"
          data-side={below ? 'below' : 'above'}
          ref={node => {
            node?.style.setProperty('--at-x', `${landed.x + landed.width / 2}px`);
            node?.style.setProperty(
              '--at-y',
              `${below ? landed.y + landed.height : window.innerHeight - landed.y}px`
            );
          }}
        >
          <p>
            <b>I live here now.</b> Tap me any time to ask a question, add a challan from a photo or
            make a bill.
          </p>
          <Button size="sm" onClick={endFlight}>
            OK
          </Button>
        </div>
      )}
    </div>
  );
}
