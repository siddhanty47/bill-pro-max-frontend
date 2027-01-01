/** @file Setup, step 3: pick the app's ready item lists that fit the yard. */
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getErrorMessage } from '../../api/baseApi';
import { useAddStarterItemsMutation, useGetStarterGroupsQuery } from '../../api/presetApi';
import { Button, Checkbox, ErrorMessage, Notice, Spinner } from '../../components/ui';
import type { Business } from '../../types';
import { SetupFrame } from './SetupFrame';
import { WithBusiness } from './WithBusiness';
import styles from './Onboarding.module.css';

export function ItemsStep() {
  return <WithBusiness>{business => <Items business={business} />}</WithBusiness>;
}

function Items({ business }: { business: Business }) {
  const navigate = useNavigate();
  // Opened from the checklist on Home rather than as a step of setup
  const [params] = useSearchParams();
  const fromHome = params.get('from') === 'home';
  const { data: groups, error: loadError, refetch } = useGetStarterGroupsQuery();
  const [add, { isLoading }] = useAddStarterItemsMutation();
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const count = (groups ?? [])
    .filter(g => picked.includes(g.id))
    .reduce((n, g) => n + g.itemCount, 0);
  const done = () => navigate(fromHome ? '/' : '/setup/parties');

  const save = async () => {
    setError(undefined);
    try {
      await add({ businessId: business._id, input: { groups: picked } }).unwrap();
      done();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <SetupFrame
      title="What do you give on rent?"
      hint="Pick all that fit. We add the item names; you fill in counts and rates later."
      step={fromHome ? undefined : 2}
      onBack={() => navigate(fromHome ? '/' : '/setup/billing')}
      onSkip={fromHome ? undefined : done}
      footer={
        <>
          {error && <Notice tone="danger">{error}</Notice>}
          <Button
            size="lg"
            variant="primary"
            disabled={count === 0}
            loading={isLoading}
            onClick={() => void save()}
          >
            {count === 0 ? 'Add items' : `Add ${count} items`}
          </Button>
          <Button size="lg" variant="ghost" to={`/import/items${fromHome ? '' : '?from=setup'}`}>
            I have a list in Excel or on paper
          </Button>
        </>
      }
    >
      {loadError ? (
        <ErrorMessage error={loadError} onRetry={refetch} />
      ) : !groups ? (
        <Spinner />
      ) : (
        <ul className={styles.groups}>
          {groups.map(g => (
            <li key={g.id} className={styles.group} data-on={picked.includes(g.id) || undefined}>
              <Checkbox
                checked={picked.includes(g.id)}
                onChange={e =>
                  setPicked(p => (e.target.checked ? [...p, g.id] : p.filter(id => id !== g.id)))
                }
                label={
                  <span className={styles.groupLabel}>
                    <span className={styles.choiceText}>
                      <span className={styles.choiceTitle}>{g.name}</span>
                      <span className={styles.choiceDetail}>{g.description}</span>
                    </span>
                    <span className={styles.groupCount}>{g.itemCount} items</span>
                  </span>
                }
              />
            </li>
          ))}
        </ul>
      )}
    </SetupFrame>
  );
}
