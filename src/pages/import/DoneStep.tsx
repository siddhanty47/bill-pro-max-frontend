import { useState } from 'react';
import { Button, Card, Notice, TextLink } from '../../components/ui';
import type { ImportKind, ImportResult, ImportUndone } from '../../types';
import { countOf } from './importText';
import { UndoButton } from './UndoButton';
import styles from './Import.module.css';

/** Last step: how many were added, Undo, and where to go on */
export function DoneStep({
  businessId,
  kind,
  result,
  inSetup,
  onAgain,
}: {
  businessId: string;
  kind: ImportKind;
  result: ImportResult;
  /** Came from the first setup, which goes on after this */
  inSetup: boolean;
  onAgain: () => void;
}) {
  const [undone, setUndone] = useState<ImportUndone>();
  const list = kind === 'parties' ? '/parties' : '/inventory';
  const next = inSetup
    ? { to: kind === 'items' ? '/setup/parties' : '/setup/ready', label: 'Continue' }
    : { to: list, label: kind === 'parties' ? 'Open parties' : 'Open inventory' };
  return (
    <Card>
      <div className={styles.stack}>
        {undone ? (
          <Notice tone="info" title={`${countOf(kind, undone.removed)} removed`}>
            {undone.kept.length > 0 && (
              <>
                Already in use, so they stayed:{' '}
                {undone.kept.slice(0, 20).map((k, i) => (
                  <span key={k.id}>
                    {i > 0 && ', '}
                    <TextLink to={`${list}/${k.id}`}>{k.name}</TextLink>
                  </span>
                ))}
                {undone.kept.length > 20 && ` and ${undone.kept.length - 20} more`}
              </>
            )}
          </Notice>
        ) : (
          <Notice tone="success" title={`${countOf(kind, result.added)} added`}>
            {result.skipped > 0 &&
              `${result.skipped} ${result.skipped === 1 ? 'row was' : 'rows were'} left out.`}
          </Notice>
        )}
        <div className={styles.buttons}>
          <Button variant="primary" size="lg" to={next.to}>
            {next.label}
          </Button>
          <Button size="lg" variant="ghost" onClick={onAgain}>
            Another file
          </Button>
          {!undone && (
            <UndoButton businessId={businessId} kind={kind} result={result} onUndone={setUndone} />
          )}
        </div>
      </div>
    </Card>
  );
}
