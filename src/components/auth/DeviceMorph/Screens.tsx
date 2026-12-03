import { Brand as KitBrand } from '../../ui';
import styles from './DeviceMorph.module.css';

const BARS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8', 'h9', 'h10', 'h11', 'h12'] as const;

const OVERDUE = [
  { no: 'B-128', party: 'Sharma Builders', amt: '₹48,200', late: '42 days' },
  { no: 'B-131', party: 'Patil Constructions', amt: '₹36,750', late: '28 days' },
  { no: 'B-137', party: 'Kale Infra', amt: '₹19,400', late: '12 days' },
];

const KPIS = [
  { label: 'Billed this month', value: '₹8,42,300', note: '+8% on Oct' },
  { label: 'Collected this month', value: '₹6,10,500', note: '+5% on Oct' },
  { label: 'Rent per day', value: '₹28,450', note: 'across 46 sites' },
  { label: 'Stock on rent', value: '72%', note: 'of 14,280 pieces' },
  { label: 'Active sites', value: '46', note: '3 new this month' },
];

const STOCK = [
  { item: 'Cuplock vertical 3m', pct: 88, cls: 'w88' },
  { item: 'Ledger 2m', pct: 78, cls: 'w78' },
  { item: 'MS pipe 3m', pct: 68, cls: 'w68' },
  { item: 'Steel plank 2m', pct: 63, cls: 'w63' },
  { item: 'Coupler', pct: 55, cls: 'w55' },
] as const;

const NAV = ['Dashboard', 'Challans', 'Bills', 'Payments', 'Parties', 'Inventory', 'Reports'];

function Bars() {
  return (
    <div className={styles.bars}>
      {BARS.map(b => (
        <span key={b} className={styles[b]} />
      ))}
    </div>
  );
}

function Brand() {
  return (
    <span className={styles.brand}>
      <KitBrand size="sm" />
    </span>
  );
}

function Kpi({ label, value, note }: (typeof KPIS)[number]) {
  return (
    <div className={styles.kpi}>
      <span>{label}</span>
      <strong>{value}</strong>
      <i>{note}</i>
    </div>
  );
}

/** The dashboard as it looks on a phone (390 px wide design). Decorative copy of the real screen. */
export function MobileScreen() {
  return (
    <div className={styles.m}>
      <div className={styles.mTop}>
        <Brand />
        <span className={styles.avatar}>SY</span>
      </div>
      <div className={styles.mBody}>
        <p className={styles.mTitle}>Dashboard</p>
        <div className={styles.mKpis}>
          {KPIS.slice(0, 4).map(k => (
            <Kpi key={k.label} {...k} />
          ))}
        </div>
        <div className={styles.card}>
          <p className={styles.cardTitle}>
            Billed vs collected<small>Last 12 months</small>
          </p>
          <Bars />
        </div>
        <div className={styles.card}>
          <p className={styles.cardTitle}>Overdue bills</p>
          {OVERDUE.map(o => (
            <div key={o.no} className={styles.row}>
              <span>
                <code>{o.no}</code>
                {o.party}
              </span>
              <span>
                <em>{o.amt}</em>
                <span className={styles.late}>{o.late}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className={styles.tabs}>
        {['Home', 'Challans', 'Bills', 'Parties', 'More'].map((t, i) => (
          <span key={t} className={i === 0 ? styles.tabOn : undefined}>
            {t}
          </span>
        ))}
      </div>
    </div>
  );
}

/** The app's dashboard on a desktop (1280 × 800 design). */
export function DesktopScreen() {
  return (
    <div className={styles.d}>
      <div className={styles.dSide}>
        <Brand />
        {NAV.map((n, i) => (
          <span key={n} className={i === 0 ? `${styles.nav} ${styles.navOn}` : styles.nav}>
            {n}
          </span>
        ))}
      </div>
      <div className={styles.dMain}>
        <div className={styles.dHead}>
          <p className={styles.dTitle}>Dashboard</p>
          <div className={styles.chips}>
            <span>This month</span>
            <span>All sites</span>
          </div>
        </div>
        <div className={styles.dKpis}>
          {KPIS.map(k => (
            <Kpi key={k.label} {...k} />
          ))}
        </div>
        <div className={styles.dGrid}>
          <div className={styles.card}>
            <p className={styles.cardTitle}>
              Billed vs collected<small>Last 12 months</small>
            </p>
            <Bars />
          </div>
          <div className={styles.card}>
            <p className={styles.cardTitle}>
              Stock<small>Share of each item out at sites</small>
            </p>
            <div className={styles.stock}>
              {STOCK.map(s => (
                <div key={s.item}>
                  <p>
                    {s.item}
                    <em>{s.pct}%</em>
                  </p>
                  <div className={styles.meter}>
                    <span className={styles[s.cls]} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className={styles.dGrid}>
          <div className={styles.card}>
            <p className={styles.cardTitle}>Overdue bills</p>
            {OVERDUE.slice(0, 2).map(o => (
              <div key={o.no} className={styles.row}>
                <span>
                  <code>{o.no}</code>
                  {o.party}
                </span>
                <span>
                  <em>{o.amt}</em>
                  <span className={styles.late}>{o.late}</span>
                </span>
              </div>
            ))}
          </div>
          <div className={styles.card}>
            <p className={styles.cardTitle}>Today</p>
            <div className={styles.row}>
              <span>Challans in</span>
              <em>14</em>
            </div>
            <div className={styles.row}>
              <span>Bills sent</span>
              <em>9</em>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
