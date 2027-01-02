/** @file The parties: as read from the files, or typed. One row per site. Saved with the button. */
import { Picture } from '../../components/pictures';
import { Button, Card, Notice } from '../../components/ui';
import { EditTable } from './EditTable';
import { emptyRow, filled, sayRows, toCheck } from './lists';
import { Screen } from './Screen';
import { useBusinessTalk } from './talkContext';
import { useList } from './useList';
import { countOf } from './words';
import talk from './Talk.module.css';

export function PartiesStep() {
  const { state, go } = useBusinessTalk();
  const { rows, change, tell, save, saving, error } = useList('parties');
  const note = state.notes.parties;
  const names = new Set(filled(rows).map(r => r.row.name?.trim().toLowerCase())).size;
  const open = rows.some(r => r.error) ? 0 : rows.filter(toCheck).length;
  const read = state.counts.files > 0 && rows.length > 0;
  const type = () => change(now => [emptyRow(), ...now]);
  const next = async () => {
    if (await save()) go('challans');
  };

  return (
    <Screen
      title={names ? `You rent to ${countOf(names, 'party')}` : 'Who do you rent to?'}
      text={
        read
          ? `${note?.joined ? `${countOf(note.joined, 'row')} ${note.joined === 1 ? 'was' : 'were'} in more than one file, I kept one of each. ` : ''}A party with many sites has one row for each.`
          : 'Add the ones you work with now, one row for each site. More can come later.'
      }
      asking={{
        step: 'parties',
        example: 'Add Verma Builders at Aliganj',
        rows: sayRows('parties', rows),
        apply: tell,
      }}
      footer={
        <>
          {error && <Notice tone="danger">{error}</Notice>}
          <Button size="lg" variant="primary" loading={saving} onClick={() => void next()}>
            {open
              ? `Continue, leave ${open} as ${open === 1 ? 'it is' : 'they are'}`
              : names
                ? 'These are my parties'
                : 'Skip for now'}
          </Button>
        </>
      }
    >
      <Card className={talk.card}>
        {rows.length ? (
          <div className={talk.stack}>
            {note?.warnings.map(w => (
              <Notice key={w} tone="warning">
                {w}
              </Notice>
            ))}
            <EditTable
              kind="parties"
              rows={rows}
              change={change}
              adds={
                <Button icon="plus" onClick={type}>
                  Party
                </Button>
              }
            />
          </div>
        ) : (
          <div className={talk.emptyCard}>
            <Picture name="parties" play className={talk.emptyPicture} />
            <Button icon="plus" onClick={type}>
              Add a party
            </Button>
          </div>
        )}
      </Card>
    </Screen>
  );
}
