import type { Agreement, Bill } from '../types';
import { fyStartIso } from './params';
import type { ReportLink } from './useReportLinks';

const dayOf = (date: string): string => date.slice(0, 10);

function nextDay(day: string): string {
  const d = new Date(`${day}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Rent check of a party from where its billing stopped to today: per site, the day after its
 * last bill (that bill itself when it already reaches today), else the first agreement; the
 * earliest of the active sites.
 */
export function rentCheckLink({
  partyId,
  bills,
  agreements,
  today,
}: {
  partyId: string;
  bills: Array<Pick<Bill, 'agreementId' | 'status' | 'billingPeriod'>>;
  agreements: Array<Pick<Agreement, 'agreementId' | 'siteCode' | 'startDate' | 'status'>>;
  today: string;
}): ReportLink {
  // A site closed long ago would stretch the dates for nothing
  const active = agreements.filter(a => a.status === 'active');
  const live = active.length > 0 ? active : agreements;
  const starts = [...new Set(live.map(a => a.siteCode))].map(siteCode => {
    const site = agreements.filter(a => a.siteCode === siteCode);
    const last = bills
      .filter(b => b.status !== 'cancelled' && site.some(a => a.agreementId === b.agreementId))
      .sort((a, b) => b.billingPeriod.end.localeCompare(a.billingPeriod.end))[0];
    if (!last) return site.map(a => dayOf(a.startDate)).sort()[0];
    const next = nextDay(dayOf(last.billingPeriod.end));
    return next <= today ? next : dayOf(last.billingPeriod.start);
  });
  const from = starts.sort()[0];
  return {
    type: 'rent-check',
    label: 'Rent check',
    params: { partyId, from: from && from <= today ? from : fyStartIso(), to: today },
  };
}
