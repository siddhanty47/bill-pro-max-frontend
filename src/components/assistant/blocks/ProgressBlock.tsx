import type { AssistantDisplayBlock, AssistantJob, AssistantJobItem } from '../../../types';
import { formatMoney } from '../../../utils/format';
import {
  Card,
  DocNumber,
  ErrorMessage,
  Notice,
  CoinProgress,
  Spinner,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from '../../ui';
import { KINDS, type KindCopy } from './jobKinds';
import { ScanFlow } from './ScanFlow';
import { useAssistantJob } from './useAssistantJob';
import styles from './DisplayBlocks.module.css';

type ProgressBlockT = Extract<AssistantDisplayBlock, { type: 'progress' }>;

export interface ProgressBlockProps {
  block: ProgressBlockT;
  /** Called after an in-app link is followed (the panel closes on phones). */
  onNavigate?: () => void;
}

/**
 * Background work the assistant started (e.g. a month of bills). The block itself never
 * changes; the card reads the live job, refetching on each `assistant:job` event and
 * polling as a fallback, then lists what was made and what failed.
 */
export function ProgressBlock({ block, onNavigate }: ProgressBlockProps) {
  const copy = KINDS[block.kind];
  const { job, error, refetch } = useAssistantJob(block.jobId, block.kind);

  if (job?.kind === 'challanScan') {
    return (
      <div className={styles.tableBlock}>
        <ScanFlow job={job} title={block.title} onNavigate={onNavigate} />
      </div>
    );
  }
  return (
    <div className={styles.tableBlock}>
      <Card title={block.title}>
        {error && !job ? (
          <ErrorMessage error={error} onRetry={() => void refetch()} />
        ) : !job ? (
          <Spinner message="" />
        ) : (
          <JobBody job={job} copy={copy} onNavigate={onNavigate} />
        )}
      </Card>
    </div>
  );
}

function JobBody({
  job,
  copy,
  onNavigate,
}: {
  job: AssistantJob;
  copy: KindCopy;
  onNavigate?: () => void;
}) {
  const made = job.items.filter(i => i.status === 'done');
  const failed = job.items.filter(i => i.status === 'failed');

  return (
    <div className={styles.fields}>
      {job.status === 'running' ? (
        <Notice tone="info">
          <div className={styles.progress}>
            <span>
              {copy.running}: <span className="mono">{job.done + job.failed}</span>/
              <span className="mono">{job.total}</span> done
            </span>
            <CoinProgress
              value={job.done + job.failed}
              max={job.total}
              label={`${copy.running} progress`}
            />
          </div>
        </Notice>
      ) : (
        <p className={styles.summary}>
          <span className="mono">{job.done}</span> {copy.noun(job.done)} made
          {job.failed > 0 && (
            <>
              , <span className="mono">{job.failed}</span> failed
            </>
          )}
        </p>
      )}
      {job.kind === 'monthlyBills' && made.length > 0 && (
        <MadeTable items={made} onNavigate={onNavigate} />
      )}
      {failed.length > 0 && (
        <Notice tone="warning" title="Not made">
          <ul className={styles.failures}>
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

const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

function MadeTable({ items, onNavigate }: { items: AssistantJobItem[]; onNavigate?: () => void }) {
  return (
    <Table dense aria-label="Bills made">
      <THead>
        <Tr>
          <Th nowrap>Bill</Th>
          <Th>Party</Th>
          <Th align="right" nowrap>
            Total
          </Th>
        </Tr>
      </THead>
      <TBody>
        {items.map(i => {
          const billId = str(i.result?.billId);
          const billNumber = str(i.result?.billNumber);
          const total = i.result?.totalAmount;
          return (
            <Tr key={i.key}>
              <Td nowrap onClickCapture={onNavigate}>
                {billNumber ? (
                  <DocNumber value={billNumber} to={billId ? `/bills/${billId}` : undefined} />
                ) : null}
              </Td>
              <Td>{i.label}</Td>
              <Td align="right" mono nowrap>
                {typeof total === 'number' ? formatMoney(total) : null}
              </Td>
            </Tr>
          );
        })}
      </TBody>
    </Table>
  );
}
