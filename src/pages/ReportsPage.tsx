/**
 * Reports: one tab per category of the reports the caller can read, then Recent, the business's
 * runs ("Generate again" reopens one with its saved filters). Route: /reports?tab=
 */
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useGetReportCatalogQuery } from '../api/reportApi';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import {
  Card,
  DataTable,
  EmptyState,
  ErrorMessage,
  ListToolbar,
  TextLink,
  type Column,
} from '../components/ui';
import { ListPage } from '../components/ListPage';
import { ReportHistory } from '../components/reports/ReportHistory';
import { runUrl } from '../reports/params';
import type { ReportCatalogEntry, ReportCategory } from '../types';
import styles from './ReportsPage.module.css';

const CATEGORIES: { id: ReportCategory; label: string }[] = [
  { id: 'parties', label: 'Parties' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'sales', label: 'Sales' },
  { id: 'payments', label: 'Payments' },
  { id: 'challans', label: 'Challans' },
];
const RECENT = { id: 'recent', label: 'Recent' };

const columns: Column<ReportCatalogEntry>[] = [
  {
    key: 'title',
    header: 'Report',
    nowrap: true,
    render: r => <TextLink to={`/reports/${r.type}`}>{r.title}</TextLink>,
  },
  { key: 'description', header: 'What it shows', render: r => r.description },
];

export function ReportsPage() {
  const { currentBusinessId } = useCurrentBusiness();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const {
    data: catalog,
    isLoading,
    error,
    refetch,
  } = useGetReportCatalogQuery(
    { businessId: currentBusinessId ?? '' },
    { skip: !currentBusinessId }
  );

  // Until the catalog is here every category has its tab, so the frame does not jump
  const categories = CATEGORIES.filter(c => !catalog || catalog.some(r => r.category === c.id));
  const tabs = categories.length > 0 ? [...categories, RECENT] : [];
  const active = tabs.find(t => t.id === searchParams.get('tab')) ?? tabs[0];

  // A search looks through every category; without one, only the open tab's reports show
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = (catalog ?? []).filter(
      r => !q || r.title.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)
    );
    return CATEGORIES.filter(c => q || c.id === active?.id)
      .map(c => ({ ...c, rows: rows.filter(r => r.category === c.id) }))
      .filter(g => g.rows.length > 0);
  }, [catalog, query, active?.id]);

  const changeTab = (id: string) => {
    setQuery('');
    setSearchParams(id === tabs[0].id ? {} : { tab: id }, { replace: true });
  };

  const table = (label: string, rows: ReportCatalogEntry[]) => (
    <DataTable
      aria-label={`${label} reports`}
      loading={isLoading && 'Loading reports…'}
      columns={columns}
      rows={rows}
      rowKey={r => r.type}
      onRowClick={r => navigate(`/reports/${r.type}`)}
      mobile={{
        title: r => <TextLink to={`/reports/${r.type}`}>{r.title}</TextLink>,
        subtitle: r => r.description,
      }}
    />
  );

  const list = () => {
    if (error) return <ErrorMessage error={error} onRetry={refetch} />;
    if (isLoading)
      return (
        <Card padded={false} flush>
          {table(active?.label ?? 'All', [])}
        </Card>
      );
    if (groups.length === 0)
      return <EmptyState title={query ? 'No reports match' : 'No reports available'} />;
    return groups.map(g => (
      <Card key={g.id} title={query.trim() ? g.label : undefined} padded={false} flush>
        {table(g.label, g.rows)}
      </Card>
    ));
  };

  return (
    <ListPage
      title="Reports"
      idPrefix="reports"
      tabs={tabs}
      activeTab={active?.id}
      onTabChange={changeTab}
    >
      {active?.id === RECENT.id ? (
        <ReportHistory onOpen={run => navigate(runUrl(run), { state: { openId: run._id } })} />
      ) : (
        <>
          <ListToolbar
            noun={{ one: 'report', many: 'reports' }}
            search={{
              label: 'Search reports',
              placeholder: 'Search all reports',
              value: query,
              onChange: setQuery,
            }}
          />
          <div className={styles.groups}>{list()}</div>
        </>
      )}
    </ListPage>
  );
}
