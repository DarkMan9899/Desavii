/**
 * `useScheduleQuery` — the company's bookings on one day. Asked again every
 * time the page opens, as the dashboard is: somebody may have confirmed or
 * cancelled one a moment ago.
 */

import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getPartnerSchedule } from '../../../api/partners.js';
import { partnerKeys } from '../../partner/index.js';

const REFRESH_INTERVAL_MS = 60 * 1000;

/** @param {string} [date] `YYYY-MM-DD`, by default the server's today */
export default function useScheduleQuery(partnerId, date = undefined) {
  const { i18n } = useTranslation();
  return useQuery({
    // The listing names come in the interface language.
    queryKey: partnerKeys.schedule(partnerId, {
      date,
      language: i18n.language,
    }),
    queryFn: async () => {
      const { data } = await getPartnerSchedule(partnerId, { date });
      return data;
    },
    enabled: Boolean(partnerId),
    staleTime: 0,
    refetchInterval: REFRESH_INTERVAL_MS,
  });
}
