/** @file The inventory: as read from the files, from ready lists, or typed. Saved with the button. */
import { useState } from 'react';
import { Button, Card, Notice } from '../../components/ui';
import { EditTable } from './EditTable';
import { emptyRow, filled, hasRent, sayRows, toCheck } from './lists';
import { ReadyLists } from './ReadyLists';
import { Screen } from './Screen';
import { useBusinessTalk } from './talkContext';
import { useList } from './useList';
import { countOf } from './words';
import talk from './Talk.module.css';

export function ItemsStep() {
  const { state, go } = useBusinessTalk();
  const { rows, change, tell, save, saving, error } = useList('items');
  const [picking, setPicking] = useState(rows.length === 0);
  const count = filled(rows).length;
  const open = rows.some(r => r.error) ? 0 : rows.filter(toCheck).length;
  const note = state.notes.items;
  const read = state.counts.files > 0 && rows.some(r => !r.list);
  const next = async () => {
    if (await save()) go('parties');
  };
  const type = () => {
    change(now => [emptyRow(), ...now]);
    setPicking(false);
  };
  const asking = {
    step: 'items' as const,
    example: 'Clamps are 20 paise a day',
    rows: sayRows('items', rows),
    apply: (edits: Parameters<typeof tell>[0]) => {
      if (edits.some(e => e.do === 'add')) setPicking(false);
      return tell(edits);
    },
  };

  if (picking) {
    return (
      <Screen
        title={count ? 'Pick a ready list' : 'Let us fill your inventory'}
        text={
          count
            ? 'Look inside, then add what you own.'
            : 'Pick a list of usual sizes, type your own, or tell me what you have.'
        }
        asking={asking}
        footer={
          count > 0 ? (
            <Button size="lg" variant="primary" onClick={() => setPicking(false)}>
              Done, show my {countOf(count, 'item')}
            </Button>
          ) : (
            <>
              <Button size="lg" onClick={type}>
                I will type my own
              </Button>
              <Button size="lg" variant="ghost" loading={saving} onClick={() => void next()}>
                Skip for now
              </Button>
            </>
          )
        }
      >
        <Card className={talk.card}>
          <ReadyLists rows={rows} change={change} />
        </Card>
      </Screen>
    );
  }

  const noRent = rows.filter(r => !hasRent(r)).length;
  return (
    <Screen
      title={
        read
          ? `I found ${countOf(count, 'item')}. Is this right?`
          : `You have ${countOf(count, 'item')}`
      }
      text={
        read
          ? `${note?.joined ? `${countOf(note.joined, 'row')} ${note.joined === 1 ? 'was' : 'were'} in more than one file, I kept one of each. ` : ''}Rent is for one piece for one day. Change anything here, or tell me.`
          : 'Fill in the pieces you own and the rent for one piece for one day, or do it later.'
      }
      asking={asking}
      footer={
        <>
          {error && <Notice tone="danger">{error}</Notice>}
          <Button size="lg" variant="primary" loading={saving} onClick={() => void next()}>
            {open
              ? `Continue, leave ${open} as ${open === 1 ? 'it is' : 'they are'}`
              : count
                ? 'Inventory is right'
                : 'Skip for now'}
          </Button>
        </>
      }
    >
      <Card className={talk.card}>
        <div className={talk.stack}>
          {note?.warnings.map(w => (
            <Notice key={w} tone="warning">
              {w}
            </Notice>
          ))}
          <EditTable
            kind="items"
            rows={rows}
            change={change}
            adds={
              <>
                <Button icon="plus" onClick={() => setPicking(true)}>
                  Ready list
                </Button>
                <Button icon="plus" onClick={type}>
                  Item
                </Button>
              </>
            }
          />
          {noRent > 0 && (
            <p className={talk.small}>
              {countOf(noRent, 'item')} without a rent: bills for {noRent === 1 ? 'it' : 'them'} are
              ₹0 until you set one.
            </p>
          )}
        </div>
      </Card>
    </Screen>
  );
}
