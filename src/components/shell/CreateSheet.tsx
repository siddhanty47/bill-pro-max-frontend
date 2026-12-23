/**
 * @file The phone "+" sheet: a grid of everything the user can create. A tile opens that page
 * with its create form (`createActions`).
 */
import { useCanManageEmployees } from '../../hooks/useCanManageEmployees';
import { useCanEditPurchases } from '../../hooks/useCanEditPurchases';
import { BottomSheet } from '../ui';
import { createActions } from './createActions';
import { TileGrid } from './TileGrid';
import { usePhonePanel } from './usePhonePanel';

export function CreateSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const canManageEmployees = useCanManageEmployees();
  // Owner, manager or accountant: the roles that record money
  const canEditMoney = useCanEditPurchases();
  const { goFromPanel } = usePhonePanel();
  const actions = createActions.filter(
    a =>
      (a.requires !== 'manageEmployees' || canManageEmployees) &&
      (a.requires !== 'editMoney' || canEditMoney)
  );
  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="Create new">
      <TileGrid
        aria-label="Create"
        tiles={actions}
        onPick={t => goFromPanel(actions.find(a => a.id === t.id)!.to)}
      />
    </BottomSheet>
  );
}
