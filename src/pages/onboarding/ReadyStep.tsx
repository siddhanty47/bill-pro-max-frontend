/** @file End of setup: what is there now, and the way to Home, where the checklist goes on. */
import { useGetSetupQuery } from '../../api/setupApi';
import { Button, Card, CoinMark } from '../../components/ui';
import type { Business, SetupStepId } from '../../types';
import { billingSummary, readChoices } from './billingChoices';
import { SetupFrame } from './SetupFrame';
import { WithBusiness } from './WithBusiness';
import styles from './Onboarding.module.css';

export function ReadyStep() {
  return <WithBusiness>{business => <Ready business={business} />}</WithBusiness>;
}

function Ready({ business }: { business: Business }) {
  const { data: setup } = useGetSetupQuery(business._id);
  const has = (id: SetupStepId) => setup?.steps.find(s => s.id === id)?.done;
  const next = !has('items')
    ? 'add your items'
    : !has('parties')
      ? 'add the parties you give items to'
      : 'say what is at each site today';
  const choices = readChoices(business);
  return (
    <SetupFrame
      title="Your business is ready"
      footer={
        <>
          <Button size="lg" variant="primary" to="/">
            Open Home
          </Button>
          <Button size="lg" variant="ghost" to="/?look=1">
            Look around first
          </Button>
        </>
      }
    >
      <CoinMark rolls={1} size={96} className={styles.bigCoins} />
      <Card>
        <p className={styles.readyName}>{business.name}</p>
        <p className={styles.choiceDetail}>{billingSummary(choices)}</p>
      </Card>
      <p className={styles.next}>Next: {next}. Home shows each step up to your first bill.</p>
    </SetupFrame>
  );
}
