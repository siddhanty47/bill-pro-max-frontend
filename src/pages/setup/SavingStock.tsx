/** @file The agreements and challans are being saved on the server: how far, and what did not work. */
import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { baseApi } from '../../api/baseApi';
import { useGetSetupStockQuery } from '../../api/setupTalkApi';
import { Button, Card, CoinProgress, Notice } from '../../components/ui';
import { Screen } from './Screen';
import { useBusinessTalk } from './talkContext';
import { countOf } from './words';
import styles from './Stock.module.css';
import talk from './Talk.module.css';

const ASK_EVERY_MS = 2000;

/** What the saved agreements and challans change. The save ends on the server, so not with the request */
const CHANGED = [
  'Party',
  'Agreement',
  'Challan',
  'Inventory',
  'Dashboard',
  'NotBilled',
  'YearClose',
  'SearchIndex',
  'AuditLog',
] as const;

export function SavingStock() {
  const dispatch = useDispatch();
  const { businessId, set } = useBusinessTalk();
  const [asking, setAsking] = useState(true);
  const { data: saved } = useGetSetupStockQuery(businessId, {
    pollingInterval: asking ? ASK_EVERY_MS : 0,
  });
  const done = saved?.status === 'done';
  if (asking && done) setAsking(false);
  const problems = saved?.problems ?? [];
  const { agreements = 0, challans = 0 } = saved ?? {};
  const clean = done && !problems.length;

  useEffect(() => {
    if (done) dispatch(baseApi.util.invalidateTags([...CHANGED]));
  }, [done, dispatch]);

  useEffect(() => {
    if (clean) {
      set(s => ({ ...s, step: 'done', counts: { ...s.counts, agreements, challans } }));
    }
  }, [clean, set, agreements, challans]);

  return (
    <Screen
      locked
      title={done ? `${countOf(challans, 'challan')} saved` : 'Saving your agreements and challans'}
      text={
        done
          ? 'These did not work. Make them by hand later: the papers are with you.'
          : 'You can leave, it goes on by itself.'
      }
      footer={
        done && (
          <Button
            size="lg"
            variant="primary"
            onClick={() =>
              set(s => ({ ...s, step: 'done', counts: { ...s.counts, agreements, challans } }))
            }
          >
            Continue
          </Button>
        )
      }
    >
      <Card className={talk.card}>
        {done ? (
          <div className={talk.stack}>
            {problems.map(p => (
              <Notice key={p.key} tone="warning">
                {p.text}
              </Notice>
            ))}
          </div>
        ) : (
          <div className={styles.saving} role="status">
            <CoinProgress
              value={saved?.done ?? 0}
              max={saved?.total ?? 1}
              label="Saving agreements and challans"
            />
            {saved?.done ?? 0} of {saved?.total ?? 0}
          </div>
        )}
      </Card>
    </Screen>
  );
}
