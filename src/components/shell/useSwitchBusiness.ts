import { useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { usePhonePanel } from './usePhonePanel';

/**
 * Switch business from a phone panel, which can be open over any page. A bill or party belongs to
 * the business being left, so switching there goes Home; a list stays put and reloads.
 */
export function useSwitchBusiness(): (businessId: string) => void {
  const { selectBusiness } = useCurrentBusiness();
  const { goFromPanel, closeAll } = usePhonePanel();
  const { pathname } = useLocation();
  const onRecord = pathname.split('/').filter(Boolean).length > 1;
  return useCallback(
    (businessId: string) => {
      selectBusiness(businessId);
      if (onRecord) goFromPanel('/');
      else closeAll();
    },
    [selectBusiness, goFromPanel, closeAll, onRecord]
  );
}
