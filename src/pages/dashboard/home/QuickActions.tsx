import { useNavigate } from 'react-router-dom';
import { createActions } from '../../../components/shell/createActions';
import { TileGrid } from '../../../components/shell/TileGrid';

/** The four things done most on site, one tap from Home; everything else is in the + sheet. */
const QUICK = ['delivery', 'return', 'bill', 'payment'] as const;

export function QuickActions() {
  const navigate = useNavigate();
  const tiles = QUICK.map(id => createActions.find(a => a.id === id)!).map(a => ({
    id: a.to,
    label: a.label,
    icon: a.icon,
  }));
  return <TileGrid aria-label="Quick actions" tiles={tiles} onPick={t => navigate(t.id)} />;
}
