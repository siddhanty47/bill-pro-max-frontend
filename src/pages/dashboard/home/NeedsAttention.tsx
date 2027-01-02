import { useAccess } from '../../../access/AccessContext';
import { useNavigate } from 'react-router-dom';
import { useGetNavCountsQuery } from '../../../api/dashboardApi';
import { MenuList, type MenuRow } from '../../../components/shell/MenuList';
import { lastIstMonth } from '../../bills/notBilled/notBilledFormat';
import { istMonthLabel } from '../dashboardFormat';

/**
 * Today's to-dos on the phone Home: sites not billed for last month, overdue bills, draft
 * challans and notes. Each row opens its list; the card is gone when nothing is waiting.
 */
export function NeedsAttention({ businessId }: { businessId: string }) {
  const navigate = useNavigate();
  const { data } = useGetNavCountsQuery(businessId, { skip: !businessId });
  const canConfirm = useAccess().can('update', 'challan');
  if (!data) return null;
  const month = lastIstMonth();
  const short = istMonthLabel(-1);
  const rows: MenuRow[] = [];
  const notBilled = data.notBilledLastMonth ?? 0;
  if (notBilled > 0) {
    rows.push({
      kind: 'link',
      id: 'not-billed',
      label: `Not billed for ${short}`,
      icon: 'bills',
      count: { value: notBilled, label: 'to bill' },
      onSelect: () => navigate(`/bills?tab=not-billed&month=${month}`),
    });
  }
  if ((data.overdueBills ?? 0) > 0) {
    rows.push({
      kind: 'link',
      id: 'overdue',
      label: 'Overdue bills',
      icon: 'warning',
      count: { value: data.overdueBills, tone: 'danger' },
      onSelect: () => navigate('/bills?status=overdue'),
    });
  }
  if (canConfirm && (data.draftChallans ?? 0) > 0) {
    rows.push({
      kind: 'link',
      id: 'draft-challans',
      label: 'Draft challans',
      icon: 'challans',
      count: { value: data.draftChallans },
      onSelect: () => navigate('/challans'),
    });
  }
  if ((data.draftNotes ?? 0) > 0) {
    rows.push({
      kind: 'link',
      id: 'draft-notes',
      label: 'Draft notes',
      icon: 'notes',
      count: { value: data.draftNotes },
      onSelect: () => navigate('/bill-notes'),
    });
  }
  if (rows.length === 0) return null;
  return (
    <MenuList sections={[{ id: 'attention', label: 'Needs attention', tint: 'amber', rows }]} />
  );
}
