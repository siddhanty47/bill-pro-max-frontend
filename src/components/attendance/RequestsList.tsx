/**
 * Attendance requests for someone who decides them (owner, manager): pending first, or all.
 * Approve at once; Reject asks for an optional note. A request someone else decided first
 * shows "Someone already decided this request".
 */
import { useState } from 'react';
import {
  useApproveAttendanceRequestMutation,
  useGetAttendanceRequestsQuery,
  useRejectAttendanceRequestMutation,
} from '../../api/attendanceRequestApi';
import { getErrorMessage } from '../../api/baseApi';
import { hasApiErrorCode } from '../../utils/apiError';
import {
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  Field,
  Modal,
  SegmentedControl,
  SkeletonRows,
  Textarea,
  useToast,
} from '../ui';
import { RequestCard } from './RequestCard';
import type { AttendanceRequestView } from '../../types';
import styles from './RequestsList.module.css';

type Filter = 'pending' | 'all';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'all', label: 'All' },
];

export function RequestsList({ businessId }: { businessId: string }) {
  const [filter, setFilter] = useState<Filter>('pending');
  const [rejecting, setRejecting] = useState<AttendanceRequestView | null>(null);
  const [note, setNote] = useState('');
  const toast = useToast();
  const list = useGetAttendanceRequestsQuery(
    { businessId, state: filter === 'pending' ? 'pending' : undefined },
    { skip: !businessId }
  );
  const [approve, approving] = useApproveAttendanceRequestMutation();
  const [reject, rejectingState] = useRejectAttendanceRequestMutation();
  const busy = approving.isLoading || rejectingState.isLoading;

  const fail = (error: unknown) =>
    toast.show(
      hasApiErrorCode(error, 'REQUEST_NOT_PENDING')
        ? 'Someone already decided this request'
        : getErrorMessage(error),
      'danger'
    );

  const onApprove = async (r: AttendanceRequestView) => {
    try {
      await approve({ businessId, requestId: r._id }).unwrap();
      toast.show(`Approved for ${r.employeeName}`, 'success');
    } catch (error) {
      fail(error);
    }
  };

  const onReject = async () => {
    if (!rejecting) return;
    const r = rejecting;
    setRejecting(null);
    try {
      await reject({ businessId, requestId: r._id, note: note.trim() || undefined }).unwrap();
      toast.show(`Rejected for ${r.employeeName}`, 'success');
    } catch (error) {
      fail(error);
    }
  };

  const rows = list.data?.data ?? [];
  return (
    <div className={styles.wrap}>
      <SegmentedControl label="Show" options={FILTERS} value={filter} onChange={setFilter} />
      {list.isLoading && <SkeletonRows />}
      {list.error && <ErrorMessage error={list.error} onRetry={list.refetch} />}
      {list.data && (
        <Card padded={false}>
          {rows.length === 0 ? (
            <EmptyState title={filter === 'pending' ? 'No pending requests' : 'No requests yet'} />
          ) : (
            rows.map(r => (
              <RequestCard
                key={r._id}
                request={r}
                busy={busy}
                onApprove={() => void onApprove(r)}
                onReject={() => {
                  setNote('');
                  setRejecting(r);
                }}
              />
            ))
          )}
        </Card>
      )}
      <Modal
        isOpen={rejecting !== null}
        onClose={() => setRejecting(null)}
        title={rejecting ? `Reject ${rejecting.employeeName}'s request?` : 'Reject request?'}
        footer={
          <>
            <Button onClick={() => setRejecting(null)}>Keep it</Button>
            <Button variant="danger" onClick={() => void onReject()}>
              Reject request
            </Button>
          </>
        }
      >
        <Field label="Reason for rejecting">
          <Textarea value={note} maxLength={500} rows={3} onChange={e => setNote(e.target.value)} />
        </Field>
      </Modal>
    </div>
  );
}
