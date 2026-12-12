import { useSelector } from 'react-redux';
import { useGetAssistantJobPhotoQuery } from '../../../api/assistantApi';
import type { RootState } from '../../../store';
import type { AssistantJob, AssistantJobItem, AssistantScanResult } from '../../../types';
import { formatDate } from '../../../utils/format';
import { DocNumber, Dot, NotAdded, Notice, StatusChip } from '../../ui';
import styles from './ScanReview.module.css';

export interface ScanReviewProps {
  job: AssistantJob;
}

const scanOf = (item: AssistantJobItem): AssistantScanResult | null =>
  item.status === 'done' && item.result ? (item.result as unknown as AssistantScanResult) : null;

/** "Prop 2x2 × 4, Jack × 2"; an unmatched line keeps the text read off the photo with "?". */
function itemsLine(scan: AssistantScanResult): string {
  return scan.draft.items
    .map(i => `${i.itemId ? i.itemName : `${i.readAs ?? i.itemName}?`} × ${i.quantity}`)
    .join(', ');
}

/**
 * The scanned photos of a `challanScan` job, one row each: the photo, the number it will get,
 * party · site, date and type, the items, and anything to check (where the photo and what the
 * user said disagree). Rows that need nothing say Ready. Creating them is a later step.
 */
export function ScanReview({ job }: ScanReviewProps) {
  const scanned = job.items.filter(i => i.status === 'done');
  const failed = job.items.filter(i => i.status === 'failed');
  const ready = scanned.filter(i => scanOf(i)?.ready).length;
  const toCheck = scanned.length - ready;

  return (
    <div className={styles.review}>
      <p className={styles.summary}>
        <span className="mono">{scanned.length}</span> {scanned.length === 1 ? 'photo' : 'photos'}{' '}
        scanned: <span className="mono">{ready}</span> ready,{' '}
        <span className="mono">{toCheck}</span> to check
        {failed.length > 0 && (
          <>
            , <span className="mono">{failed.length}</span> failed
          </>
        )}
      </p>
      <ul className={styles.rows} aria-label="Scanned challans">
        {scanned.map(item => (
          <ScanRow key={item.key} jobId={job.jobId} item={item} />
        ))}
      </ul>
      {failed.length > 0 && (
        <Notice tone="warning" title="Could not scan">
          <ul className={styles.list}>
            {failed.map(i => (
              <li key={i.key}>
                {i.label}: {i.error}
              </li>
            ))}
          </ul>
        </Notice>
      )}
    </div>
  );
}

function ScanRow({ jobId, item }: { jobId: string; item: AssistantJobItem }) {
  const scan = scanOf(item)!;
  const { draft } = scan;
  const site = scan.siteCode ?? draft.siteAddress;

  return (
    <li className={styles.row}>
      <Thumb jobId={jobId} item={item} />
      <div className={styles.body}>
        <div className={styles.line}>
          <span className={styles.title}>
            <Dot tone={draft.type === 'delivery' ? 'info' : 'warning'} />
            {scan.challanNumber ? <DocNumber value={scan.challanNumber} /> : item.label}
          </span>
          <StatusChip
            status={scan.ready ? 'ready' : 'check'}
            tone={scan.ready ? 'success' : 'warning'}
          >
            {scan.ready ? 'Ready' : 'Check'}
          </StatusChip>
        </div>
        <div className={styles.meta}>
          {scan.partyName ?? draft.partyName ?? <NotAdded>No party</NotAdded>}
          {site && <> · {site}</>}
          {' · '}
          {draft.date ? formatDate(draft.date) : <NotAdded>No date</NotAdded>}
          {' · '}
          {draft.type === 'delivery' ? 'Delivery' : 'Return'}
        </div>
        {draft.items.length > 0 && <div className={styles.items}>{itemsLine(scan)}</div>}
        {scan.conflicts.length > 0 && (
          <ul className={styles.conflicts}>
            {scan.conflicts.map(c => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

/** The photo, loaded with the user's token; opens full size in a new tab. */
function Thumb({ jobId, item }: { jobId: string; item: AssistantJobItem }) {
  const businessId = useSelector((s: RootState) => s.auth.currentBusinessId);
  const { data: src } = useGetAssistantJobPhotoQuery(
    { businessId: businessId ?? '', jobId, key: item.key },
    { skip: !businessId }
  );
  if (!src) return <span className={styles.thumbEmpty} aria-hidden="true" />;
  return (
    <a href={src} target="_blank" rel="noreferrer" className={styles.thumbLink}>
      <img src={src} alt={item.label} className={styles.thumb} />
    </a>
  );
}
