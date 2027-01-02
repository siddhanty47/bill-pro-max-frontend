/**
 * @file The assistant reads the files. What it finds goes into the lists of the next steps; a file
 * that could not be read can be tried again or left.
 */
import { useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../../api/baseApi';
import {
  useGetSetupFilesQuery,
  useLazyGetSetupListQuery,
  useReadSetupFilesMutation,
} from '../../api/setupTalkApi';
import { Guide, Picture, type PictureName } from '../../components/pictures';
import { Button, Card, Notice } from '../../components/ui';
import type { SetupFile, SetupFileKind } from '../../types';
import { fromFiles, withMore } from './lists';
import { Screen } from './Screen';
import { useBusinessTalk } from './talkContext';
import { countOf } from './words';
import styles from './Files.module.css';
import talk from './Talk.module.css';

/** The API allows 500 requests in 15 minutes to one person */
const ASK_EVERY_MS = 4000;
const SEE_IT_MS = 1600;
const KINDS: { kind: SetupFileKind; label: string; picture: PictureName }[] = [
  { kind: 'items', label: 'Inventory', picture: 'items' },
  { kind: 'parties', label: 'Parties', picture: 'parties' },
  { kind: 'challan', label: 'Challans', picture: 'challan' },
  { kind: 'agreement', label: 'Agreements', picture: 'agreement' },
];
const toRead = (f: SetupFile) => f.status === 'waiting' || f.status === 'reading';

export function ReadingStep() {
  const { businessId, state, set, go } = useBusinessTalk();
  const [asking, setAsking] = useState(true);
  const { data: files, isFetching } = useGetSetupFilesQuery(businessId, {
    pollingInterval: asking ? ASK_EVERY_MS : 0,
    refetchOnMountOrArgChange: true,
  });
  const [read, { isLoading: starting, error: readError }] = useReadSetupFilesMutation();
  // One each: a second question with the same one lets go of the first answer
  const [getItems] = useLazyGetSetupListQuery();
  const [getParties] = useLazyGetSetupListQuery();
  const [listError, setError] = useState<string>();
  const error = readError ? getErrorMessage(readError) : listError;
  const [going, setGoing] = useState(false);
  const started = useRef(false);

  const all = files ?? [];
  const left = all.filter(toRead);
  const failed = all.filter(f => f.status === 'failed');
  const empty = all.filter(f => f.status === 'read' && f.error);
  const done = !!files && !left.length && !starting;
  if (asking === done && !isFetching) setAsking(!done);

  // Files that nobody reads yet, also after a reload of this page
  const waiting = all.some(f => f.status === 'waiting');
  useEffect(() => {
    if (!waiting || started.current) return;
    started.current = true;
    void read(businessId);
  });

  const goOn = async () => {
    setGoing(true);
    setError(undefined);
    try {
      const [items, parties] = await Promise.all([
        getItems({ businessId, kind: 'items' }).unwrap(),
        getParties({ businessId, kind: 'parties' }).unwrap(),
      ]);
      const have = state.lists;
      const lists = {
        items: have.items?.length ? withMore(have.items, items) : fromFiles(items),
        parties: have.parties?.length ? withMore(have.parties, parties) : fromFiles(parties),
      };
      set(s => ({
        ...s,
        lists,
        notes: {
          items: { joined: items.joined, warnings: items.warnings },
          parties: { joined: parties.joined, warnings: parties.warnings },
        },
      }));
      // Brought in later, for example only photos of challans: straight on to what is new
      const same = (kind: 'items' | 'parties') =>
        !!state.saved[kind] && lists[kind].length === have[kind]?.length;
      go(!same('items') ? 'items' : !same('parties') ? 'parties' : 'challans');
    } catch (err) {
      setError(getErrorMessage(err));
      setGoing(false);
    }
  };

  const clean = done && !failed.length && !empty.length && !error && !going;
  const latest = useRef(goOn);
  useEffect(() => {
    latest.current = goOn;
  });
  useEffect(() => {
    if (!clean) return;
    const timer = setTimeout(() => void latest.current(), SEE_IT_MS);
    return () => clearTimeout(timer);
  }, [clean]);

  const finished = all.length - left.length;
  const found = (kind: SetupFileKind) => all.reduce((n, f) => n + (f.found[kind] ?? 0), 0);
  const status = !files
    ? 'Starting'
    : !done
      ? `Read ${finished} of ${countOf(all.length, 'file')}`
      : failed.length
        ? `${countOf(failed.length, 'file')} could not be read.`
        : 'Done. Let us check it together, starting with your inventory.';

  return (
    <Screen
      title="Reading your files"
      text="Many photos take a few minutes. You can also leave: I go on reading."
      mood="still"
      footer={
        (done || error) && (
          <>
            {(failed.length > 0 || error) && (
              <Button size="lg" loading={starting} onClick={() => void read(businessId)}>
                Try again
              </Button>
            )}
            {done && !clean && (
              <Button size="lg" variant="primary" loading={going} onClick={() => void goOn()}>
                {failed.length ? 'Go on without them' : 'Continue'}
              </Button>
            )}
          </>
        )
      }
    >
      <Card className={talk.card}>
        <div className={talk.stack}>
          <div className={styles.eat} aria-hidden="true">
            <Guide
              mood={done ? (failed.length ? 'calm' : 'happy') : 'eating'}
              className={styles.eater}
            />
            {left.slice(0, 1).map(f => (
              <span
                key={f.id}
                className={styles.paper}
                data-side={finished % 2 ? 'right' : undefined}
              >
                {f.name}
              </span>
            ))}
          </div>
          <ul className={styles.four}>
            {KINDS.map(({ kind, label, picture }) => (
              <li key={kind} data-hit={found(kind) ? '' : undefined}>
                <Picture name={picture} className={styles.picture} />
                <span className={styles.number}>{found(kind)}</span>
                <b>{label}</b>
              </li>
            ))}
          </ul>
          <p className={styles.note} role="status">
            {status}
          </p>
          {error && <Notice tone="danger">{error}</Notice>}
          {done && failed.length + empty.length > 0 && (
            <ul className={styles.list} aria-label="Files without a result">
              {[...failed, ...empty].map(f => (
                <li key={f.id} data-wrong="">
                  <span className={styles.name}>
                    {f.name}
                    <small>{f.error}</small>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
    </Screen>
  );
}
