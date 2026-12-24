/**
 * One attendance request: who, which days, what was asked and why; Approve / Reject for someone
 * who can decide it, Cancel for the person who asked.
 */
import { Button, StatusChip } from '../ui';
import { formatDateTime } from '../../utils/format';
import { askedLabel, rangeLabel } from './requestText';
import type { AttendanceRequestView } from '../../types';
import styles from './RequestCard.module.css';

interface RequestCardProps {
  request: AttendanceRequestView;
  onApprove?: () => void;
  onReject?: () => void;
  onCancel?: () => void;
  busy?: boolean;
}

function decision(r: AttendanceRequestView): string | null {
  if (r.state === 'pending') return null;
  if (r.state === 'cancelled') return 'Cancelled by the person who asked';
  const verb = r.state === 'approved' ? 'Approved' : 'Rejected';
  const by = r.decidedByName ? ` by ${r.decidedByName}` : '';
  return `${verb}${by}${r.decisionNote ? `: ${r.decisionNote}` : ''}`;
}

export function RequestCard({ request: r, onApprove, onReject, onCancel, busy }: RequestCardProps) {
  const headingId = `request-${r._id}`;
  const decided = decision(r);
  const canDecide = r.canDecide && r.state === 'pending' && onApprove && onReject;
  const canCancel = r.canCancel && r.state === 'pending' && onCancel;
  return (
    <article className={styles.card} aria-labelledby={headingId}>
      <div className={styles.head}>
        <h3 id={headingId} className={styles.name}>
          {r.employeeName}
        </h3>
        <StatusChip status={r.status}>{askedLabel(r.status)}</StatusChip>
        {r.state !== 'pending' && <StatusChip status={r.state} />}
      </div>
      <p className={styles.days}>
        <span>{rangeLabel(r.from, r.to)}</span>
        {/* Overtime counts only on a present day (older requests may still carry hours). */}
        {r.status === 'present' && r.overtimeHours ? (
          <span className="mono">+{r.overtimeHours}h overtime</span>
        ) : null}
      </p>
      <p className={styles.reason}>{r.reason}</p>
      <p className={styles.meta}>
        Asked by {r.requesterName ?? r.employeeName} · {formatDateTime(r.createdAt)}
      </p>
      {decided && <p className={styles.meta}>{decided}</p>}
      {(canDecide || canCancel) && (
        <div className={styles.actions}>
          {canDecide && (
            <>
              <Button variant="primary" size="sm" onClick={onApprove} disabled={busy}>
                Approve
              </Button>
              <Button size="sm" onClick={onReject} disabled={busy}>
                Reject
              </Button>
            </>
          )}
          {canCancel && (
            <Button size="sm" onClick={onCancel} disabled={busy}>
              Cancel request
            </Button>
          )}
        </div>
      )}
    </article>
  );
}
