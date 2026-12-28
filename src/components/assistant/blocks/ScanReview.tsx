import { useState, type ReactNode } from 'react';
import { useSelector } from 'react-redux';
import { getErrorMessage } from '../../../api/baseApi';
import { useCreateChallansFromScanMutation } from '../../../api/assistantApi';
import type { RootState } from '../../../store';
import type { AssistantJob, AssistantJobItem, AssistantScanResult } from '../../../types';
import { formatDate } from '../../../utils/format';
import { Button, Checkbox, DocNumber, Dot, Icon, NotAdded, Notice, StatusChip } from '../../ui';
import { BlockLink } from './BlockLink';
import { ScanPhoto } from './ScanPhoto';
import { ScanRowDialog } from './ScanRowDialog';
import { canCreate, fixReasons, needsFix } from './scanRows';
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

const keysToFix = (job: AssistantJob): string[] =>
  job.items.filter(i => needsFix(scanOf(i))).map(i => i.key);

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/**
 * The review of a finished `challanScan` job, in two steps. Step 1, only when something needs a
 * check: "Fix N challans" goes through just those, one dialog each with the photo beside the form.
 * Step 2: every challan as one line (tap it for its photo, items and Edit), ready ones ticked, and
 * "Create N challans" makes the ticked ones in the background.
 */
export function ScanReview({ job, onNavigate, followUp }: ScanReviewProps) {
  const businessId = useSelector((s: RootState) => s.auth.currentBusinessId) ?? '';
  const [create, { isLoading: creating }] = useCreateChallansFromScanMutation();
  const scanned = job.items.filter(i => i.status === 'done');
  const failed = job.items.filter(i => i.status === 'failed');
  const ready = scanned.filter(i => scanOf(i)?.ready).length;
  const toCheck = scanned.length - ready;
  const toFix = keysToFix(job);

  const [picked, setPicked] = useState<Set<string>>(
    () => new Set(scanned.filter(i => scanOf(i)?.ready && canCreate(scanOf(i))).map(i => i.key))
  );
  const [editing, setEditing] = useState<string | null>(null);
  /** The challans being fixed, as they were when the run began, and the one now open. */
  const [run, setRun] = useState<{ keys: string[]; at: number } | null>(null);
  const [listOpen, setListOpen] = useState(Boolean(job.followUpJobId) || !toFix.length);
  const [hadFixes] = useState(toFix.length > 0);
  const fixing = toFix.length > 0 && !listOpen;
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

  /** Opens the next challan of the run that still needs a fix (one save can settle another). */
  const advance = (latest: AssistantJob) => {
    if (!run) return;
    const left = keysToFix(latest);
    const at = run.keys.findIndex((k, i) => i > run.at && left.includes(k));
    if (at >= 0) {
      setRun({ ...run, at });
      return;
    }
    setRun(null);
    setListOpen(true);
  };

  const openKey = run ? run.keys[run.at] : editing;
  const open = job.items.find(i => i.key === openKey);
  const openScan = open && scanOf(open);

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
      {hadFixes && !job.followUpJobId && (
        <p className={styles.step}>
          {fixing ? 'Step 1 of 2: fix what needs a check' : 'Step 2 of 2: create the challans'}
        </p>
      )}
      {fixing ? (
        <div className={styles.footer}>
          <Button onClick={() => setListOpen(true)}>Go to list</Button>
          <Button variant="primary" onClick={() => setRun({ keys: toFix, at: 0 })}>
            Fix {toFix.length} {plural(toFix.length, 'challan', 'challans')}
          </Button>
        </div>
      ) : (
        <ul className={styles.rows} aria-label="Scanned challans">
          {scanned.map(item => (
            <ScanRow
              key={item.key}
              jobId={job.jobId}
              item={item}
              picked={picked.has(item.key)}
              onPick={on => toggle(item.key, on)}
              onEdit={() => setEditing(item.key)}
              onNavigate={onNavigate}
            />
          ))}
        </ul>
      )}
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
      {!fixing && scanned.some(i => canCreate(scanOf(i)) || needsFix(scanOf(i))) && (
        <div className={styles.footer}>
          {toFix.length > 0 && (
            <Button onClick={() => setRun({ keys: toFix, at: 0 })}>Fix {toFix.length} left</Button>
          )}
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
      {open && openScan && (
        <ScanRowDialog
          key={open.key}
          jobId={job.jobId}
          rowKey={open.key}
          label={open.label}
          scan={openScan}
          run={
            run
              ? {
                  position: run.at + 1,
                  total: run.keys.length,
                  onSkip: () => {
                    toggle(open.key, false);
                    advance(job);
                  },
                }
              : undefined
          }
          onClose={() => {
            setRun(null);
            setEditing(null);
          }}
          onSaved={(saved, isReady) => {
            if (!isReady) {
              toggle(open.key, false);
              return;
            }
            // A save can settle others too (two photos with the same number)
            const left = keysToFix(saved);
            setPicked(
              prev => new Set([...prev, ...toFix.filter(k => !left.includes(k)), open.key])
            );
            setEditing(null);
            advance(saved);
          }}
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
  const number = scan.createdChallanNumber ?? scan.challanNumber;
  const creatable = canCreate(scan);
  const [open, setOpen] = useState(false);
  const reasons = needsFix(scan) ? fixReasons(scan) : [];
  const locked = Boolean(scan.createdChallanId || scan.createJobId);

  return (
    <li className={styles.row}>
      <span className={styles.pick}>
        <Checkbox
          aria-label={`Create ${item.label}`}
          checked={creatable && picked}
          disabled={!creatable}
          onChange={e => onPick(e.target.checked)}
        />
      </span>
      <details className={styles.details} open={open} onToggle={e => setOpen(e.currentTarget.open)}>
        <summary className={styles.line}>
          <Icon name="chevron-right" size={14} />
          <span className={styles.title}>
            <Dot tone={draft.type === 'delivery' ? 'info' : 'warning'} />
            {number ? <DocNumber value={number} /> : item.label}
          </span>
          <RowStatus scan={scan} />
          <span className={styles.party}>
            {scan.partyName ?? draft.partyName ?? <NotAdded>No party</NotAdded>}
          </span>
        </summary>
        {open && (
          <div className={styles.body}>
            <ScanPhoto jobId={jobId} photoKey={item.key} label={item.label} size="thumb" />
            <div className={styles.facts}>
              <div className={styles.meta}>
                {site && <>{site} · </>}
                {draft.date ? formatDate(draft.date) : <NotAdded>No date</NotAdded>}
                {' · '}
                {draft.type === 'delivery' ? 'Delivery' : 'Return'}
              </div>
              {draft.items.length > 0 && <div className={styles.items}>{itemsLine(scan)}</div>}
              {reasons.length > 0 && (
                <ul className={styles.conflicts}>
                  {reasons.map((reason, i) => (
                    <li key={i}>{reason}</li>
                  ))}
                </ul>
              )}
              {!locked && (
                <div>
                  <Button size="sm" onClick={onEdit}>
                    Edit
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </details>
      {scan.createdChallanId && (
        <span className={styles.created}>
          <BlockLink to={`/challans/${scan.createdChallanId}`} onNavigate={onNavigate}>
            Open
          </BlockLink>
        </span>
      )}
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
