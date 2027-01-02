import { useAccess } from '../../../access/AccessContext';
import { useNavigate } from 'react-router-dom';
import { createActions } from '../../../components/shell/createActions';
import { TileGrid } from '../../../components/shell/TileGrid';

/** The four things done most, one tap from Home; everything else is in the + sheet. */
const QUICK = ['delivery', 'return', 'bill', 'payment'] as const;
const ACCOUNTANT = ['bill', 'payment', 'expense', 'purchase'] as const;

export function QuickActions() {
  const navigate = useNavigate();
  const { role } = useAccess();
  const tiles = (role === 'accountant' ? ACCOUNTANT : QUICK)
    .map(id => createActions.find(a => a.id === id)!)
    .map(a => ({
      id: a.to,
      label: a.label,
      icon: a.icon,
    }));
  return <TileGrid aria-label="Quick actions" tiles={tiles} onPick={t => navigate(t.id)} />;
}
