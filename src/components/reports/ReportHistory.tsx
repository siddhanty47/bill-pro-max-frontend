import { useState } from 'react';
import { Button, Card, DataTable, EmptyState, RowActions, SkeletonRows, useToast } from '../ui';
import type { Column } from '../ui';
import { useConfirm } from '../bulk';
import {
  useDeleteReportRunMutation,
  useGetReportRunsQuery,
  useLazyDownloadReportQuery,
} from '../../api/reportApi';
import { getErrorMessage } from '../../api/baseApi';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { isReportType, reportUi } from '../../reports/registry';
import { formatDateTime } from '../../utils/format';
import type { ReportRun, ReportType } from '../../types';

const PAGE_SIZE = 20;

const reportTitle = (run: ReportRun) =>
  isReportType(run.type) ? reportUi[run.type].title : run.type;

interface ReportHistoryProps {
  /** Only runs of this party (party page) */
  partyId?: string;
  /** Only runs of this report type (report page) */
  type?: ReportType;
  /** "Generate again": open the run's report with its saved filters */
  onOpen(run: ReportRun): void;
  title?: string;
}

/** Recent report runs of the business (deduped by report + filters), newest first */
export function ReportHistory({
  partyId,
  type,
  onOpen,
  title = 'Recent reports',
}: ReportHistoryProps) {
  const { currentBusinessId } = useCurrentBusiness();
  const businessId = currentBusinessId ?? '';
  const [page, setPage] = useState(1);
  const { data, isLoading } = useGetReportRunsQuery(
    { businessId, page, partyId, type },
    { skip: !businessId }
  );
  // Removing the last run of the last page would leave the table on a page that no longer exists
  const lastPage = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));
  if (data && page > lastPage) setPage(lastPage);
  const [download] = useLazyDownloadReportQuery();
  const [deleteRun] = useDeleteReportRunMutation();
  const toast = useToast();
  const confirm = useConfirm();

  const downloadPdf = async (run: ReportRun) => {
    if (!isReportType(run.type)) return;
    try {
      await download({
        businessId,
        type: run.type,
        params: run.params,
        format: 'pdf',
        fileName: reportUi[run.type].fileName(run.params, 'pdf'),
      }).unwrap();
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };

  const remove = (run: ReportRun) =>
    confirm.ask({
      title: 'Remove from history?',
      body: run.title,
      confirmLabel: 'Remove',
      danger: true,
      onConfirm: async () => {
        try {
          await deleteRun({ businessId, runId: run._id }).unwrap();
        } catch (err) {
          toast.show(getErrorMessage(err), 'danger');
        }
      },
    });

  const actions = (run: ReportRun) => (
    <RowActions
      primary={
        <Button size="sm" onClick={() => onOpen(run)}>
          Generate again
        </Button>
      }
      items={[
        { label: 'Download PDF', onClick: () => void downloadPdf(run) },
        { label: 'Remove from history', onClick: () => remove(run), tone: 'danger' },
      ]}
    />
  );

  const columns: Column<ReportRun>[] = [
    { key: 'type', header: 'Report', nowrap: true, render: reportTitle },
    { key: 'title', header: 'Details', render: run => run.title },
    {
      key: 'lastRunAt',
      header: 'Last run',
      nowrap: true,
      render: run => formatDateTime(run.lastRunAt),
    },
    { key: 'lastRunBy', header: 'By', hideOnMobile: true, render: run => run.lastRunBy.name },
    {
      key: 'runCount',
      header: 'Runs',
      mono: true,
      align: 'right',
      hideOnMobile: true,
      render: run => String(run.runCount),
    },
    { key: 'actions', header: 'Actions', align: 'right', nowrap: true, render: actions },
  ];

  return (
    <Card title={title} padded={false} count={data?.total}>
      {isLoading ? (
        <SkeletonRows />
      ) : (
        <DataTable
          aria-label={title}
          columns={columns}
          rows={data?.rows ?? []}
          rowKey={run => run._id}
          pagination={{
            page,
            pageSize: PAGE_SIZE,
            total: data?.total ?? 0,
            onPageChange: setPage,
          }}
          empty={<EmptyState title="No reports generated yet" />}
          mobile={{
            title: reportTitle,
            subtitle: run => run.title,
            meta: run => [formatDateTime(run.lastRunAt), run.lastRunBy.name],
            actions,
          }}
        />
      )}
      {confirm.dialog}
    </Card>
  );
}
