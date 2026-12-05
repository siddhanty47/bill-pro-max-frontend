import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Button, Card, ErrorMessage, Spinner, useToast } from '../ui';
import { useLazyDownloadReportQuery, useLazyGetReportDataQuery } from '../../api/reportApi';
import { getErrorMessage } from '../../api/baseApi';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { reportUi } from '../../reports/registry';

import type { ReportFileFormat, ReportParams, ReportType } from '../../types';
import styles from './ReportRunner.module.css';

interface ReportRunnerProps {
  type: ReportType;
  params: ReportParams;
  onParamsChange(next: ReportParams): void;
  /** Inside a party page: the party is fixed and its picker hidden */
  lockedPartyId?: string;
  /** Preview once on mount when the filters are complete ("Generate again", deep links) */
  autoRun?: boolean;
  /** Card title; defaults to the report title */
  title?: string;
}

const DOWNLOAD_LABEL: Record<ReportFileFormat, string> = {
  pdf: 'Download PDF',
  csv: 'Download CSV',
  xlsx: 'Download Excel',
};

/** One report: its filters, Preview, one download button per format, and the on-screen preview */
export function ReportRunner({
  type,
  params,
  onParamsChange,
  lockedPartyId,
  autoRun = false,
  title,
}: ReportRunnerProps) {
  const def = reportUi[type];
  const { currentBusinessId } = useCurrentBusiness();
  const toast = useToast();
  const reasonId = useId();

  // Defaults (e.g. today's date) fill what the URL leaves out; the party lock always wins
  const effective = useMemo(
    () => ({
      ...def.defaults?.(),
      ...params,
      ...(lockedPartyId && { partyId: lockedPartyId }),
    }),
    [def, params, lockedPartyId]
  );
  const missing = def.missing(effective);
  const ready = Boolean(currentBusinessId) && missing.length === 0;

  const [runPreview, preview] = useLazyGetReportDataQuery();
  const [runDownload] = useLazyDownloadReportQuery();
  const [downloading, setDownloading] = useState<ReportFileFormat | null>(null);

  const args = { businessId: currentBusinessId ?? '', type, params: effective };

  const autoRan = useRef(false);
  useEffect(() => {
    if (!autoRun || autoRan.current || !ready) return;
    autoRan.current = true;
    void runPreview(args);
    // run once per mount, with the filters it was opened with
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun, ready]);

  const download = async (format: ReportFileFormat) => {
    setDownloading(format);
    try {
      await runDownload({ ...args, format, fileName: def.fileName(effective, format) }).unwrap();
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    } finally {
      setDownloading(null);
    }
  };

  const reason = missing.length > 0 ? `Pick: ${missing.join(', ')}` : null;
  const describedBy = reason ? reasonId : undefined;
  const { Fields, Preview } = def;

  return (
    <div className={styles.runner}>
      <Card title={title ?? def.title}>
        <Fields params={effective} onChange={onParamsChange} lockedPartyId={lockedPartyId} />
        <div className={styles.actions}>
          <Button
            onClick={() => void runPreview(args)}
            loading={preview.isFetching}
            disabled={!ready}
            aria-describedby={describedBy}
          >
            Preview
          </Button>
          {def.formats.map(format => (
            <Button
              key={format}
              variant={format === 'pdf' ? 'primary' : 'secondary'}
              onClick={() => void download(format)}
              loading={downloading === format}
              disabled={!ready}
              aria-describedby={describedBy}
            >
              {DOWNLOAD_LABEL[format]}
            </Button>
          ))}
          {reason && (
            <span id={reasonId} className={styles.reason}>
              {reason}
            </span>
          )}
        </div>
      </Card>
      {preview.isFetching && !preview.data && <Spinner />}
      {preview.isError && !preview.isFetching && (
        <ErrorMessage error={preview.error} onRetry={() => void runPreview(args)} />
      )}
      {preview.data && !preview.isError && <Preview data={preview.data} />}
    </div>
  );
}
