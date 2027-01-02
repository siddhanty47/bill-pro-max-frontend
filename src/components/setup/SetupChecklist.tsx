/**
 * @file The first steps of a business on Home, per role (backend `SetupService`). Steps tick from
 * the records themselves. Gone when all are done, or for this person when they hide it.
 */
import { useGetSetupQuery, useUpdateSetupMutation } from '../../api/setupApi';
import { getErrorMessage } from '../../api/baseApi';
import type { SetupStepId } from '../../types';
import { Guide } from '../pictures';
import { Button, Card, CoinProgress, Icon, Notice, useToast } from '../ui';
import { CopyItems } from './CopyItems';
import styles from './SetupChecklist.module.css';

type StepText = { title: string; why: string; action: string; to: string; file?: string };

const STEPS: Record<SetupStepId, StepText> = {
  details: { title: 'Business details', why: '', action: 'Open', to: '/business' },
  items: {
    title: 'Add your items',
    why: 'Pick ready lists, then fill in counts and rates.',
    action: 'Add items',
    to: '/setup/items?from=home',
    file: '/import/items',
  },
  parties: {
    title: 'Add a party',
    why: 'The customers you give items to, and their sites.',
    action: 'Add party',
    to: '/parties?new=party',
    file: '/import/parties',
  },
  siteStock: {
    title: 'What is at each site today',
    why: 'So rent is counted for the pieces that are out already.',
    action: 'Fill in sites',
    to: '/site-stock',
  },
  challan: {
    title: 'Make your first challan',
    why: 'Stock and rent are counted from your challans.',
    action: 'New delivery',
    to: '/challans?new=delivery',
  },
  bill: {
    title: 'Make a bill',
    why: 'The app works out the rent for the days at site.',
    action: 'New bill',
    to: '/bills?new=bill',
  },
  delivery: {
    title: 'Make a delivery challan',
    why: 'When items leave the yard for a site.',
    action: 'New delivery',
    to: '/challans?new=delivery',
  },
  return: {
    title: 'Make a return challan',
    why: 'When items come back from a site.',
    action: 'New return',
    to: '/challans?new=return',
  },
  payment: {
    title: 'Record a payment',
    why: 'It is matched to the oldest unpaid bills.',
    action: 'New payment',
    to: '/transactions?new=payment',
  },
};

/** The setup with the assistant was left in the middle: go on, or do the rest by hand */
function UnfinishedTalk({ businessId }: { businessId: string }) {
  const [update, { isLoading, error }] = useUpdateSetupMutation();
  return (
    <Card className={styles.card}>
      <div className={styles.talk}>
        <Guide className={styles.guide} />
        <div className={styles.talkText}>
          <h2 className={styles.talkTitle}>Your setup is not finished</h2>
          <p className={styles.why}>
            Go on where you stopped. If you go on alone, the files you brought in are deleted.
          </p>
          {error && <Notice tone="danger">{getErrorMessage(error)}</Notice>}
          <div className={styles.buttons}>
            <Button variant="primary" to="/setup">
              Go on with setup
            </Button>
            <Button
              variant="ghost"
              loading={isLoading}
              onClick={() => void update({ businessId, input: { talkDone: true } })}
            >
              I will do the rest alone
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

export function SetupChecklist({ businessId }: { businessId: string }) {
  const toast = useToast();
  const { currentData: setup } = useGetSetupQuery(businessId, { skip: !businessId });
  const [update, { isLoading }] = useUpdateSetupMutation();
  const steps = setup?.steps ?? [];
  const done = steps.filter(s => s.done).length;
  if (setup?.talkOpen) return <UnfinishedTalk businessId={businessId} />;
  if (!setup || setup.hidden || done === steps.length) return null;
  const next = steps.find(s => !s.done);

  const change = async (input: { hidden?: boolean; siteStockDone?: boolean }) => {
    try {
      await update({ businessId, input }).unwrap();
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };

  return (
    <Card
      className={styles.card}
      title={steps.some(s => s.id === 'details') ? 'Get to your first bill' : 'Your first steps'}
      subtitle={`${done} of ${steps.length} done`}
      actions={
        <>
          <Button size="sm" variant="ghost" to="/?look=1">
            Look around
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={isLoading}
            onClick={() => void change({ hidden: true })}
          >
            Hide
          </Button>
        </>
      }
    >
      <CoinProgress value={done} max={steps.length} label="First steps" />
      <ol className={styles.steps}>
        {steps.map(({ id, done: ticked }) => {
          const text = STEPS[id];
          const now = id === next?.id;
          return (
            <li
              key={id}
              className={styles.step}
              data-state={ticked ? 'done' : now ? 'now' : 'todo'}
            >
              <span
                className={styles.mark}
                role={ticked ? 'img' : undefined}
                aria-label={ticked ? 'Done' : undefined}
              >
                {ticked && <Icon name="check" size={14} />}
              </span>
              <div className={styles.text}>
                <p className={styles.title}>{text.title}</p>
                {now && (
                  <>
                    <p className={styles.why}>{text.why}</p>
                    <div className={styles.buttons}>
                      <Button variant="primary" to={text.to}>
                        {text.action}
                      </Button>
                      {text.file && <Button to={text.file}>Import from Excel</Button>}
                      {id === 'items' && <CopyItems businessId={businessId} />}
                      {id === 'siteStock' && (
                        <Button
                          variant="ghost"
                          loading={isLoading}
                          onClick={() => void change({ siteStockDone: true })}
                        >
                          Nothing is at a site
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </div>
              {!ticked && !now && (
                <Button size="sm" variant="ghost" to={text.to}>
                  {text.action}
                </Button>
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
