import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { assistantApi, useGetAssistantJobQuery } from '../../../api/assistantApi';
import { baseApi, type TagType } from '../../../api/baseApi';
import { useSocket } from '../../../context/socketContext';
import type { AppDispatch, RootState } from '../../../store';
import type {
  AssistantDisplayBlock,
  AssistantJob,
  AssistantJobEvent,
  AssistantJobItem,
  AssistantJobKind,
} from '../../../types';
import { formatMoney } from '../../../utils/format';
import {
  Card,
  DocNumber,
  ErrorMessage,
  Notice,
  ProgressBar,
  Spinner,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from '../../ui';
import { ScanReview } from './ScanReview';
import styles from './DisplayBlocks.module.css';

type ProgressBlockT = Extract<AssistantDisplayBlock, { type: 'progress' }>;

export interface ProgressBlockProps {
  block: ProgressBlockT;
  /** Called after an in-app link is followed (the panel closes on phones). */
  onNavigate?: () => void;
}

/** Polled while running, in case a socket event is missed. */
export const JOB_POLL_MS = 5000;

interface KindCopy {
  running: string;
  noun: (n: number) => string;
  /** Caches the finished job made stale. */
  invalidate: TagType[];
  /**
   * Also refresh when the card first sees the job already done. A create card
   * mounts only after the user started it, and a small batch can finish
   * before its first fetch.
   */
  refreshIfFirstSeenDone?: boolean;
}

const KINDS: Record<AssistantJobKind, KindCopy> = {
  monthlyBills: {
    running: 'Making bills',
    noun: n => (n === 1 ? 'bill' : 'bills'),
    invalidate: ['Bill', 'BillNote', 'Dashboard'],
  },
  challanCreate: {
    running: 'Creating challans',
    noun: n => (n === 1 ? 'challan' : 'challans'),
    // AssistantJob: the scan's rows now show their challans
    invalidate: ['Challan', 'Inventory', 'Bill', 'BillNote', 'Dashboard', 'AssistantJob'],
    refreshIfFirstSeenDone: true,
  },
  challanScan: {
    running: 'Scanning photos',
    noun: n => (n === 1 ? 'photo' : 'photos'),
    // A scan saves nothing
    invalidate: [],
  },
};

/**
 * Background work the assistant started (e.g. a month of bills). The block itself never
 * changes; the card reads the live job, refetching on each `assistant:job` event and
 * polling as a fallback, then lists what was made and what failed.
 */
export function ProgressBlock({ block, onNavigate }: ProgressBlockProps) {
  const businessId = useSelector((s: RootState) => s.auth.currentBusinessId);
  const dispatch = useDispatch<AppDispatch>();
  const { socket } = useSocket();
  const copy = KINDS[block.kind];

  const args = { businessId: businessId ?? '', jobId: block.jobId };
  // The cached job decides polling: poll until it is done (an event may be missed)
  const cached = assistantApi.endpoints.getAssistantJob.useQueryState(args, { skip: !businessId });
  const {
    data: job,
    error,
    refetch,
  } = useGetAssistantJobQuery(args, {
    skip: !businessId,
    pollingInterval: cached.data?.status === 'done' ? 0 : JOB_POLL_MS,
  });

  useEffect(() => {
    if (!socket) return;
    const onJob = (e: AssistantJobEvent) => {
      if (e.jobId === block.jobId) void refetch();
    };
    socket.on('assistant:job', onJob);
    return () => {
      socket.off('assistant:job', onJob);
    };
  }, [socket, block.jobId, refetch]);

  // Seen running, now done: what it made is new to the rest of the app.
  // Once per card, so the refetch it causes can't loop.
  const sawRunning = useRef(false);
  const refreshed = useRef(false);
  useEffect(() => {
    if (!job || refreshed.current) return;
    if (job.status === 'running') {
      sawRunning.current = true;
      return;
    }
    if (!sawRunning.current && !copy.refreshIfFirstSeenDone) return;
    refreshed.current = true;
    if (copy.invalidate.length) dispatch(baseApi.util.invalidateTags(copy.invalidate));
  }, [job, copy, dispatch]);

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
            <ProgressBar
              value={job.done + job.failed}
              max={job.total}
              label={`${copy.running} progress`}
            />
          </div>
        </Notice>
      ) : job.kind === 'challanScan' ? (
        <ScanReview
          job={job}
          onNavigate={onNavigate}
          followUp={
            job.followUpJobId ? (
              <ProgressBlock
                key={job.followUpJobId}
                block={{
                  type: 'progress',
                  jobId: job.followUpJobId,
                  kind: 'challanCreate',
                  title: 'Creating challans',
                  total: 0,
                }}
                onNavigate={onNavigate}
              />
            ) : null
          }
        />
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
      {job.kind === 'challanCreate' && made.length > 0 && (
        <ChallansMade items={made} onNavigate={onNavigate} />
      )}
      {job.kind !== 'challanScan' && failed.length > 0 && (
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

function ChallansMade({
  items,
  onNavigate,
}: {
  items: AssistantJobItem[];
  onNavigate?: () => void;
}) {
  return (
    <Table dense aria-label="Challans made">
      <THead>
        <Tr>
          <Th nowrap>Challan</Th>
          <Th>From</Th>
        </Tr>
      </THead>
      <TBody>
        {items.map(i => {
          const id = str(i.result?.challanId);
          const number = str(i.result?.challanNumber);
          return (
            <Tr key={i.key}>
              <Td nowrap onClickCapture={onNavigate}>
                {number ? (
                  <DocNumber value={number} to={id ? `/challans/${id}` : undefined} />
                ) : null}
              </Td>
              <Td>{i.label}</Td>
            </Tr>
          );
        })}
      </TBody>
    </Table>
  );
}
