import { useRef, useState } from 'react';
import { getErrorMessage } from '../../api/baseApi';
import { useGetImportsQuery, useReadImportMutation } from '../../api/importApi';
import { Button, Card, Notice } from '../../components/ui';
import type { ImportKind, ImportTable } from '../../types';
import { formatDate } from '../../utils/format';
import { shrinkImage } from '../../utils/shrinkImage';
import { countOf, KINDS, MAX_FILE_MB, MAX_PAGES } from './importText';
import { UndoButton } from './UndoButton';
import styles from './Import.module.css';

/** Step 1: pick a file. Earlier imports are listed under it, to take one back. */
export function ChooseFile({
  businessId,
  kind,
  onRead,
}: {
  businessId: string;
  kind: ImportKind;
  onRead: (file: File, table: ImportTable) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [read, { isLoading }] = useReadImportMutation();
  const [byAi, setByAi] = useState(false);
  const [error, setError] = useState<string>();
  const { data: earlier = [] } = useGetImportsQuery({ businessId, kind });

  const open = async (chosen: File | undefined) => {
    if (!chosen || isLoading) return;
    const isPhoto = chosen.type.startsWith('image/');
    setByAi(isPhoto || chosen.type === 'application/pdf');
    const file = isPhoto ? await shrinkImage(chosen) : chosen;
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      setError(`This file is too big. Choose one under ${MAX_FILE_MB} MB.`);
      return;
    }
    setError(undefined);
    try {
      onRead(file, await read({ businessId, kind, file }).unwrap());
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <>
      <div
        className={styles.drop}
        onDragOver={e => e.preventDefault()}
        onDrop={e => {
          e.preventDefault();
          void open(e.dataTransfer.files[0]);
        }}
      >
        <p className={styles.dropTitle}>Excel, CSV, PDF or photo</p>
        <p className={styles.muted}>{KINDS[kind].columns}</p>
        <Button
          variant="primary"
          size="lg"
          loading={isLoading}
          onClick={() => input.current?.click()}
        >
          Choose file
        </Button>
        <p className={styles.muted} role="status">
          {isLoading && byAi
            ? 'Reading the page. This can take a minute.'
            : `A PDF (up to ${MAX_PAGES} pages) or photo is read by AI from OpenAI. We do not keep it.`}
        </p>
        <input
          ref={input}
          type="file"
          hidden
          aria-label="File"
          accept=".pdf,application/pdf,image/jpeg,image/png,image/webp,.xlsx,.csv,.tsv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={e => {
            void open(e.target.files?.[0]);
            // The same file can be chosen again after it was corrected
            e.target.value = '';
          }}
        />
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {earlier.length > 0 && (
        <Card title="Earlier imports" padded={false}>
          <ul className={styles.list}>
            {earlier.map(i => (
              <li key={i.importId} className={styles.row}>
                <span className={styles.rowText}>
                  <span className={styles.rowTitle}>{i.fileName}</span>
                  <span className={styles.muted}>
                    {countOf(kind, i.added)} · {formatDate(i.createdAt)}
                    {i.byName && ` · ${i.byName}`}
                  </span>
                </span>
                {i.undone ? (
                  <span className={styles.muted}>Taken back</span>
                ) : (
                  <UndoButton businessId={businessId} kind={kind} result={i} />
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
