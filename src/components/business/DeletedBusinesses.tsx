/**
 * @fileoverview Profile page card: businesses the user deleted in the last 30 days, each with
 * Restore. Nothing is shown when there are none.
 */
import { getErrorMessage } from '../../api/baseApi';
import { useGetDeletedBusinessesQuery, useRestoreBusinessMutation } from '../../api/businessApi';
import type { DeletedBusiness } from '../../types';
import { formatDate } from '../../utils/format';
import { Button, Card, useToast } from '../ui';
import styles from './DeletedBusinesses.module.css';

export function DeletedBusinesses() {
  const { data: deleted = [] } = useGetDeletedBusinessesQuery();
  const [restore, { isLoading, originalArgs }] = useRestoreBusinessMutation();
  const toast = useToast();

  if (deleted.length === 0) return null;

  const bringBack = async (business: DeletedBusiness) => {
    try {
      await restore(business._id).unwrap();
      toast.show(`${business.name} is restored`);
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };

  return (
    <Card title="Deleted businesses">
      <ul className={styles.list}>
        {deleted.map(business => (
          <li key={business._id} className={styles.row}>
            <div>
              <div>{business.name}</div>
              <div>Will be deleted for good on {formatDate(business.eraseAt)}</div>
            </div>
            <Button
              aria-label={`Restore ${business.name}`}
              loading={isLoading && originalArgs === business._id}
              disabled={isLoading}
              onClick={() => void bringBack(business)}
            >
              Restore
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
