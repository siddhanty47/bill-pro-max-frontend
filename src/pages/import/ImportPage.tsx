/**
 * @file Import parties or items from Excel or CSV: choose a file, say which column is which, look
 * at the rows, add. Nothing is stored before Add, and the last step can take it back.
 */
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ErrorMessage, PageHeader, Steps } from '../../components/ui';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import type { ImportKind, ImportResult, ImportTable } from '../../types';
import { ChooseFile } from './ChooseFile';
import { DoneStep } from './DoneStep';
import { KINDS } from './importText';
import { MatchColumns, type Columns } from './MatchColumns';
import { ReviewRows } from './ReviewRows';
import styles from './Import.module.css';

const STEPS = ['File', 'Columns', 'Check'];

export function ImportPage({ kind }: { kind: ImportKind }) {
  const { currentBusinessId } = useCurrentBusiness();
  if (!currentBusinessId) return <ErrorMessage error={{ message: 'Please select a business' }} />;
  // Another business or list starts over: rows of one must never be added to the other
  return <Import key={`${currentBusinessId}|${kind}`} businessId={currentBusinessId} kind={kind} />;
}

function Import({ businessId, kind }: { businessId: string; kind: ImportKind }) {
  const [params] = useSearchParams();
  const [file, setFile] = useState<File>();
  const [table, setTable] = useState<ImportTable>();
  const [columns, setColumns] = useState<Columns>();
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ImportResult>();
  const of = { businessId, kind };

  const startOver = () => {
    setFile(undefined);
    setTable(undefined);
    setColumns(undefined);
    setChecking(false);
    setResult(undefined);
  };
  const opened = (chosen: File, read: ImportTable) => {
    setFile(chosen);
    setTable(read);
    setColumns({ match: read.match, ratePer: read.ratePer });
  };
  const at = result ? 3 : !table ? 0 : checking ? 2 : 1;

  return (
    <div className={styles.page}>
      <PageHeader title={KINDS[kind].title} />
      <Steps steps={STEPS} current={at} label="Import steps" />
      {at === 0 && <ChooseFile {...of} onRead={opened} />}
      {at === 1 && table && columns && file && (
        <MatchColumns
          {...of}
          file={file}
          table={table}
          value={columns}
          onChange={setColumns}
          onRead={opened}
          onBack={startOver}
          onNext={() => setChecking(true)}
        />
      )}
      {at === 2 && table && columns && (
        <ReviewRows
          {...of}
          table={table}
          columns={columns}
          onBack={() => setChecking(false)}
          onAdded={setResult}
        />
      )}
      {result && (
        <DoneStep
          {...of}
          result={result}
          inSetup={params.get('from') === 'setup'}
          onAgain={startOver}
        />
      )}
    </div>
  );
}
