import type { AssistantDisplayBlock, AssistantRunItem } from '../../../types';
import { getApiError } from '../../../utils/apiError';
import { Button, Card, ErrorMessage, CoinProgress } from '../../ui';
import { RunRecords, RunRow, type RunRecord } from './RunRecords';
import { useAssistantRun } from './useAssistantRun';
import styles from './DisplayBlocks.module.css';

export interface RunBlockProps {
  block: Extract<AssistantDisplayBlock, { type: 'run' }>;
  /** Called after an in-app link is followed (the panel closes on phones). */
  onNavigate?: () => void;
}

const toRecord = (i: AssistantRunItem): RunRecord => ({
  key: i.key,
  label: i.label,
  link: i.link,
  note: i.problem ?? i.summary,
});

/**
 * What a change did, in one small card: the title, what was left out, and Undo. Each record is a
 * tap away. While it runs in the background it shows how far it is.
 */
export function RunBlock({ block, onNavigate }: RunBlockProps) {
  const { run, error, refetch, putBack, undoing, undoError } = useAssistantRun(block.runId);

  if (!run) {
    // Kept 30 days: in an older chat only its title is left
    const failed = error && getApiError(error)?.status !== 404;
    return (
      <Card title={block.title} padded={!!failed}>
        {failed && <ErrorMessage error={error} onRetry={() => void refetch()} />}
      </Card>
    );
  }

  const changed = run.items.filter(i => i.status === 'done');
  const undone = run.items.filter(i => i.status === 'undone');
  const missed = run.items.filter(i => i.status === 'failed' || i.status === 'left_out');
  const running = run.state === 'running';
  const canUndo = run.state === 'done' && changed.some(i => i.canUndo);
  const settled = run.done + run.failed;

  return (
    <Card
      title={run.title}
      subtitle={run.summary}
      padded={running || run.items.length > 0}
      actions={
        canUndo ? (
          <Button size="sm" loading={undoing} onClick={() => void putBack().catch(() => {})}>
            Undo
          </Button>
        ) : undefined
      }
    >
      {running ? (
        <div className={styles.progress}>
          <span>
            <span className="mono">{settled}</span> of <span className="mono">{run.total}</span>{' '}
            done
          </span>
          <CoinProgress value={settled} max={run.total} label={`${run.title} progress`} />
        </div>
      ) : run.items.length === 1 ? (
        <RunRow record={toRecord(run.items[0])} onNavigate={onNavigate} />
      ) : (
        <>
          <RunRecords
            title={`${changed.length} changed`}
            records={changed.map(toRecord)}
            onNavigate={onNavigate}
          />
          <RunRecords
            title={`${undone.length} put back`}
            records={undone.map(toRecord)}
            onNavigate={onNavigate}
          />
          <RunRecords
            title={`${missed.length} not changed`}
            records={missed.map(toRecord)}
            onNavigate={onNavigate}
          />
        </>
      )}
      {undoError && <ErrorMessage error={undoError} />}
    </Card>
  );
}
