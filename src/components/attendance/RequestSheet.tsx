/**
 * @file RequestSheet
 * @description Ask for a change to your own attendance: past days (any mark, overtime on one
 * day) or leave ahead. Dates, window and overlap are checked by the server; its message shows
 * here.
 */
import { useState, type FormEvent } from 'react';
import { useCreateAttendanceRequestMutation } from '../../api/attendanceRequestApi';
import { getErrorMessage } from '../../api/baseApi';
import {
  BottomSheet,
  Button,
  Field,
  Input,
  Notice,
  SegmentedControl,
  Textarea,
  useToast,
} from '../ui';
import { todayKey } from '../../utils/istDay';
import type { AttendanceStatus, CreateAttendanceRequestInput } from '../../types';
import styles from './RequestSheet.module.css';

const ALL: { value: AttendanceStatus; label: string }[] = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'half-day', label: 'Half day' },
  { value: 'leave', label: 'Leave' },
];
const LEAVE_ONLY = ALL.filter(o => o.value === 'leave');

export type RequestSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  businessId: string;
};

export function RequestSheet({ isOpen, onClose, businessId }: RequestSheetProps) {
  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="New request">
      {/* Mounted only while open, so each opening starts fresh */}
      {isOpen && <RequestForm businessId={businessId} onDone={onClose} />}
    </BottomSheet>
  );
}

function RequestForm({ businessId, onDone }: { businessId: string; onDone: () => void }) {
  const today = todayKey();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [picked, setPicked] = useState<AttendanceStatus>('leave');
  const [hours, setHours] = useState('');
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [serverError, setServerError] = useState<string | null>(null);
  const [create, { isLoading }] = useCreateAttendanceRequestMutation();
  const toast = useToast();

  const future = from > today;
  const status: AttendanceStatus = future ? 'leave' : picked;
  const oneDay = from !== '' && from === to;
  // Overtime only on one past-or-today present day
  const showOvertime = !future && oneDay && status === 'present';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setReasonError('Add a reason');
      return;
    }
    const data: CreateAttendanceRequestInput = { from, to, status, reason: reason.trim() };
    const ot = Number(hours);
    if (showOvertime && ot > 0) data.overtimeHours = ot;
    setServerError(null);
    try {
      await create({ businessId, data }).unwrap();
      toast.show('Request sent', 'success');
      onDone();
    } catch (error) {
      setServerError(getErrorMessage(error));
    }
  };

  return (
    <form className={styles.form} onSubmit={e => void submit(e)} noValidate>
      {serverError && <Notice tone="danger">{serverError}</Notice>}
      <div className={styles.dates}>
        <Field label="From">
          <Input type="date" value={from} onChange={e => setFrom(e.target.value)} required />
        </Field>
        <Field label="To">
          <Input type="date" value={to} onChange={e => setTo(e.target.value)} required />
        </Field>
      </div>
      <SegmentedControl
        label="What to record"
        options={future ? LEAVE_ONLY : ALL}
        value={status}
        onChange={setPicked}
      />
      {showOvertime && (
        <Field label="Overtime hours">
          <Input
            mono
            type="number"
            min="0"
            max="24"
            step="0.5"
            inputMode="decimal"
            value={hours}
            onChange={e => setHours(e.target.value)}
          />
        </Field>
      )}
      <Field label="Reason" error={reasonError} required>
        <Textarea
          rows={3}
          maxLength={500}
          value={reason}
          onChange={e => {
            setReason(e.target.value);
            setReasonError(undefined);
          }}
        />
      </Field>
      <Button variant="primary" type="submit" loading={isLoading}>
        Send request
      </Button>
    </form>
  );
}
