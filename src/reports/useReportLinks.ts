import { useNavigate } from 'react-router-dom';
import { useGetReportCatalogQuery } from '../api/reportApi';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import type { ActionItem } from '../components/ui';
import type { ReportParams, ReportType } from '../types';
import { reportUrl } from './params';

export interface ReportLink {
  type: ReportType;
  label: string;
  /** One or two words for an action tile */
  short?: string;
  params?: ReportParams;
}

/**
 * Menu items that open reports with filters set, for pages where the data lives. Only the
 * reports the caller can run (the catalog) are returned, so a role without access sees none.
 */
export function useReportLinks(links: ReportLink[]): ActionItem[] {
  const { currentBusinessId } = useCurrentBusiness();
  const navigate = useNavigate();
  const { data: catalog = [] } = useGetReportCatalogQuery(
    { businessId: currentBusinessId ?? '' },
    { skip: !currentBusinessId }
  );
  const allowed = new Set(catalog.map(r => r.type));
  return links
    .filter(l => allowed.has(l.type))
    .map(l => ({
      id: `report-${l.type}`,
      label: l.label,
      short: l.short,
      icon: 'reports' as const,
      onSelect: () => navigate(reportUrl(l.type, l.params ?? {})),
    }));
}
