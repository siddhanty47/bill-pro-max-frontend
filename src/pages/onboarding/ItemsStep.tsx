/** @file The app's ready item lists for a business that is set up already, from its Home. */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../../api/baseApi';
import { useAddStarterItemsMutation } from '../../api/presetApi';
import { Button, Card, Notice } from '../../components/ui';
import { ReadyLists } from '../setup/ReadyLists';
import type { ListRow } from '../setup/talkState';
import { countOf } from '../setup/words';
import { SetupFrame } from './SetupFrame';
import { WithBusiness } from './WithBusiness';

export function ItemsStep() {
  return <WithBusiness>{business => <Items businessId={business._id} />}</WithBusiness>;
}

function Items({ businessId }: { businessId: string }) {
  const navigate = useNavigate();
  const [add, { isLoading, error }] = useAddStarterItemsMutation();
  const [rows, setRows] = useState<ListRow[]>([]);
  const groups = [...new Set(rows.flatMap(r => r.list ?? []))];
  const done = () => navigate('/');

  const save = async () => {
    try {
      await add({ businessId, input: { groups } }).unwrap();
      done();
    } catch {
      // Shown above the button
    }
  };

  return (
    <SetupFrame
      title="What do you give on rent?"
      hint="Pick all that fit. We add the item names; you fill in counts and rates later."
      onBack={done}
      wide
      footer={
        <>
          {error && <Notice tone="danger">{getErrorMessage(error)}</Notice>}
          <Button
            size="lg"
            variant="primary"
            disabled={!rows.length}
            loading={isLoading}
            onClick={() => void save()}
          >
            {rows.length ? `Save ${countOf(rows.length, 'item')}` : 'Save items'}
          </Button>
          <Button size="lg" variant="ghost" to="/import/items">
            I have a list in Excel or on paper
          </Button>
        </>
      }
    >
      <Card>
        <ReadyLists rows={rows} change={setRows} />
      </Card>
    </SetupFrame>
  );
}
