/**
 * The app's one loading motion: the brand's coin stacks, with a slow wave rolling through them.
 * `CoinLoader` is the mark itself (pages, buttons, the assistant), `CoinProgress` fills the same
 * coins as a job gets done, `CoinChart` is a chart that is still loading. All are decorative:
 * the status text or `aria-busy` lives on the element around them.
 */
import styles from './CoinLoader.module.css';

type Column = { x: number; coins: number };
type Shape = {
  columns: Column[];
  viewBox: string;
  width: number;
  height: number;
  base: number;
  step: number;
};

/** The brand mark, as in `Icon name="brand"` */
const MARK: Shape = {
  columns: [2, 3, 5].map((coins, i) => ({ x: 2.5 + i * 9.5, coins })),
  viewBox: '0 0 32 32',
  width: 8,
  height: 3.6,
  base: 24.2,
  step: 5,
};
/** Fewer, thicker coins: ten are too fine to see inside a button */
const SMALL: Shape = {
  columns: [1, 2, 3].map((coins, i) => ({ x: 2.5 + i * 9.5, coins })),
  viewBox: '1.5 4.5 29 25',
  width: 8,
  height: 5.2,
  base: 23,
  step: 7.2,
};
const CHART: Shape = {
  columns: [2, 3, 3, 5, 4, 6, 7].map((coins, i) => ({ x: 2 + i * 32, coins })),
  viewBox: '0 0 224 124',
  width: 24,
  height: 10.8,
  base: 110,
  step: 16,
};

/** One `<g>` per stack, coins bottom first: the CSS times the wave by position. */
function Stacks({ shape, filled }: { shape: Shape; filled?: number }) {
  let index = 0;
  return shape.columns.map(({ x, coins }) => (
    <g key={x}>
      {Array.from({ length: coins }, (_, row) => (
        <rect
          key={row}
          x={x}
          y={+(shape.base - row * shape.step).toFixed(1)}
          width={shape.width}
          height={shape.height}
          rx={shape.height / 2}
          data-filled={filled === undefined ? undefined : index++ < filled}
        />
      ))}
    </g>
  ));
}

/** `sm` in buttons, `md` beside a line of text, `lg` for a page or window, `xl` opening the app. */
export type CoinLoaderSize = 'sm' | 'md' | 'lg' | 'xl';
const PIXELS: Record<CoinLoaderSize, number> = { sm: 24, md: 28, lg: 56, xl: 112 };

export function CoinLoader({
  size = 'md',
  className,
}: {
  size?: CoinLoaderSize;
  /** Placement only. */
  className?: string;
}) {
  const shape = size === 'sm' ? SMALL : MARK;
  return (
    <svg
      className={[styles.rolling, className ?? ''].filter(Boolean).join(' ')}
      width={PIXELS[size]}
      height={PIXELS[size]}
      viewBox={shape.viewBox}
      fill="currentColor"
      aria-hidden="true"
    >
      <Stacks shape={shape} />
    </svg>
  );
}

/**
 * The logo as a button: still, and rolls once each time `rolls` goes up (count the presses).
 * The phone Home tab and the header logo.
 */
export function CoinMark({
  rolls,
  size,
  className,
}: {
  rolls: number;
  size: number;
  /** Placement and colour only. */
  className?: string;
}) {
  return (
    <svg
      key={rolls} // a new element starts its animation from the beginning
      className={[styles.mark, rolls > 0 ? styles.once : '', className ?? '']
        .filter(Boolean)
        .join(' ')}
      width={size}
      height={size}
      viewBox={MARK.viewBox}
      fill="currentColor"
      aria-hidden="true"
    >
      <Stacks shape={MARK} />
    </svg>
  );
}

const COINS = 10;

export type CoinProgressProps = {
  value: number;
  max: number;
  /** Accessible name, e.g. "Bill generation progress". */
  label: string;
  className?: string;
};

/** How far a job is: its ten coins fill one by one, a tenth of the work each. */
export function CoinProgress({ value, max, label, className }: CoinProgressProps) {
  const done = Math.min(Math.max(value, 0), max);
  return (
    <svg
      className={[styles.progress, className ?? ''].filter(Boolean).join(' ')}
      width={44}
      height={44}
      viewBox={MARK.viewBox}
      fill="currentColor"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={done}
    >
      <Stacks shape={MARK} filled={max > 0 ? Math.floor((done / max) * COINS) : 0} />
    </svg>
  );
}

/** A chart that is still loading: columns of coins in place of its bars. */
export function CoinChart({ className }: { className?: string }) {
  return (
    <svg
      className={[styles.rolling, styles.chart, className ?? ''].filter(Boolean).join(' ')}
      viewBox={CHART.viewBox}
      fill="currentColor"
      aria-hidden="true"
    >
      <Stacks shape={CHART} />
    </svg>
  );
}
