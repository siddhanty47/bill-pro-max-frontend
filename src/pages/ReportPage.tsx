/**
 * One report: its filters (kept in the URL, so a link reopens it), preview, PDF/CSV and its own
 * run history. `?run=1` previews on open ("Generate again"). Route: /reports/:type
 */
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button, EmptyState, PageHeader } from '../components/ui';
import { ReportRunner } from '../components/reports/ReportRunner';
import { ReportHistory } from '../components/reports/ReportHistory';
import { isReportType, reportUi } from '../reports/registry';
import { paramsFromSearch, paramsToSearch, runUrl } from '../reports/params';
import type { ReportParams } from '../types';
import styles from './ReportsPage.module.css';

const backToReports = (
  <Button variant="ghost" icon="arrow-left" to="/reports">
    All reports
  </Button>
);

export function ReportPage() {
  const { type = '' } = useParams<{ type: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  if (!isReportType(type)) {
    return (
      <div className={styles.page}>
        <PageHeader title="Reports" actions={backToReports} />
        <EmptyState title="Report not found" />
      </div>
    );
  }

  const params = paramsFromSearch(searchParams);
  const openId = (location.state as { openId?: string } | null)?.openId ?? 'form';
  const setParams = (next: ReportParams) =>
    setSearchParams(paramsToSearch(next), { replace: true, state: location.state });

  return (
    <div className={styles.page}>
      <PageHeader title={reportUi[type].title} actions={backToReports} />
      <ReportRunner
        key={openId}
        type={type}
        params={params}
        onParamsChange={setParams}
        autoRun={searchParams.get('run') === '1'}
        title="Filters"
      />
      <ReportHistory
        type={type}
        title="Recent runs"
        onOpen={run => navigate(runUrl(run), { state: { openId: `${run._id}:${Date.now()}` } })}
      />
    </div>
  );
}
