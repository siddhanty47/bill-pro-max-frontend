import type { AssistantJob, AssistantJobItem } from '../../../types';
import { Button } from '../../ui';
import { BlockLink } from './BlockLink';
import { ScanGroup } from './ScanGroup';
import { createdOf, FIRST_ROWS, fixReasons, scanOf } from './scanRows';
import styles from './ScanReview.module.css';

export interface ScanDoneProps {
  /** The scanned rows, without removed ones */
  rows: AssistantJobItem[];
  /** The latest create run */
  create: AssistantJob | undefined;
  /** Why a row failed in that run, by key */
  errors: Map<string, string>;
  /** Back to the review, opening this row's form when given */
  onReview: (openKey?: string) => void;
  onNavigate?: () => void;
}

/** The finished scan: the created challans, then what was not created and why. */
export function ScanDone({ rows, create, errors, onReview, onNavigate }: ScanDoneProps) {
  const created = rows.filter(i => createdOf(i, create));
  const left = rows.filter(i => !createdOf(i, create));

  return (
    <>
      <ScanGroup
        title="Created"
        items={created}
        limit={FIRST_ROWS}
        numberOf={i => createdOf(i, create)?.number}
        controls={i => (
          <BlockLink to={`/challans/${createdOf(i, create)!.id}`} onNavigate={onNavigate}>
            Open
          </BlockLink>
        )}
      />
      <ScanGroup
        title="Not created"
        tone="warning"
        items={left}
        reasonOf={i => errors.get(i.key) ?? fixReasons(scanOf(i)!)[0] ?? 'Not created yet'}
        controls={(i, name) => (
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Edit ${name}`}
            onClick={() => onReview(i.key)}
          >
            Edit
          </Button>
        )}
      />
      {left.length > 0 && (
        <div className={styles.footer}>
          <Button onClick={() => onReview()}>Fix and try again</Button>
        </div>
      )}
    </>
  );
}
