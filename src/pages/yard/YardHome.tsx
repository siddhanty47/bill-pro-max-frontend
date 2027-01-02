/**
 * @file Home of the yard (role `staff`): make a challan in one tap, the drafts that wait for a
 * confirm, and the latest challans. No money anywhere (the server sends none to this role).
 */
import { useNavigate } from 'react-router-dom';
import { useGetChallansPageQuery } from '../../api/challanApi';
import { BusinessCard, BusinessTitleMenu } from '../../components/shell/BusinessSwitch';
import { createActions } from '../../components/shell/createActions';
import { TileGrid, type Tile } from '../../components/shell/TileGrid';
import { SetupChecklist } from '../../components/setup/SetupChecklist';
import { ErrorMessage, PageHeader, TextLink } from '../../components/ui';
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { YardChallans } from './YardChallans';
import styles from './Yard.module.css';

const SHOWN = 5;

const TILES: Tile[] = [
  ...(['delivery', 'return', 'transfer'] as const).map(id => {
    const { label, icon, to } = createActions.find(a => a.id === id)!;
    return { id: to, label, icon };
  }),
  { id: '/inventory', label: 'Stock', icon: 'inventory' },
];

export function YardHome({ businessId }: { businessId: string }) {
  const navigate = useNavigate();
  const phone = useMediaQuery(PHONE_QUERY);
  const { currentBusiness } = useCurrentBusiness();
  const drafts = useGetChallansPageQuery({
    businessId,
    status: 'draft',
    page: 1,
    pageSize: SHOWN,
  });
  const recent = useGetChallansPageQuery({ businessId, page: 1, pageSize: SHOWN });
  const waiting = drafts.data?.total ?? 0;

  return (
    <div>
      <PageHeader
        title={currentBusiness?.name || 'Home'}
        titleContent={currentBusiness ? <BusinessTitleMenu /> : undefined}
      />
      {phone && <BusinessCard compact />}
      <div className={styles.page}>
        <SetupChecklist businessId={businessId} />
        <TileGrid aria-label="Quick actions" tiles={TILES} onPick={t => navigate(t.id)} />
        {waiting > 0 && (
          <YardChallans
            businessId={businessId}
            title="Drafts to confirm"
            rows={drafts.data?.rows ?? []}
            count={waiting}
            loading={false}
            empty="No drafts"
          />
        )}
        {recent.error ? (
          <ErrorMessage error={recent.error} onRetry={recent.refetch} />
        ) : (
          <YardChallans
            businessId={businessId}
            title="Latest challans"
            rows={recent.data?.rows ?? []}
            loading={recent.isLoading}
            empty="No challans yet"
            actions={<TextLink to="/challans">All challans</TextLink>}
          />
        )}
      </div>
    </div>
  );
}
