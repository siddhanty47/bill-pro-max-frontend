/**
 * @file Team › Holidays: the business holiday list for a year. A holiday is an off day for
 * every employee; working it is paid by the employee's off-day rule.
 */
import { useState, type FormEvent } from 'react';
import {
  useCreateHolidayMutation,
  useDeleteHolidayMutation,
  useGetHolidaysQuery,
} from '../../api/holidayApi';
import { getErrorMessage } from '../../api/baseApi';
import {
  DateInput,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorMessage,
  ListToolbar,
  Field,
  IconButton,
  Input,
  Modal,
  Notice,
  useToast,
  type Column,
} from '../../components/ui';
import { holidayDate } from './policySummary';
import type { Holiday } from '../../types';
import styles from './HolidaysTab.module.css';

const NOUN = { one: 'holiday', many: 'holidays' };

export function HolidaysTab({ businessId }: { businessId: string }) {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [addError, setAddError] = useState<string>();
  const [deleting, setDeleting] = useState<Holiday | null>(null);
  const toast = useToast();

  const { data, isLoading, error, refetch } = useGetHolidaysQuery({
    businessId,
    from: `${year}-01-01`,
    to: `${year}-12-31`,
  });
  const [createHoliday, { isLoading: isAdding }] = useCreateHolidayMutation();
  const [deleteHoliday, { isLoading: isDeleting }] = useDeleteHolidayMutation();

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!date || !name.trim()) {
      setAddError('Pick a date and a name');
      return;
    }
    setAddError(undefined);
    try {
      await createHoliday({ businessId, data: { date, name: name.trim() } }).unwrap();
      setDate('');
      setName('');
      toast.show('Holiday added');
    } catch (err) {
      setAddError(getErrorMessage(err));
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await deleteHoliday({ businessId, id: deleting._id }).unwrap();
      toast.show('Holiday deleted');
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
    setDeleting(null);
  };

  const remove = (h: Holiday) => (
    <IconButton icon="close" label={`Delete ${h.name}`} onClick={() => setDeleting(h)} />
  );

  const columns: Column<Holiday>[] = [
    { key: 'date', header: 'Date', nowrap: true, render: h => holidayDate(h.date) },
    { key: 'name', header: 'Holiday' },
    { key: 'actions', header: '', align: 'right', nowrap: true, render: remove },
  ];

  return (
    <div className={styles.stack}>
      <ListToolbar
        noun={NOUN}
        filters={[
          {
            id: 'year',
            label: 'Year',
            quick: true,
            required: true,
            value: String(year),
            onChange: v => setYear(Number(v)),
            options: [thisYear - 1, thisYear, thisYear + 1].map(y => ({
              value: String(y),
              label: String(y),
            })),
          },
        ]}
      />

      <Card>
        <form className={styles.addRow} onSubmit={add} noValidate>
          <Field label="Date" className={styles.date}>
            <DateInput value={date} onChange={setDate} clearable />
          </Field>
          <Field label="Holiday name" className={styles.holidayName}>
            <Input
              autoComplete="off"
              placeholder="Diwali"
              value={name}
              maxLength={60}
              onChange={e => setName(e.target.value)}
            />
          </Field>
          <Button type="submit" icon="plus" loading={isAdding} className={styles.addButton}>
            Add holiday
          </Button>
        </form>
        {addError && (
          <Notice tone="danger" className={styles.notice}>
            {addError}
          </Notice>
        )}
      </Card>

      {error ? (
        <ErrorMessage error={error} onRetry={refetch} />
      ) : (
        <Card padded={false} flush>
          <DataTable
            aria-label="Holidays"
            noun={NOUN}
            loading={isLoading && 'Loading holidays…'}
            columns={columns}
            rows={data ?? []}
            rowKey={h => h._id}
            empty={<EmptyState title={`No holidays in ${year}`} />}
            mobile={{
              title: h => h.name,
              subtitle: h => holidayDate(h.date),
              actions: remove,
              actionsPlacement: 'trailing',
            }}
          />
        </Card>
      )}

      <Modal
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete holiday?"
        footer={
          <>
            <Button onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="danger" loading={isDeleting} onClick={() => void confirmDelete()}>
              Delete
            </Button>
          </>
        }
      >
        {deleting && `${deleting.name}, ${holidayDate(deleting.date)}`}
      </Modal>
    </div>
  );
}
