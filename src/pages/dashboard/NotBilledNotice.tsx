/**
 * @file Not billed reminder
 * @description Dashboard notice from the 1st of a month while last month still has sites with
 * days no bill covers (and no skip). Gone once each is billed or skipped.
 */

import { useGetNavCountsQuery } from '../../api/dashboardApi';
import { Notice, TextLink } from '../../components/ui';
import { lastIstMonth, monthLabel } from '../bills/notBilled/notBilledFormat';

export function NotBilledNotice({ businessId }: { businessId: string }) {
  const { data } = useGetNavCountsQuery(businessId, { skip: !businessId });
  const count = data?.notBilledLastMonth ?? 0;
  if (count === 0) return null;
  const month = lastIstMonth();
  return (
    <Notice tone="warning">
      {count} {count === 1 ? 'site' : 'sites'} not billed for {monthLabel(month).split(' ')[0]} ·{' '}
      <TextLink to={`/bills?tab=not-billed&month=${month}`}>Review</TextLink>
    </Notice>
  );
}
