/**
 * Reports: every report the caller can read, grouped by category, plus the business's recent
 * runs ("Generate again" reopens one with its saved filters). Route: /reports
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGetReportCatalogQuery } from '../api/reportApi';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import {
  Card,
  DataTable,
  EmptyState,
  ErrorMessage,
  ListToolbar,
  Skeleton,
  SkeletonGroup,
  PageHeader,
  TextLink,
  type Column,
} from '../components/ui';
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
  const [query, setQuery] = useState('');
  const {
    data: catalog = [],
    isLoading,
    error,
    refetch,
  } = useGetReportCatalogQuery(
    { businessId: currentBusinessId ?? '' },
    { skip: !currentBusinessId }
  );

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = catalog.filter(
      r => !q || r.title.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)
    );
    return CATEGORIES.map(c => ({ ...c, rows: matches.filter(r => r.category === c.id) })).filter(
      g => g.rows.length > 0
    );
  }, [catalog, query]);

  return (
    <div className={styles.page}>
      <PageHeader title="Reports" />
      <ListToolbar
        noun={{ one: 'report', many: 'reports' }}
        search={{
          label: 'Search reports',
          placeholder: 'Search reports',
          value: query,
          onChange: setQuery,
        }}
      />

      {isLoading && (
        <SkeletonGroup label="Loading reports…" className={styles.loading}>
          <Skeleton shape="block" />
          <Skeleton shape="block" />
          <Skeleton shape="block" />
        </SkeletonGroup>
      )}
      {error && <ErrorMessage error={error} onRetry={refetch} />}
      {!isLoading && !error && groups.length === 0 && (
        <EmptyState title={query ? 'No reports match' : 'No reports available'} />
      )}
      {groups.map(g => (
        <Card key={g.id} title={g.label} padded={false}>
          <DataTable
            aria-label={`${g.label} reports`}
            columns={columns}
            rows={g.rows}
            rowKey={r => r.type}
            mobile={{
              title: r => <TextLink to={`/reports/${r.type}`}>{r.title}</TextLink>,
              subtitle: r => r.description,
            }}
          />
        </Card>
      ))}

      <ReportHistory onOpen={run => navigate(runUrl(run), { state: { openId: run._id } })} />
    </div>
  );
}
