import { getErrorMessage } from '../../api/baseApi';
import { useUndoImportMutation } from '../../api/importApi';
import { useConfirm } from '../../components/bulk/useConfirm';
import { Button, useToast } from '../../components/ui';

import type { ImportKind, ImportResult, ImportUndone } from '../../types';
import { countOf } from './importText';

/** Takes an import back after asking; says what stayed because somebody used it */
export function UndoButton({
  businessId,
  kind,
  result,
  onUndone,
}: {
  businessId: string;
  kind: ImportKind;
  result: ImportResult;
  onUndone?: (undone: ImportUndone) => void;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const [undo, { isLoading }] = useUndoImportMutation();
  const ask = () =>
    confirm.ask({
      title: 'Take this import back?',
      body: `The ${countOf(kind, result.added)} it added are deleted. What is already used in a challan, bill or agreement stays.`,
      confirmLabel: 'Take back',
      danger: true,
      onConfirm: async () => {
        try {
          const undone = await undo({ businessId, kind, importId: result.importId }).unwrap();
          const stayed = undone.kept.length;
          toast.show(
            `${countOf(kind, undone.removed)} removed${stayed ? `, ${stayed} in use stayed` : ''}`
          );
          onUndone?.(undone);
        } catch (err) {
          toast.show(getErrorMessage(err), 'danger');
        }
      },
    });
  return (
    <>
      <Button loading={isLoading} onClick={ask}>
        Undo
      </Button>
      {confirm.dialog}
    </>
  );
}
