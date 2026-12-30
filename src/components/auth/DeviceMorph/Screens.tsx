import { Brand, Icon, type IconName } from '../../ui';
import styles from './Screens.module.css';

/**
 * Drawings of the app's dashboard on a computer and on a phone, with sample data (same as
 * bill-pro-max-landing's AppScreens; keep the two in step). Fixed design sizes; DeviceMorph scales them.
 */
export const DESKTOP_W = 1040;
export const DESKTOP_H = 650;
export const PHONE_W = 390;

/** Lakhs per month, last 12 months. */
const BILLED = [5.2, 5.6, 6.4, 7.1, 6.2, 5.8, 6.1, 6.8, 7.2, 6.9, 7.8, 8.42];
const PROFIT = [2.2, 2.4, 2.9, 3.4, 2.7, 2.4, 2.7, 3.1, 3.4, 3.1, 3.87, 4.29];
const MONTHS = ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'];
const CHART_MAX = 9.2;

const NAV: ReadonlyArray<{ group?: string; icon: IconName; name: string; count?: string }> = [
  { icon: 'dashboard', name: 'Dashboard' },
  { group: 'Yard', icon: 'inventory', name: 'Inventory' },
  { icon: 'parties', name: 'Parties' },
  { icon: 'agreements', name: 'Agreements' },
  { group: 'Paperwork', icon: 'challans', name: 'Challans', count: '4 draft' },
  { icon: 'bills', name: 'Bills', count: '3 to bill' },
  { icon: 'notes', name: 'Notes' },
  { icon: 'payments', name: 'Transactions' },
  { icon: 'purchases', name: 'Purchases' },
  { group: 'Business', icon: 'reports', name: 'Reports' },
  { icon: 'team', name: 'Team' },
  { icon: 'calendar', name: 'Attendance' },
];

const KPIS = [
  { label: 'Profit · Nov', value: '₹4.29L', up: '11% on Oct', note: '51% of billing', hot: true },
  { label: 'Billed · Nov', value: '₹8.42L', up: '8% on Oct', note: '₹7.9L running in Dec' },
  { label: 'Collected · Nov', value: '₹6.11L', up: '5% on Oct' },
  { label: 'Cash kept · Nov', value: '₹1.93L', note: 'after ₹1.2L spent on new stock' },
];

const TOP_ITEMS = [
  { name: 'Cuplock vertical 3m', pct: 28 },
  { name: 'Ledger 2m', pct: 21 },
  { name: 'MS pipe 3m', pct: 17 },
  { name: 'Steel plank 2m', pct: 12 },
];

const AGE = [
  { days: '0–30 days', amount: '₹5.4L' },
  { days: '31–60 days', amount: '₹3.2L' },
  { days: '61–90 days', amount: '₹2.0L' },
  { days: '90+ days', amount: '₹1.2L' },
];

function Meter({ pct }: { pct: number }) {
  return (
    <svg className={styles.meter} viewBox="0 0 100 1" preserveAspectRatio="none" aria-hidden="true">
      <rect width={pct} height="1" />
    </svg>
  );
}

function AgeBar() {
  return (
    <div className={styles.ageBar}>
      {AGE.map(a => (
        <span key={a.days} />
      ))}
    </div>
  );
}

/** Billed and costs as bars, profit as a line. */
function YearChart() {
  const n = BILLED.length;
  const step = 100 / n;
  const y = (v: number) => 100 - (v / CHART_MAX) * 100;
  const line = PROFIT.map((p, i) => `${((i + 0.5) * step).toFixed(2)},${y(p).toFixed(2)}`).join(
    ' '
  );
  return (
    <>
      <svg
        className={styles.chart}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {BILLED.map((b, i) => {
          const cost = b - PROFIT[i];
          return (
            <g key={MONTHS[i]}>
              <rect
                className={styles.billed}
                x={i * step + 0.7}
                y={y(b)}
                width="3.3"
                height={100 - y(b)}
              />
              <rect
                className={styles.cost}
                x={i * step + 4.2}
                y={y(cost)}
                width="3.3"
                height={100 - y(cost)}
              />
            </g>
          );
        })}
        <polyline points={line} />
      </svg>
      <div className={styles.months}>
        {MONTHS.map(m => (
          <span key={m}>{m}</span>
        ))}
      </div>
    </>
  );
}

export function DesktopScreen() {
  return (
    <div className={styles.desktop}>
      <div className={styles.side}>
        <span className={styles.brand}>
          <Brand size="sm" />
        </span>
        {NAV.map((n, i) => (
          <div key={n.name}>
            {n.group && <span className={styles.group}>{n.group}</span>}
            <span className={i === 0 ? `${styles.nav} ${styles.navOn}` : styles.nav}>
              <Icon name={n.icon} size={15} />
              {n.name}
              {n.count && <small>{n.count}</small>}
            </span>
          </div>
        ))}
      </div>
      <div className={styles.main}>
        <div className={styles.head}>
          <span className={styles.business}>Shree Scaffolding</span>
          <span className={styles.tool}>
            <Icon name="search" size={14} />
            Search
          </span>
          <span className={`${styles.tool} ${styles.ask}`}>
            <Icon name="spark" size={14} />
            Assistant
          </span>
        </div>
        <div className={styles.alert}>
          <Icon name="bills" size={15} />3 sites not billed for November
          <strong>Review</strong>
        </div>
        <div className={styles.kpis}>
          {KPIS.map(k => (
            <div key={k.label} className={k.hot ? `${styles.card} ${styles.hot}` : styles.card}>
              <span>{k.label}</span>
              <strong>{k.value}</strong>
              {k.up && <em>▲ {k.up}</em>}
              {k.note && <span>{k.note}</span>}
            </div>
          ))}
        </div>
        <div className={styles.columns}>
          <div className={styles.card}>
            <div className={styles.cardHead}>
              <b>Profit</b>
              <span className={styles.keys}>
                <span>Billed</span>
                <span>Costs</span>
                <span>Profit</span>
              </span>
            </div>
            <p>
              <b className={styles.green}>₹36.5L</b> profit in the last 12 months
            </p>
            <div>
              <YearChart />
            </div>
          </div>
          <div className={styles.card}>
            <b>Stock at work</b>
            <p>
              <b>72%</b> on rent · ₹28.4k rent a day · 46 sites
            </p>
            <span>Top earning items</span>
            {TOP_ITEMS.map(t => (
              <div key={t.name} className={styles.item}>
                {t.name}
                <b>{t.pct}%</b>
                <Meter pct={t.pct * 3} />
              </div>
            ))}
          </div>
        </div>
        <div className={styles.card}>
          <div className={styles.cardHead}>
            <b>Money to collect</b>
            <p>
              <b className={styles.amber}>₹11.8L</b> outstanding · 91% collected
            </p>
          </div>
          <AgeBar />
          <div className={styles.ages}>
            {AGE.map(a => (
              <span key={a.days}>
                {a.days}
                <b>{a.amount}</b>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const QUICK: ReadonlyArray<{ icon: IconName; name: string }> = [
  { icon: 'arrow-right', name: 'Delivery' },
  { icon: 'arrow-left', name: 'Return' },
  { icon: 'bills', name: 'Bill' },
  { icon: 'payments', name: 'Payment' },
];

const TODO: ReadonlyArray<{ icon: IconName; name: string; count: string; tone?: 'amber' | 'red' }> =
  [
    { icon: 'bills', name: 'Not billed for Nov', count: '3 to bill', tone: 'amber' },
    { icon: 'warning', name: 'Overdue bills', count: '5', tone: 'red' },
    { icon: 'challans', name: 'Draft challans', count: '4' },
  ];

const TABS: ReadonlyArray<{ icon: IconName; name: string }> = [
  { icon: 'dashboard', name: 'Home' },
  { icon: 'search', name: 'Search' },
  { icon: 'plus', name: 'New' },
  { icon: 'spark', name: 'Assistant' },
  { icon: 'menu', name: 'Menu' },
];

function Spark() {
  const lo = Math.min(...PROFIT) * 0.6;
  const hi = Math.max(...PROFIT) / 0.92;
  const points = PROFIT.map(
    (v, i) =>
      `${((i * 100) / (PROFIT.length - 1)).toFixed(2)} ${(100 - ((v - lo) / (hi - lo)) * 100).toFixed(2)}`
  ).join(' L');
  return (
    <svg
      className={styles.spark}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path className={styles.sparkFill} d={`M${points} L100 100 L0 100Z`} />
      <path className={styles.sparkLine} d={`M${points}`} />
    </svg>
  );
}

/** Height and top space come from `--m-h` and `--m-top` (DeviceMorph leaves room for the camera). */
export function PhoneScreen() {
  return (
    <div className={styles.phone}>
      <div className={styles.phoneTop}>
        <span className={styles.logo}>SS</span>
        <span className={styles.business}>Home</span>
        <Icon name="bell" size={21} />
      </div>
      <div className={styles.phoneBody}>
        <div className={styles.card}>
          <div className={styles.segments}>
            {['Profit', 'Billed', 'Collected', 'Cash kept'].map(s => (
              <span key={s}>{s}</span>
            ))}
          </div>
          <div className={styles.big}>
            <span>Profit in November</span>
            <strong>₹4.29L</strong>
            <span>
              <em>▲ 11% on Oct</em>51% of billing
            </span>
          </div>
          <Spark />
          <div className={styles.cardHead}>
            <span>Last 12 months</span>
            <b className={styles.green}>Details</b>
          </div>
        </div>
        <div className={styles.quick}>
          {QUICK.map(q => (
            <span key={q.name}>
              <i>
                <Icon name={q.icon} size={21} />
              </i>
              {q.name}
            </span>
          ))}
        </div>
        <div className={styles.todo}>
          <span>Needs attention</span>
          <div>
            {TODO.map(t => (
              <p key={t.name}>
                <i>
                  <Icon name={t.icon} size={16} />
                </i>
                {t.name}
                <span className={t.tone && styles[t.tone]}>{t.count}</span>
                <Icon name="chevron-right" size={14} />
              </p>
            ))}
          </div>
        </div>
        <div className={styles.pair}>
          <div className={styles.card}>
            <span>To collect</span>
            <strong className={styles.amber}>₹11.8L</strong>
            <AgeBar />
            <span>91% collected</span>
          </div>
          <div className={styles.card}>
            <span>Stock on rent</span>
            <strong>72%</strong>
            <Meter pct={72} />
            <span>₹28.4k a day · 46 sites</span>
          </div>
        </div>
      </div>
      <div className={styles.tabs}>
        {TABS.map(t => (
          <span key={t.name}>
            <Icon name={t.icon} size={21} />
            {t.name}
          </span>
        ))}
      </div>
    </div>
  );
}
