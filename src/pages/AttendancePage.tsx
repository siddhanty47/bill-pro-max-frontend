/**
 * @file Attendance page: the team's marks for one day (phone first). Week strip to pick the
 * day, the day's totals, then one row per employee with P / A / ½ / + buttons. Owner and
 * manager only. The day is in the URL (`?date=YYYY-MM-DD`, default today in IST).
 */
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useGetMembersQuery } from '../api/memberApi';
import { useGetAttendanceMarksQuery, useGetTeamDayQuery } from '../api/attendanceApi';
import { useGetPendingRequestCountQuery } from '../api/attendanceRequestApi';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useCanManageEmployees } from '../hooks/useCanManageEmployees';
import { useMediaQuery } from '../hooks/useMediaQuery';
import {
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  Modal,
  Notice,
  PageHeader,
  Spinner,
  TabPanel,
  Tabs,
} from '../components/ui';
import { RequestsList } from '../components/attendance/RequestsList';
import { WeekStrip } from '../components/attendance/WeekStrip';
import { TeamDayList } from '../components/attendance/TeamDayList';
import { EmployeeMonth } from '../components/attendance/EmployeeMonth';
import { dayLabel } from '../components/attendance/dayLabel';
import { restoreEntry, useSaveMarks } from '../components/attendance/useSaveMarks';
import { todayKey, weekDays } from '../utils/istDay';
import type { TeamDayCounts } from '../types';
import styles from './AttendancePage.module.css';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

type Tab = 'day' | 'requests';

/** Team list and the selected employee's month side by side from this width */
export const DESKTOP_QUERY = '(min-width: 1024px)';

function DayTotals({ counts }: { counts: TeamDayCounts }) {
  const items = [
    ['Present', counts.present],
    ['Absent', counts.absent],
    ['Half day', counts.halfDay],
    ['Leave', counts.leave],
  ] as const;
  return (
    <ul className={styles.totals} aria-label="Day totals">
      {items.map(([label, n]) => (
        <li key={label}>
          {label} <span className="mono">{n}</span>
        </li>
      ))}
      <li>
        Overtime <span className="mono">{counts.overtimeHours}h</span>
      </li>
    </ul>
  );
}

export function AttendancePage() {
  const { currentBusinessId } = useCurrentBusiness();
  const businessId = currentBusinessId ?? '';
  const canManage = useCanManageEmployees();
  const members = useGetMembersQuery(businessId, { skip: !businessId });
  const [params, setParams] = useSearchParams();
  const raw = params.get('date');
  const date = raw && DAY.test(raw) ? raw : todayKey();
  const week = weekDays(date);
  const [confirming, setConfirming] = useState(false);
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const { save, isSaving } = useSaveMarks(businessId);

  const tab: Tab = params.get('tab') === 'requests' ? 'requests' : 'day';
  const skip = !businessId || !canManage;
  const pending = useGetPendingRequestCountQuery({ businessId }, { skip });
  const dayQuery = useGetTeamDayQuery({ businessId, date }, { skip: skip || tab !== 'day' });
  const marksQuery = useGetAttendanceMarksQuery(
    { businessId, from: week[0], to: week[6] },
    { skip: skip || tab !== 'day' }
  );
  const day = dayQuery.data?.data;

  const selectTab = (next: string) =>
    setParams(p => {
      if (next === 'requests') p.set('tab', 'requests');
      else p.delete('tab');
      return p;
    });

  const select = (next: string) =>
    setParams(p => {
      p.set('date', next);
      return p;
    });

  if (members.isLoading) return <Spinner />;
  if (!canManage) {
    return (
      <>
        <PageHeader title="Attendance" />
        <EmptyState title="You don't have access to attendance" />
      </>
    );
  }

  // What "Mark all present" clears: every mark except work on an off day (that is pay)
  const marked =
    day?.rows.filter(r => r.status !== null && !(r.isOffDay && r.status === 'present')) ?? [];
  const wanted = params.get('employee');
  const selected = day?.rows.find(r => r.employeeId === wanted) ?? day?.rows[0];
  const selectEmployee = (id: string) =>
    setParams(
      p => {
        p.set('employee', id);
        return p;
      },
      { replace: true }
    );

  const clearAll = async () => {
    if (!day) return;
    setConfirming(false);
    await save(
      marked.map(r => ({ employeeId: r.employeeId, date: day.date, status: null })),
      `Marks cleared for ${dayLabel(day.date)}`,
      marked.map(r => restoreEntry(r.employeeId, day.date, r))
    );
  };

  return (
    <div className={styles.page}>
      <PageHeader
        title="Attendance"
        actions={
          tab === 'day' && (
            <Button disabled={marked.length === 0 || isSaving} onClick={() => setConfirming(true)}>
              Mark all present
            </Button>
          )
        }
      />
      <Tabs
        idPrefix="attendance"
        tabs={[
          { id: 'day', label: 'Day' },
          { id: 'requests', label: 'Requests', count: pending.data?.data.count },
        ]}
        activeTab={tab}
        onChange={selectTab}
      />
      {tab === 'requests' ? (
        <TabPanel idPrefix="attendance" tabId="requests">
          <RequestsList businessId={businessId} />
        </TabPanel>
      ) : (
        <TabPanel idPrefix="attendance" tabId="day">
          <WeekStrip selected={date} marks={marksQuery.data?.data} onSelect={select} />
          {dayQuery.isLoading && <Spinner />}
          {dayQuery.error && <ErrorMessage error={dayQuery.error} onRetry={dayQuery.refetch} />}
          {day && (
            <>
              {day.holiday && <Notice tone="info">{`Holiday: ${day.holiday}`}</Notice>}
              <DayTotals counts={day.counts} />
              <div className={isDesktop ? styles.split : undefined}>
                <Card padded={false}>
                  {day.rows.length === 0 ? (
                    <EmptyState title="No employees on this day" />
                  ) : (
                    <TeamDayList
                      businessId={businessId}
                      day={day}
                      selectedId={isDesktop ? selected?.employeeId : undefined}
                      onSelect={isDesktop ? selectEmployee : undefined}
                    />
                  )}
                </Card>
                {isDesktop && selected && (
                  <Card title={selected.name}>
                    <EmployeeMonth
                      key={`${selected.employeeId}-${date.slice(0, 7)}`}
                      employeeId={selected.employeeId}
                      employeeName={selected.name}
                      initialMonth={Number(date.slice(5, 7))}
                      initialYear={Number(date.slice(0, 4))}
                    />
                  </Card>
                )}
              </div>
            </>
          )}
        </TabPanel>
      )}
      <Modal
        isOpen={confirming}
        onClose={() => setConfirming(false)}
        title={`Clear every mark for ${dayLabel(date)}?`}
        footer={
          <>
            <Button onClick={() => setConfirming(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => void clearAll()}>
              Clear marks
            </Button>
          </>
        }
      >
        <p>
          Absences, half days, leave and overtime on working days are removed. Work on off days
          stays.
        </p>
      </Modal>
    </div>
  );
}
