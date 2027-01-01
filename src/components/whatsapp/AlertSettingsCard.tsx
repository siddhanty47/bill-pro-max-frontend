/**
 * @fileoverview Which WhatsApp alerts the user gets from the current business, and when. The rows
 * come from the backend (only those their role may read), so a new one needs no change here.
 */
import { getErrorMessage } from '../../api/baseApi';
import { useGetAlertSettingsQuery, useUpdateAlertSettingsMutation } from '../../api/whatsappApi';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import type { AlertSettingsInput, AlertTiming } from '../../types';
import { Button, Card, ErrorMessage, Notice, Select, SkeletonRows, Switch, useToast } from '../ui';
import styles from './WhatsApp.module.css';

const TIMINGS: { value: AlertTiming; label: string }[] = [
  { value: 'instant', label: 'At once' },
  { value: 'grouped', label: 'Every 10 minutes' },
  { value: 'daily', label: 'Once a day, 8 pm' },
  { value: 'off', label: 'Off' },
];

const DEFAULT_QUIET = { from: 21, to: 8 };

const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
const HOURS = Array.from({ length: 24 }, (_, h) => h);

export function AlertSettingsCard() {
  const { currentBusiness, currentBusinessId } = useCurrentBusiness();
  const toast = useToast();
  const { data, error, refetch } = useGetAlertSettingsQuery(currentBusinessId ?? '', {
    skip: !currentBusinessId,
  });
  const [update] = useUpdateAlertSettingsMutation();
  if (!currentBusinessId) return null;

  const save = async (change: AlertSettingsInput) => {
    try {
      await update({ businessId: currentBusinessId, change }).unwrap();
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };

  const quiet = data?.quietHours;
  const hour = (which: 'from' | 'to', label: string) => (
    <Select
      aria-label={label}
      value={quiet?.[which]}
      onChange={e => void save({ quietHours: { ...quiet!, [which]: Number(e.target.value) } })}
    >
      {HOURS.map(h => (
        <option key={h} value={h} disabled={h === quiet?.[which === 'from' ? 'to' : 'from']}>
          {hourLabel(h)}
        </option>
      ))}
    </Select>
  );

  return (
    <Card title={`WhatsApp alerts${currentBusiness ? `: ${currentBusiness.name}` : ''}`}>
      {error ? (
        <ErrorMessage error={error} onRetry={() => void refetch()} />
      ) : !data ? (
        <SkeletonRows message="Loading alerts…" />
      ) : (
        <div className={styles.rows}>
          <p>Changes other people make. You get nothing for your own.</p>
          {data.paused && (
            <Notice tone="warning" title="All alerts are paused">
              <Button size="sm" onClick={() => void save({ paused: false })}>
                Turn alerts on
              </Button>
            </Notice>
          )}
          {data.rows.map(row => (
            <div key={row.id} className={styles.row}>
              <span>{row.label}</span>
              <Select
                aria-label={row.label}
                value={row.timing}
                onChange={e => void save({ timings: { [row.id]: e.target.value as AlertTiming } })}
              >
                {TIMINGS.map(t => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </div>
          ))}
          <div className={`${styles.row} ${styles.quiet}`}>
            <span>Quiet hours</span>
            <div className={styles.hours}>
              {quiet && (
                <>
                  {hour('from', 'Quiet from')}
                  <span>to</span>
                  {hour('to', 'Quiet until')}
                </>
              )}
              <Switch
                label="Quiet hours"
                checked={!!quiet}
                onChange={on => void save({ quietHours: on ? DEFAULT_QUIET : null })}
              />
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
