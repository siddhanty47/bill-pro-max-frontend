import { useState } from 'react';
import type { AssistantJob } from '../../../types';
import { Card, ErrorMessage, CoinProgress, Spinner, Steps } from '../../ui';
import { ScanDone } from './ScanDone';
import { ScanReview } from './ScanReview';
import { createdOf, scanOf } from './scanRows';
import { useAssistantJob } from './useAssistantJob';
import styles from './ScanReview.module.css';

export interface ScanFlowProps {
  /** The `challanScan` job */
  job: AssistantJob;
  title: string;
  /** Called after an in-app link is followed (the panel closes on phones). */
  onNavigate?: () => void;
}

const STEPS = ['Scan', 'Review', 'Create'];
const STAGES = ['scan', 'review', 'create', 'done'] as const;

/**
 * Challan photos to challans, on one card: Scan (progress), Review (fix, edit or remove), Create
 * (progress), then the created challans. Anything not created can go back to Review from there.
 */
export function ScanFlow({ job, title, onNavigate }: ScanFlowProps) {
  /** The create run started here; known before the scan job is read again. */
  const [started, setStarted] = useState<AssistantJob | null>(null);
  /** Back in Review after a create run, opening this row's form if it is a key. */
  const [again, setAgain] = useState<{ openKey?: string } | null>(null);
  const createId = started?.jobId ?? job.followUpJobId;
  const { job: create, error, refetch } = useAssistantJob(createId, 'challanCreate');

  const stage: (typeof STAGES)[number] =
    job.status === 'running'
      ? 'scan'
      : !createId || again
        ? 'review'
        : create?.status === 'done'
          ? 'done'
          : 'create';
  const at = STAGES.indexOf(stage);

  const rows = job.items.filter(i => scanOf(i) && !scanOf(i)?.removed);
  const errors = new Map(
    (create?.items ?? []).flatMap(i => (i.status === 'failed' && i.error ? [[i.key, i.error]] : []))
  );

  return (
    <Card
      title={title}
      actions={
        <span className={styles.note}>
          {stage === 'done' ? 'Done' : `Step ${at + 1} of ${STEPS.length}`}
        </span>
      }
    >
      <div className={styles.review}>
        <Steps steps={STEPS} current={at} label="Challan scan steps" />
        {stage === 'scan' && <JobProgress title="Scanning photos" job={job} />}
        {stage === 'review' && (
          <ScanReview
            job={job}
            rows={rows.filter(i => !createdOf(i, create))}
            errors={errors}
            openKey={again?.openKey}
            onStarted={next => {
              setStarted(next);
              setAgain(null);
            }}
          />
        )}
        {stage === 'create' &&
          (error && !create ? (
            <ErrorMessage error={error} onRetry={() => void refetch()} />
          ) : (
            <JobProgress title="Creating challans" job={create ?? started} />
          ))}
        {stage === 'done' && (
          <ScanDone
            rows={rows}
            create={create}
            errors={errors}
            onReview={openKey => setAgain({ openKey })}
            onNavigate={onNavigate}
          />
        )}
      </div>
    </Card>
  );
}

function JobProgress({ title, job }: { title: string; job: AssistantJob | null }) {
  if (!job) return <Spinner message="" />;
  const settled = job.done + job.failed;
  return (
    <div className={styles.progress}>
      <div className={styles.progressHead}>
        <span className={styles.progressTitle}>{title}</span>
        <span className="mono">
          {settled}/{job.total}
        </span>
      </div>
      <CoinProgress className={styles.bar} value={settled} max={job.total} label={title} />
      <span className={styles.note}>You can keep chatting while this runs.</span>
    </div>
  );
}
