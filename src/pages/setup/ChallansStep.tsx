/**
 * @file The challans of material that is still out, as read. Only what is not clear is asked: who,
 * which item, how many, which day. Nothing is saved here; the next step saves them with the agreements.
 */
import { useState } from 'react';
import { useGetSetupChallansQuery } from '../../api/setupTalkApi';
import { Picture } from '../../components/pictures';
import { Button, Card, ErrorMessage, Notice } from '../../components/ui';
import { PageLoading } from './PageLoading';
import type { SetupChallans, SetupEdit } from '../../types';
import { ChallanLineRow } from './ChallanLineRow';
import { challanRows, toSave } from './challans';
import { Screen } from './Screen';
import { useBusinessTalk } from './talkContext';
import type { ChallanEdit } from './talkState';
import { countOf } from './words';
import styles from './Stock.module.css';
import talk from './Talk.module.css';

const TITLE = 'Any material out at sites now?';

export function ChallansStep() {
  const { businessId, go } = useBusinessTalk();
  const { data, error, refetch } = useGetSetupChallansQuery(businessId);
  if (data?.challans.length) return <Challans found={data} />;
  return (
    <Screen
      title={TITLE}
      text="Show me the challans and I will note it. If not, make your first one in the app."
      asking={{ step: 'challans', example: 'What is a challan?' }}
      footer={
        data && (
          <Button size="lg" variant="primary" onClick={() => go('done')}>
            Nothing is out
          </Button>
        )
      }
    >
      <Card className={talk.card}>
        {error ? (
          <ErrorMessage error={error} onRetry={refetch} />
        ) : !data ? (
          <PageLoading text="Looking through your challans" />
        ) : (
          <div className={talk.emptyCard}>
            <Picture name="challan" play className={talk.emptyPicture} />
            <Button onClick={() => go('files')}>Add photos of challans</Button>
          </div>
        )}
      </Card>
    </Screen>
  );
}

function Challans({ found }: { found: SetupChallans }) {
  const { state, set, go } = useBusinessTalk();
  const rows = challanRows(found, state);
  const [first] = useState(() => new Set(rows.filter(r => r.questions.length).map(r => r.key)));
  const [open, setOpen] = useState<string>();
  const unclear = rows.filter(r => r.questions.length).length;
  const ready = toSave(rows).length;
  const leftOut = found.challans.length - rows.length;

  const edit = (key: string, part: ChallanEdit) =>
    set(s => ({ ...s, challans: { ...s.challans, [key]: { ...s.challans[key], ...part } } }));

  const apply = (edits: SetupEdit[]) => {
    const before = state.challans;
    for (const e of edits) {
      if (e.do === 'add') continue;
      for (const i of e.rows) {
        if (!rows[i]) continue;
        if (e.do === 'remove') edit(rows[i].key, { out: true });
        else if (e.field === 'party') {
          const party = found.records.parties.find(p => p.name === e.value);
          if (party) edit(rows[i].key, { partyId: party.id });
        } else edit(rows[i].key, { [e.field]: e.value });
      }
    }
    return () => set(s => ({ ...s, challans: before }));
  };

  const next = () => {
    set(s => ({ ...s, counts: { ...s.counts, challans: ready } }));
    go(ready ? 'agreements' : 'done');
  };

  const lead = rows.filter(r => first.has(r.key));
  const shown = [...lead, ...rows.filter(r => !first.has(r.key))];
  const title = !rows.length
    ? 'No challan is left'
    : `I read ${countOf(rows.length, 'challan')}${unclear ? `. ${unclear} ${unclear === 1 ? 'needs' : 'need'} you` : ''}`;

  return (
    <Screen
      title={title}
      text="This tells me what is at each site today. Open one to see its page and items."
      asking={{
        step: 'challans',
        example: '415 is Kashyap Erectors',
        rows: rows.map(r => [r.number, r.date, r.partyName, r.site]),
        parties: found.records.parties.map(p => p.name),
        apply,
      }}
      footer={
        <Button size="lg" variant="primary" onClick={() => next()}>
          {!ready
            ? 'Continue without challans'
            : unclear
              ? `Continue, leave ${unclear} out`
              : 'Challans are right'}
        </Button>
      }
    >
      <Card className={talk.card}>
        <div className={talk.stack}>
          {rows.length > 0 && (
            <ul className={styles.list} aria-label="Challans">
              {shown.map(row => (
                <ChallanLineRow
                  key={row.key}
                  row={row}
                  records={found.records}
                  open={open === row.key}
                  onOpen={() => setOpen(o => (o === row.key ? undefined : row.key))}
                  edit={part => edit(row.key, part)}
                />
              ))}
            </ul>
          )}
          {leftOut > 0 && (
            <Notice tone="info">
              {countOf(leftOut, 'challan')} left out.{' '}
              <button
                type="button"
                className={talk.link}
                onClick={() =>
                  set(s => ({
                    ...s,
                    challans: Object.fromEntries(
                      Object.entries(s.challans).map(([k, c]) => [k, { ...c, out: false }])
                    ),
                  }))
                }
              >
                Put back
              </button>
            </Notice>
          )}
          <div className={talk.buttons}>
            <Button onClick={() => go('files')}>Add photos of challans</Button>
          </div>
        </div>
      </Card>
    </Screen>
  );
}
