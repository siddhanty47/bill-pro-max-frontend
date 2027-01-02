/** @file The app's lists of usual sizes: look inside one, then add it or take it out. */
import { useState } from 'react';
import { useGetStarterGroupsQuery } from '../../api/presetApi';
import { Picture, type PictureName } from '../../components/pictures';
import { Button, ErrorMessage, Spinner } from '../../components/ui';
import type { Change } from './EditTable';
import { withoutReadyList, withReadyList } from './lists';
import type { ListRow } from './talkState';
import { countOf } from './words';
import styles from './EditTable.module.css';

const PICTURES: Record<string, PictureName> = {
  cuplock: 'cuplock',
  props: 'props',
  frames: 'frames',
  plates: 'plates',
  pipes: 'pipes',
};

export function ReadyLists({ rows, change }: { rows: ListRow[]; change: Change }) {
  const { data: groups, error, refetch } = useGetStarterGroupsQuery();
  const [picked, setPicked] = useState<string>();
  if (error) return <ErrorMessage error={error} onRetry={refetch} />;
  const open = groups?.find(g => g.id === picked) ?? groups?.[0];
  if (!groups || !open) return <Spinner />;
  const has = (id: string) => rows.some(r => r.list === id);

  return (
    <div className={styles.ready}>
      <div className={styles.lists} role="group" aria-label="Ready lists">
        {groups.map(g => (
          <button
            key={g.id}
            type="button"
            aria-pressed={g.id === open.id}
            onClick={() => setPicked(g.id)}
          >
            <Picture name={PICTURES[g.id] ?? 'items'} className={styles.listPicture} />
            <span>
              <b>{g.name}</b>
              {has(g.id) ? 'Added' : countOf(g.itemCount, 'item')}
            </span>
          </button>
        ))}
      </div>
      <section className={styles.preview} aria-label={open.name}>
        <h2>{open.name}</h2>
        <ul tabIndex={0} aria-label={`Items in ${open.name}`}>
          {open.items.map(i => (
            <li key={i.code}>{i.name}</li>
          ))}
        </ul>
        {has(open.id) ? (
          <Button onClick={() => change(now => withoutReadyList(now, open.id))}>Take it out</Button>
        ) : (
          <Button variant="primary" onClick={() => change(now => withReadyList(now, open))}>
            Add these {countOf(open.itemCount, 'item')}
          </Button>
        )}
      </section>
    </div>
  );
}
