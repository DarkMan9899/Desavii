/**
 * `usePartnerDashboardQuery` — wraps `GET /partners/:id/dashboard`. Always
 * asked again when the page opens: a request answered a moment ago must not
 * still be waiting. While another period loads, the figures of the previous
 * one stay — of the same company only.
 */

import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getPartnerDashboard } from '../../../api/partners.js';
import partnerKeys from '../constants/queryKeys.js';

const REFRESH_INTERVAL_MS = 60 * 1000;
const COMPANY_KEY_INDEX = partnerKeys.dashboard().length - 2;

/** @param {{range: string, from?: string, to?: string}} period */
export function usePartnerDashboardQuery(partnerId, period) {
  const { i18n } = useTranslation();
  return useQuery({
    // The listing names come in the interface language.
    queryKey: partnerKeys.dashboard(partnerId, {
      ...period,
      language: i18n.language,
    }),
    queryFn: async () => {
      const { data } = await getPartnerDashboard(partnerId, period);
      return data;
    },
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[COMPANY_KEY_INDEX] === partnerId
        ? previousData
        : undefined,
    enabled: Boolean(partnerId),
    staleTime: 0,
    refetchInterval: REFRESH_INTERVAL_MS,
  });
}

export default usePartnerDashboardQuery;
