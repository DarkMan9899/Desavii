/** `useBookingChangesQuery` — what happened to the company's bookings lately. */

import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getPartnerBookingChanges } from '../../../api/partners.js';
import { partnerKeys } from '../../partner/index.js';

const REFRESH_INTERVAL_MS = 60 * 1000;

export default function useBookingChangesQuery(partnerId) {
  const { i18n } = useTranslation();
  return useQuery({
    // The listing names come in the interface language.
    queryKey: partnerKeys.bookingChanges(partnerId, i18n.language),
    queryFn: async () => {
      const { data } = await getPartnerBookingChanges(partnerId);
      return data;
    },
    enabled: Boolean(partnerId),
    staleTime: 0,
    refetchInterval: REFRESH_INTERVAL_MS,
  });
}
