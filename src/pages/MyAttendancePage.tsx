/**
 * @file My attendance: the signed-in user's own month (look only), leave left, and their
 * requests; "Request" asks to correct past days or for leave ahead. Needs a login linked to an
 * employee (Team → employee → Linked login).
 */
import { useState } from 'react';
import {
  useCancelAttendanceRequestMutation,
  useGetMyAttendanceQuery,
} from '../api/attendanceRequestApi';
import { getErrorMessage } from '../api/baseApi';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { hasApiErrorCode } from '../utils/apiError';
import {
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  PageHeader,
  SkeletonRows,
  useToast,
} from '../components/ui';
import { EmployeeMonth } from '../components/attendance/EmployeeMonth';
import { RequestCard } from '../components/attendance/RequestCard';
import { RequestSheet } from '../components/attendance/RequestSheet';
import { todayKey } from '../utils/istDay';
import styles from './MyAttendancePage.module.css';

export function MyAttendancePage() {
  const { currentBusinessId } = useCurrentBusiness();
  const businessId = currentBusinessId ?? '';
  const today = todayKey();
  const [month, setMonth] = useState(Number(today.slice(5, 7)));
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [asking, setAsking] = useState(false);
  const toast = useToast();
  const key = `${year}-${String(month).padStart(2, '0')}`;
  const mine = useGetMyAttendanceQuery({ businessId, month: key }, { skip: !businessId });
  const [cancel, cancelling] = useCancelAttendanceRequestMutation();
  const data = mine.data?.data;
  const balance = data?.view.breakdown.leaveBalance;

  if (mine.error && hasApiErrorCode(mine.error, 'NOT_FOUND')) {
    return (
      <>
        <PageHeader title="My attendance" />
        <EmptyState title="Your login isn't linked to an employee yet" />
      </>
    );
  }

  const onCancel = async (requestId: string) => {
    try {
      await cancel({ businessId, requestId }).unwrap();
      toast.show('Request cancelled', 'success');
    } catch (error) {
      toast.show(getErrorMessage(error), 'danger');
    }
  };

  return (
    <div className={styles.page}>
      <PageHeader
        title="My attendance"
        actions={
          <Button variant="primary" icon="plus" onClick={() => setAsking(true)} disabled={!data}>
            Request
          </Button>
        }
      />
      {mine.isLoading && <SkeletonRows />}
      {mine.error && <ErrorMessage error={mine.error} onRetry={mine.refetch} />}
      {data && (
        <>
          {balance && balance.allowance > 0 && (
            <p className={styles.balance}>
              Leave left: <span className="mono">{balance.left}</span> of{' '}
              <span className="mono">{balance.allowance}</span>
            </p>
          )}
          <Card title={data.employee.name}>
            <EmployeeMonth
              readOnly
              employeeId={data.employee._id}
              employeeName={data.employee.name}
              initialMonth={month}
              initialYear={year}
              onMonthChange={(m, y) => {
                setMonth(m);
                setYear(y);
              }}
            />
          </Card>
          <Card title="My requests" padded={false}>
            {data.requests.length === 0 ? (
              <EmptyState title="No requests this month" />
            ) : (
              data.requests.map(r => (
                <RequestCard
                  key={r._id}
                  request={r}
                  busy={cancelling.isLoading}
                  onCancel={() => void onCancel(r._id)}
                />
              ))
            )}
          </Card>
        </>
      )}
      <RequestSheet isOpen={asking} onClose={() => setAsking(false)} businessId={businessId} />
    </div>
  );
}
