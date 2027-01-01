import { useCallback, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { businessApi, useCreateBusinessMutation } from '../../api/businessApi';
import { setCurrentBusiness } from '../../store/authSlice';
import type { AppDispatch } from '../../store';
import type { Business, CreateBusinessInput } from '../../types';

/**
 * Creates a business and opens it. It is put in the business list at once: the pages around the
 * app send someone without a business to setup, so they must see it before the list reloads.
 */
export function useAddBusiness(): [(input: CreateBusinessInput) => Promise<Business>, boolean] {
  const dispatch = useDispatch<AppDispatch>();
  const [create] = useCreateBusinessMutation();
  const [isAdding, setIsAdding] = useState(false);
  // A second tap joins the first request, even one that lands after it: the page is leaving
  const running = useRef<Promise<Business> | null>(null);

  const add = useCallback(
    (input: CreateBusinessInput) => {
      if (running.current) return running.current;
      const run = async () => {
        setIsAdding(true);
        try {
          const business = await create(input).unwrap();
          dispatch(
            businessApi.util.updateQueryData('getBusinesses', undefined, list => {
              if (!list.some(b => b._id === business._id)) list.push(business);
            })
          );
          dispatch(setCurrentBusiness(business._id));
          return business;
        } catch (err) {
          running.current = null;
          setIsAdding(false);
          throw err;
        }
      };
      running.current = run();
      return running.current;
    },
    [create, dispatch]
  );
  return [add, isAdding];
}
