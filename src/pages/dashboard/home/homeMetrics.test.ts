import { beforeEach, describe, expect, it } from 'vitest';
import type { DashboardSummary, LastMonth } from '../../../types';
import {
  heroSpec,
  heroTrend,
  insightTabs,
  istMonthLong,
  istMonthStart,
  readHeroMetric,
  readInsightTab,
  saveHeroMetric,
  saveInsightTab,
  sparkValues,
} from './homeMetrics';

const now = new Date('2026-12-24T20:00:00Z'); // 25 Dec 01:30 in India

beforeEach(() => localStorage.clear());

describe('heroSpec / heroTrend', () => {
  const lastMonth: LastMonth = {
    billed: { value: 1, previous: 0 },
    collected: { value: 2, previous: 0 },
    profit: { value: 3, previous: 0 },
    cashKept: { value: 4, previous: 0 },
    stockBought: 0,
  };
  it('maps each metric to its series, point key and insight tab', () => {
    expect(heroSpec('billed')).toMatchObject({ series: 'billing', key: 'billed', tab: 'collect' });
    expect(heroSpec('cash')).toMatchObject({ series: 'cash', key: 'kept', tab: 'cash' });
  });
  it("reads last month's figure for the metric", () => {
    expect(heroTrend(lastMonth, 'profit').value).toBe(3);
    expect(heroTrend(lastMonth, 'cash').value).toBe(4);
    expect(heroTrend(lastMonth, 'collected').value).toBe(2);
  });
});

describe('remembered choices', () => {
  it('defaults to profit and remembers the metric', () => {
    expect(readHeroMetric()).toBe('profit');
    saveHeroMetric('cash');
    expect(readHeroMetric()).toBe('cash');
  });
  it('ignores a stored value that is not a metric', () => {
    localStorage.setItem('bpm.home.metric', 'steel');
    expect(readHeroMetric()).toBe('profit');
  });
  it('remembers the insight tab only while it is available', () => {
    saveInsightTab('stock');
    expect(readInsightTab(['profit', 'stock'])).toBe('stock');
    expect(readInsightTab(['profit', 'cash'])).toBe('profit');
  });
});

describe('insightTabs', () => {
  it('shows only tabs with data', () => {
    const s = { aging: { buckets: [], total: 0, advances: 0 }, onRentPct: 10 } as DashboardSummary;
    expect(insightTabs(s).map(t => t.id)).toEqual(['collect', 'stock']);
  });
  it('shows clients for income alone', () => {
    const s = { incomeSplit: {} } as DashboardSummary;
    expect(insightTabs(s).map(t => t.id)).toEqual(['clients']);
  });
});

describe('months in India', () => {
  it('uses the Indian date', () => {
    expect(istMonthStart(0, now)).toBe('2026-12-01');
    expect(istMonthStart(-1, new Date('2027-01-01T00:00:00+05:30'))).toBe('2026-12-01');
    expect(istMonthLong(-1, now)).toBe('November');
  });
});

describe('sparkValues', () => {
  it('drops the running month and keeps the last 12 full months', () => {
    const points = Array.from({ length: 14 }, (_, i) => ({
      t: istMonthStart(i - 13, now),
      v: i,
    }));
    expect(sparkValues(points, 'v', now)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
  it('reads a missing value as 0', () => {
    expect(sparkValues([{ t: '2026-10-01' }], 'v', now)).toEqual([0]);
  });
});
