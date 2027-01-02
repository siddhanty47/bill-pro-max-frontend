import type { ReactNode } from 'react';
import { Guide } from '../pictures';

export type IconName =
  | 'dashboard'
  | 'inventory'
  | 'parties'
  | 'agreements'
  | 'challans'
  | 'bills'
  | 'notes'
  | 'payments'
  | 'purchases'
  | 'team'
  | 'search'
  | 'bell'
  | 'chat'
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-right'
  | 'plus'
  | 'minus'
  | 'calendar'
  | 'close'
  | 'menu'
  | 'more'
  | 'edit'
  | 'arrow-left'
  | 'arrow-right'
  | 'arrow-up'
  | 'arrow-down'
  | 'rupee'
  | 'settings'
  | 'logout'
  | 'theme'
  | 'paperclip'
  | 'mic'
  | 'stop'
  | 'lock'
  | 'spark'
  | 'reports'
  | 'warning'
  | 'filter'
  | 'phone'
  | 'download'
  | 'share'
  | 'trash'
  | 'send'
  | 'check'
  | 'site'
  | 'copy'
  | 'ban'
  | 'refresh'
  | 'swap'
  | 'thumb-up'
  | 'thumb-down'
  | 'help'
  | 'brand';

export interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
}

// All glyphs share an 18-unit viewBox, stroke 1.5, round caps/joins.
// `brand` is the scaffold mark on a 22-unit viewBox with stroke 2.
const GLYPHS: Record<Exclude<IconName, 'brand' | 'spark'>, ReactNode> = {
  dashboard: (
    <>
      <rect x="2.5" y="2.5" width="5.5" height="5.5" rx="1.5" />
      <rect x="10" y="2.5" width="5.5" height="5.5" rx="1.5" />
      <rect x="2.5" y="10" width="5.5" height="5.5" rx="1.5" />
      <rect x="10" y="10" width="5.5" height="5.5" rx="1.5" />
    </>
  ),
  inventory: <path d="M4 2.5v13M14 2.5v13M4 6.5h10M4 11.5h10M4 6.5l10 5" />,
  parties: (
    <>
      <circle cx="7" cy="6.5" r="3" />
      <path d="M1.5 15.5c.6-2.8 2.8-4.5 5.5-4.5s4.9 1.7 5.5 4.5" />
      <path d="M12 3.6a3 3 0 0 1 0 5.8M14 11.4c1.3.6 2.2 2 2.5 4.1" />
    </>
  ),
  agreements: (
    <>
      <path d="M4 2.5h7l3 3v10H4z" />
      <path d="M6.5 8.5h5M6.5 11.5h5" />
    </>
  ),
  challans: (
    <>
      <path d="M2 5.5h9v7H2zM11 8h3l2 2.5v2h-5z" />
      <circle cx="5" cy="13.5" r="1.3" />
      <circle cx="13" cy="13.5" r="1.3" />
    </>
  ),
  bills: (
    <>
      <path d="M4 2.5h10v13l-2-1.3-1.7 1.3L8.6 14.2 7 15.5l-1.4-1.3L4 15.5z" />
      <path d="M6.5 6.5h5M6.5 9.5h3" />
    </>
  ),
  // Credit/debit note: a page with a ± mark
  notes: (
    <>
      <path d="M4 2.5h7l3 3v10H4z" />
      <path d="M6.5 8h5M9 5.5v5M6.5 12.5h5" />
    </>
  ),
  payments: (
    <>
      <rect x="2" y="4.5" width="14" height="9" rx="2" />
      <path d="M2 7.5h14" />
    </>
  ),
  purchases: (
    <>
      <path d="M2 3h2l1.8 8h7.7l1.5-5.5H4.6" />
      <path d="M7 14.5h.01M12.5 14.5h.01" />
    </>
  ),
  team: (
    <>
      <circle cx="9" cy="6" r="3" />
      <path d="M3 15.5c.7-3 3-4.8 6-4.8s5.3 1.8 6 4.8" />
    </>
  ),
  search: (
    <>
      <circle cx="8" cy="8" r="5" />
      <path d="m11.8 11.8 3.7 3.7" />
    </>
  ),
  bell: (
    <>
      <path d="M4.5 12.5V8a4.5 4.5 0 0 1 9 0v4.5l1.5 1.5H3z" />
      <path d="M7.5 15.5h3" />
    </>
  ),
  chat: <path d="M2.5 4h13v8h-7L5 14.8V12H2.5z" />,
  'chevron-down': <path d="m4 7 5 5 5-5" />,
  'chevron-left': <path d="m11 4-5 5 5 5" />,
  'chevron-right': <path d="m7 4 5 5-5 5" />,
  plus: <path d="M9 3.5v11M3.5 9h11" />,
  minus: <path d="M3.5 9h11" />,
  calendar: (
    <>
      <rect x="2.5" y="3.5" width="13" height="12" rx="2" />
      <path d="M2.5 7.5h13M6 2v3M12 2v3" />
    </>
  ),
  close: <path d="m4.5 4.5 9 9M13.5 4.5l-9 9" />,
  menu: <path d="M3 5h12M3 9h12M3 13h12" />,
  more: (
    <>
      <circle cx="4" cy="9" r="1" />
      <circle cx="9" cy="9" r="1" />
      <circle cx="14" cy="9" r="1" />
    </>
  ),
  edit: <path d="M11.5 3.5l3 3-8 8H3.5v-3zM10 5l3 3" />,
  'arrow-left': <path d="M14.5 9h-11M8 4.5 3.5 9 8 13.5" />,
  'arrow-right': <path d="M3.5 9h11M10 4.5 14.5 9 10 13.5" />,
  'arrow-up': <path d="M9 14.5v-11M4.5 8 9 3.5 13.5 8" />,
  'arrow-down': <path d="M9 3.5v11M4.5 10 9 14.5 13.5 10" />,
  rupee: <path d="M5 3.5h8M5 6.5h8M7 3.5c3 0 4 1.7 4 3.2S10 9.9 7 9.9H5l5.5 5.1" />,
  settings: (
    <>
      <path d="M2.5 5.5h13M2.5 12.5h13" />
      <circle cx="6" cy="5.5" r="1.8" />
      <circle cx="12" cy="12.5" r="1.8" />
    </>
  ),
  logout: <path d="M7.5 3H4v12h3.5M11 6l3 3-3 3M14 9H7" />,
  theme: (
    <>
      <circle cx="9" cy="9" r="6.5" />
      <path d="M9 2.5a6.5 6.5 0 0 1 0 13z" fill="currentColor" />
    </>
  ),
  paperclip: (
    <path d="M14 8.2 8.4 13.8a3.2 3.2 0 0 1-4.5-4.5l6-6a2.1 2.1 0 0 1 3 3l-6 6a1 1 0 0 1-1.4-1.4l5.3-5.3" />
  ),
  mic: (
    <>
      <rect x="6.5" y="2" width="5" height="8" rx="2.5" />
      <path d="M4 8.5a5 5 0 0 0 10 0M9 13.5V16" />
    </>
  ),
  reports: (
    <>
      <path d="M3 15.5h12" />
      <path d="M5 12.5V9M9 12.5V4.5M13 12.5V7" />
    </>
  ),
  lock: (
    <>
      <rect x="3.5" y="8" width="11" height="7.5" rx="1.5" />
      <path d="M6 8V5.5a3 3 0 0 1 6 0V8" />
    </>
  ),
  stop: <rect x="4.5" y="4.5" width="9" height="9" rx="1.5" fill="currentColor" />,
  filter: <path d="M3 5h12M5.5 9h7M7.5 13h3" />,
  phone: (
    <path d="M4.2 2.8h2.3l1.2 3.1-1.6 1.2a8.6 8.6 0 0 0 4.8 4.8l1.2-1.6 3.1 1.2v2.3a1.4 1.4 0 0 1-1.5 1.4A11.6 11.6 0 0 1 2.8 4.3a1.4 1.4 0 0 1 1.4-1.5z" />
  ),
  download: <path d="M9 3v8M5.5 7.8 9 11.3l3.5-3.5M3.5 14.8h11" />,
  share: (
    <path d="M9 11V3M6 5.8 9 2.8l3 3M4.5 8.5v5.2a1.3 1.3 0 0 0 1.3 1.3h6.4a1.3 1.3 0 0 0 1.3-1.3V8.5" />
  ),
  trash: <path d="M3.5 5h11M7 5V3.2h4V5M5 5l.6 9.8h6.8L13 5M7.6 8v4M10.4 8v4" />,
  send: <path d="M15.5 2.5 8 10M15.5 2.5l-4.8 13-2.7-5.5-5.5-2.7z" />,
  check: <path d="m3.5 9.5 3.7 3.7 7.3-8" />,
  site: (
    <path d="M9 15.8s5-4.4 5-8.3a5 5 0 0 0-10 0c0 3.9 5 8.3 5 8.3zM9 9.2a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4z" />
  ),
  copy: <path d="M6.5 6.5h8v8h-8zM11.5 6.5v-3h-8v8h3" />,
  ban: <path d="M9 15.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM4.5 4.5l9 9" />,
  refresh: (
    <path d="M14.8 8A6 6 0 0 0 4 5.6L2.8 7M3.2 10A6 6 0 0 0 14 12.4l1.2-1.4M2.8 3.6V7h3.4M15.2 14.4V11h-3.4" />
  ),
  swap: <path d="M3 6h11M11 3l3 3-3 3M15 12H4M7 9l-3 3 3 3" />,
  help: (
    <path d="M9 15.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13M7.2 7.2C7.2 5.1 10.8 5.1 10.8 7.2 10.8 8.5 9 8.6 9 10.2M9 12.5v.1" />
  ),
  'thumb-up': (
    <path d="M5.8 8v7M5.8 8l2.7-5.2a1.6 1.6 0 0 1 1.6 1.9L9.7 7h3.9a1.5 1.5 0 0 1 1.5 1.8l-.9 4.9a1.5 1.5 0 0 1-1.5 1.3H4.3a1.3 1.3 0 0 1-1.3-1.3V9.3A1.3 1.3 0 0 1 4.3 8z" />
  ),
  'thumb-down': (
    <path d="M12.2 10V3M12.2 10l-2.7 5.2a1.6 1.6 0 0 1-1.6-1.9l.4-2.3H4.4a1.5 1.5 0 0 1-1.5-1.8l.9-4.9A1.5 1.5 0 0 1 5.3 3h8.4A1.3 1.3 0 0 1 15 4.3v4.4a1.3 1.3 0 0 1-1.3 1.3z" />
  ),
  warning: (
    <>
      <path d="M9 2.5 16.25 15H1.75L9 2.5Z" />
      <path d="M9 7.25v3.5M9 12.75v.01" />
    </>
  ),
};

/**
 * The Bill Pro Max mark: three stacks of coins (2, 3, 5) rising left to right. Listed in the
 * order they stack (each column bottom-up, left to right) so `Brand` can drop them in by index.
 */
const BRAND_COINS: ReadonlyArray<readonly [number, number]> = [2.5, 12, 21.5].flatMap((x, col) =>
  Array.from({ length: [2, 3, 5][col] }, (_, i) => [x, 24.2 - i * 5] as const)
);

export function Icon({ name, size = 16, className }: IconProps) {
  if (name === 'brand') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="currentColor"
        aria-hidden="true"
        className={className}
      >
        {BRAND_COINS.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width={8} height={3.6} rx={1.8} />
        ))}
      </svg>
    );
  }
  // The assistant's own figure, drawn larger than a line icon so its face can be read
  if (name === 'spark') return <Guide mood="still" size={size + 6} className={className} />;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {GLYPHS[name]}
    </svg>
  );
}
