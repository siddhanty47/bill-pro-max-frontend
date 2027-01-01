import { getErrorMessage } from '../../api/baseApi';
import { useAddStarterItemsMutation } from '../../api/presetApi';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { Button, useToast } from '../ui';

/** For someone with more than one business: take over the item list (never the counts). */
export function CopyItems({ businessId }: { businessId: string }) {
  const toast = useToast();
  const { businesses } = useCurrentBusiness();
  const [add, { isLoading, originalArgs }] = useAddStarterItemsMutation();
  const copy = async (from: { _id: string; name: string }) => {
    try {
      const { imported } = await add({ businessId, input: { fromBusinessId: from._id } }).unwrap();
      toast.show(
        imported > 0
          ? `${imported} ${imported === 1 ? 'item' : 'items'} copied`
          : `No new items in ${from.name}`
      );
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };
  const copying = (id: string) =>
    isLoading &&
    !!originalArgs &&
    'fromBusinessId' in originalArgs.input &&
    originalArgs.input.fromBusinessId === id;
  return businesses
    .filter(b => b._id !== businessId)
    .slice(0, 3)
    .map(b => (
      <Button
        key={b._id}
        loading={copying(b._id)}
        disabled={isLoading}
        onClick={() => void copy(b)}
      >
        Copy from {b.name}
      </Button>
    ));
}
