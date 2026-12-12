import { useState, type ReactNode } from 'react';
import { useSelector } from 'react-redux';
import { getErrorMessage } from '../../../api/baseApi';
import {
  useCreateChallansFromScanMutation,
  useGetAssistantJobPhotoQuery,
} from '../../../api/assistantApi';
import type { RootState } from '../../../store';
import type { AssistantJob, AssistantJobItem, AssistantScanResult } from '../../../types';
import { formatDate } from '../../../utils/format';
import { Button, Checkbox, DocNumber, Dot, NotAdded, Notice, StatusChip } from '../../ui';
import { ScanRowDialog } from './ScanRowDialog';
import { canCreate } from './scanRows';
import styles from './ScanReview.module.css';

export interface ScanReviewProps {
  job: AssistantJob;
  /** Called after an in-app link is followed (the panel closes on phones). */
  onNavigate?: () => void;
  /** Progress of the latest create run, shown under the list. */
  followUp?: ReactNode;
}

const scanOf = (item: AssistantJobItem): AssistantScanResult | null =>
  item.status === 'done' && item.result ? (item.result as unknown as AssistantScanResult) : null;

/** "Prop 2x2 × 4, Jack × 2"; an unmatched line keeps the text read off the photo with "?". */
function itemsLine(scan: AssistantScanResult): string {
  return scan.draft.items
    .map(i => `${i.itemId ? i.itemName : `${i.readAs ?? i.itemName}?`} × ${i.quantity}`)
    .join(', ');
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/**
 * The scanned photos of a `challanScan` job, one row each: the photo, the number it will get,
 * party · site, date and type, the items, and anything to check. Ready rows start ticked; a row
 * can be edited, and the ticked ones are created in the background ("Create N challans").
 */
export function ScanReview({ job, onNavigate, followUp }: ScanReviewProps) {
  const businessId = useSelector((s: RootState) => s.auth.currentBusinessId) ?? '';
  const [create, { isLoading: creating }] = useCreateChallansFromScanMutation();
  const scanned = job.items.filter(i => i.status === 'done');
  const failed = job.items.filter(i => i.status === 'failed');
  const ready = scanned.filter(i => scanOf(i)?.ready).length;
  const toCheck = scanned.length - ready;

  const [picked, setPicked] = useState<Set<string>>(
    () => new Set(scanned.filter(i => scanOf(i)?.ready && canCreate(scanOf(i))).map(i => i.key))
  );
  const [editing, setEditing] = useState<AssistantJobItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Only rows that can still be created count
  const keys = scanned.filter(i => picked.has(i.key) && canCreate(scanOf(i))).map(i => i.key);
  const toggle = (key: string, on: boolean) =>
    setPicked(prev => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const createPicked = async () => {
    setError(null);
    try {
      await create({ businessId, jobId: job.jobId, keys }).unwrap();
      setPicked(new Set());
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className={styles.review}>
      <p className={styles.summary}>
        <span className="mono">{scanned.length}</span> {plural(scanned.length, 'photo', 'photos')}{' '}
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
          <ScanRow
            key={item.key}
            jobId={job.jobId}
            item={item}
            picked={picked.has(item.key)}
            onPick={on => toggle(item.key, on)}
            onEdit={() => setEditing(item)}
            onNavigate={onNavigate}
          />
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
      {error && <Notice tone="danger">{error}</Notice>}
      {scanned.some(i => canCreate(scanOf(i))) && (
        <div className={styles.footer}>
          <Button
            variant="primary"
            disabled={!keys.length}
            loading={creating}
            onClick={() => void createPicked()}
          >
            Create {keys.length} {plural(keys.length, 'challan', 'challans')}
          </Button>
        </div>
      )}
      {followUp}
      {editing && (
        <ScanRowDialog
          jobId={job.jobId}
          rowKey={editing.key}
          label={editing.label}
          scan={scanOf(editing)!}
          onClose={() => setEditing(null)}
          onSaved={isReady => toggle(editing.key, isReady)}
        />
      )}
    </div>
  );
}

interface ScanRowProps {
  jobId: string;
  item: AssistantJobItem;
  picked: boolean;
  onPick: (on: boolean) => void;
  onEdit: () => void;
  onNavigate?: () => void;
}

function ScanRow({ jobId, item, picked, onPick, onEdit, onNavigate }: ScanRowProps) {
  const scan = scanOf(item)!;
  const { draft } = scan;
  const site = scan.siteCode ?? draft.siteAddress;
  const creatable = canCreate(scan);
  const locked = Boolean(scan.createdChallanId || scan.createJobId);

  return (
    <li className={styles.row}>
      <div className={styles.pick}>
        <Checkbox
          aria-label={`Create ${item.label}`}
          checked={creatable && picked}
          disabled={!creatable}
          onChange={e => onPick(e.target.checked)}
        />
        <Thumb jobId={jobId} item={item} />
      </div>
      <div className={styles.body}>
        <div className={styles.line}>
          <span className={styles.title}>
            <Dot tone={draft.type === 'delivery' ? 'info' : 'warning'} />
            {scan.challanNumber ? <DocNumber value={scan.challanNumber} /> : item.label}
          </span>
          <RowStatus scan={scan} />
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
        {scan.createdChallanId && scan.createdChallanNumber ? (
          <span className={styles.created} onClickCapture={onNavigate}>
            Created{' '}
            <DocNumber
              value={scan.createdChallanNumber}
              to={`/challans/${scan.createdChallanId}`}
            />
          </span>
        ) : (
          !locked && (
            <div>
              <Button size="sm" variant="ghost" onClick={onEdit}>
                Edit
              </Button>
            </div>
          )
        )}
      </div>
    </li>
  );
}

function RowStatus({ scan }: { scan: AssistantScanResult }) {
  if (scan.createdChallanId) {
    return (
      <StatusChip status="created" tone="success">
        Created
      </StatusChip>
    );
  }
  if (scan.createJobId) {
    return (
      <StatusChip status="creating" tone="info">
        Creating
      </StatusChip>
    );
  }
  return (
    <StatusChip status={scan.ready ? 'ready' : 'check'} tone={scan.ready ? 'success' : 'warning'}>
      {scan.ready ? 'Ready' : 'Check'}
    </StatusChip>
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
