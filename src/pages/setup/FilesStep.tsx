/** @file All papers at once, in any order. They are sent as they are chosen and read in the next step. */
import { useRef, useState, type DragEvent } from 'react';
import { getErrorMessage } from '../../api/baseApi';
import { useGetSetupFilesQuery, useRemoveSetupFileMutation } from '../../api/setupTalkApi';
import { Picture, type PictureName } from '../../components/pictures';
import { Button, Card, ErrorMessage, IconButton, Spinner, useToast } from '../../components/ui';
import { Screen } from './Screen';
import { useBusinessTalk } from './talkContext';
import { FILE_TYPES, LIMITS, sizeText, useUploads } from './useUploads';
import { countOf } from './words';
import styles from './Files.module.css';
import talk from './Talk.module.css';

const PAPERS: { picture: PictureName; title: string; detail: string }[] = [
  { picture: 'items', title: 'Inventory', detail: 'Stock register, rent list' },
  { picture: 'parties', title: 'Parties', detail: 'Customer list, Tally ledger' },
  { picture: 'agreement', title: 'Agreements', detail: 'Signed rent papers' },
  { picture: 'challan', title: 'Challans', detail: 'Only if material is still out' },
];
const typeOf = (name: string) => (/\.(\w{1,4})$/.exec(name)?.[1] ?? 'file').replace('jpeg', 'jpg');

export function FilesStep() {
  const { businessId, set, go } = useBusinessTalk();
  const toast = useToast();
  const { data: files = [], error, refetch, isLoading } = useGetSetupFilesQuery(businessId);
  const [remove] = useRemoveSetupFileMutation();
  const { uploads, sending, bring, forget } = useUploads(businessId, files);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const some = files.length + uploads.length > 0;

  const next = (step: 'reading' | 'items') => {
    set(s => ({ ...s, counts: { ...s.counts, files: files.length } }));
    go(step);
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (e.dataTransfer.files.length) bring([...e.dataTransfer.files]);
  };
  const takeOut = async (fileId: string) => {
    try {
      await remove({ businessId, fileId }).unwrap();
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };

  return (
    <Screen
      title="Now give me all your papers"
      text="All together, in any order. I sort them, and you check before anything is added. A file brings more detail than typing."
      asking={{ step: 'files', example: 'Do you need my old bills?' }}
      footer={
        files.length > 0 ? (
          <Button size="lg" variant="primary" disabled={sending} onClick={() => next('reading')}>
            {sending ? 'Bringing your files in…' : `Read my ${countOf(files.length, 'file')}`}
          </Button>
        ) : (
          !sending && (
            <Button size="lg" variant="ghost" onClick={() => next('items')}>
              I have no files
            </Button>
          )
        )
      }
    >
      <Card className={talk.card}>
        <div className={talk.stack}>
          <ul className={`${styles.four} ${styles.papers}`}>
            {PAPERS.map(({ picture, title, detail }) => (
              <li key={title}>
                <Picture name={picture} className={styles.picture} />
                <b>{title}</b>
                <span className={styles.detail}>{detail}</span>
              </li>
            ))}
          </ul>
          {error ? (
            <ErrorMessage error={error} onRetry={refetch} />
          ) : isLoading ? (
            <Spinner />
          ) : (
            <div
              className={styles.drop}
              data-over={over || undefined}
              onDragOver={e => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={drop}
            >
              <input
                ref={input}
                type="file"
                hidden
                multiple
                accept={FILE_TYPES}
                aria-label="Choose files"
                onChange={e => {
                  bring([...(e.target.files ?? [])]);
                  e.target.value = '';
                }}
              />
              {some ? (
                <>
                  <ul className={styles.list} aria-label="Your files">
                    {uploads.map(u => (
                      <li key={u.id} data-wrong={u.error ? '' : undefined}>
                        <span className={styles.kind}>{typeOf(u.name)}</span>
                        <span className={styles.name}>
                          {u.name}
                          {u.error && <small>Not added. {u.error}</small>}
                        </span>
                        {u.error ? (
                          <IconButton
                            icon="close"
                            label={`Close the message about ${u.name}`}
                            onClick={() => forget(u.id)}
                          />
                        ) : (
                          <Spinner />
                        )}
                      </li>
                    ))}
                    {files.map(f => (
                      <li key={f.id}>
                        <span className={styles.kind}>{typeOf(f.name)}</span>
                        <span className={styles.name}>{f.name}</span>
                        <IconButton
                          icon="close"
                          label={`Remove ${f.name}`}
                          onClick={() => void takeOut(f.id)}
                        />
                      </li>
                    ))}
                  </ul>
                  <p>
                    {countOf(files.length, 'file')},{' '}
                    {sizeText(files.reduce((n, f) => n + f.size, 0))}
                  </p>
                  <Button onClick={() => input.current?.click()}>Add more</Button>
                </>
              ) : (
                <>
                  <p>Excel, PDF or photos</p>
                  <Button variant="primary" onClick={() => input.current?.click()}>
                    Choose files
                  </Button>
                </>
              )}
              <p className={styles.note}>
                Up to {LIMITS.files} files, {LIMITS.fileMb} MB each, {LIMITS.totalMb} MB together
              </p>
            </div>
          )}
          <p className={styles.note}>
            No need for old bills: new ones are made from your challans. Files are read by AI from
            OpenAI, and deleted here when setup is done, at the latest after 7 days.
          </p>
        </div>
      </Card>
    </Screen>
  );
}
