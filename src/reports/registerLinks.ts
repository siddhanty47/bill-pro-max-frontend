import type { ReportLink } from './useReportLinks';
import { fyStartIso, todayIso } from './params';

/** The register reports narrowed to a party (and site): links for party / agreement pages */
export function registerLinks(scope: { partyId: string; siteCode?: string }): ReportLink[] {
  const params = {
    from: fyStartIso(),
    to: todayIso(),
    partyId: scope.partyId,
    ...(scope.siteCode && { siteCode: scope.siteCode }),
  };
  return [
    { type: 'sales-register', label: 'Sales register', params },
    { type: 'collections-register', label: 'Collections register', params },
    { type: 'challan-register', label: 'Challan register', params },
    { type: 'cartage-summary', label: 'Cartage summary', params: { ...params, groupBy: 'site' } },
  ];
}
