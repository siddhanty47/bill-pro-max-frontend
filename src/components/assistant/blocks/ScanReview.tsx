import { useState } from 'react';
import { useSelector } from 'react-redux';
import { getErrorMessage } from '../../../api/baseApi';
import {
  useCreateChallansFromScanMutation,
  useEditAssistantScanRowMutation,
} from '../../../api/assistantApi';
import type { RootState } from '../../../store';
import type { AssistantJob, AssistantJobItem } from '../../../types';
import { Button, EmptyState, IconButton, Notice } from '../../ui';
import { ScanRowDialog } from './ScanRowDialog';
import { ScanGroup } from './ScanGroup';
import { canCreate, FIRST_ROWS, fixReasons, needsFix, scanOf } from './scanRows';
import styles from './ScanReview.module.css';

export interface ScanReviewProps {
  /** The finished `challanScan` job */
  job: AssistantJob;
  /** Its rows still to create (not removed, not created) */
  rows: AssistantJobItem[];
  /** Why a row failed in the last create run, by key */
  errors: Map<string, string>;
  /** Open this row's form at once */
  openKey?: string;
  onStarted: (create: AssistantJob) => void;
}

/**
 * Review of the scanned challans: those that need a check first, with the reason, then the ready
 * ones. Every row can be edited or removed. "Fix N" goes through just the first group, one dialog
 * each; "Create N" makes the ready ones in the background.
 */
export function ScanReview({ job, rows, errors, openKey, onStarted }: ScanReviewProps) {
  const businessId = useSelector((s: RootState) => s.auth.currentBusinessId) ?? '';
  const [create, { isLoading: creating }] = useCreateChallansFromScanMutation();
  const [edit, { isLoading: removing }] = useEditAssistantScanRowMutation();
  const [editing, setEditing] = useState<string | null>(openKey ?? null);
  /** The rows being fixed, as they were when the run began, and the one now open. */
  const [run, setRun] = useState<{ keys: string[]; at: number } | null>(null);
  /** Saved again since they failed to create */
  const [saved, setSaved] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);

  const failedOn = (key: string) => (saved.has(key) ? undefined : errors.get(key));
  const isProblem = (i: AssistantJobItem) =>
    needsFix(scanOf(i)) || Boolean(canCreate(scanOf(i)) && failedOn(i.key));
  const problems = rows.filter(isProblem);
  const ready = rows.filter(i => !isProblem(i));
  const keys = rows.filter(i => scanOf(i)?.ready && canCreate(scanOf(i))).map(i => i.key);
  const removed = job.items.filter(i => scanOf(i)?.removed);
  const unread = job.items.filter(i => i.status === 'failed');

  const attempt = async (work: () => Promise<unknown>) => {
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };
  const setRemoved = (key: string, on: boolean) =>
    edit({ businessId, jobId: job.jobId, key, edit: { removed: on } }).unwrap();
  const putBack = async () => {
    for (const i of removed) await setRemoved(i.key, false);
  };

  /** Opens the next row of the run that still needs a fix (one save can settle another). */
  const advance = (latest: AssistantJob) => {
    if (!run) return;
    const at = run.keys.findIndex((key, n) => {
      const item = latest.items.find(i => i.key === key);
      return n > run.at && item !== undefined && isProblem(item);
    });
    setRun(at >= 0 ? { ...run, at } : null);
  };

  const key = run ? run.keys[run.at] : editing;
  const open = rows.find(i => i.key === key);

  const controls = (item: AssistantJobItem, name: string) => (
    <>
      <Button
        size="sm"
        variant="ghost"
        aria-label={`Edit ${name}`}
        onClick={() => setEditing(item.key)}
      >
        Edit
      </Button>
      <IconButton
        icon="close"
        label={`Remove ${name}`}
        disabled={removing}
        onClick={() => void attempt(() => setRemoved(item.key, true))}
      />
    </>
  );

  return (
    <>
      <ScanGroup
        title="Needs a check"
        tone="warning"
        items={problems}
        reasonOf={i => failedOn(i.key) ?? fixReasons(scanOf(i)!)[0]}
        controls={controls}
      />
      <ScanGroup title="Ready" items={ready} limit={FIRST_ROWS} controls={controls} />
      {!rows.length && <EmptyState title="No challans to create" />}
      {removed.length > 0 && (
        <div className={styles.removed}>
          <span>
            <span className="mono">{removed.length}</span> removed
          </span>
          <Button
            size="sm"
            variant="ghost"
            disabled={removing}
            onClick={() => void attempt(putBack)}
          >
            Put back
          </Button>
        </div>
      )}
      {unread.length > 0 && (
        <Notice tone="warning" title="Could not scan">
          <ul className={styles.list}>
            {unread.map(i => (
              <li key={i.key}>
                {i.label}: {i.error}
              </li>
            ))}
          </ul>
        </Notice>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
      {rows.length > 0 && (
        <div className={styles.footer}>
          {problems.length > 0 && (
            <Button
              variant="primary"
              onClick={() => setRun({ keys: problems.map(i => i.key), at: 0 })}
            >
              Fix {problems.length} {problems.length === 1 ? 'challan' : 'challans'}
            </Button>
          )}
          <Button
            variant={problems.length ? 'secondary' : 'primary'}
            disabled={!keys.length || removing}
            loading={creating}
            onClick={() =>
              void attempt(async () =>
                onStarted(await create({ businessId, jobId: job.jobId, keys }).unwrap())
              )
            }
          >
            Create {keys.length}
            {!problems.length && (keys.length === 1 ? ' challan' : ' challans')}
          </Button>
        </div>
      )}
      {open && (
        <ScanRowDialog
          key={open.key}
          jobId={job.jobId}
          rowKey={open.key}
          label={open.label}
          scan={scanOf(open)!}
          failure={failedOn(open.key)}
          run={
            run
              ? { position: run.at + 1, total: run.keys.length, onSkip: () => advance(job) }
              : undefined
          }
          onClose={() => {
            setRun(null);
            setEditing(null);
          }}
          onSaved={(latest, isReady) => {
            if (!isReady) return;
            setSaved(prev => new Set(prev).add(open.key));
            setEditing(null);
            advance(latest);
          }}
        />
      )}
    </>
  );
}
