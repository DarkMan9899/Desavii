/**
 * `GET /managers/mine/analytics` — bookings of the assigned companies by
 * company, status and listing. Another company or period is another answer:
 * the figures shown before stay until it arrives, marked as such by
 * `isPlaceholderData`.
 *
 * @param {{dateFrom?: string, dateTo?: string, companyId?: string,
 *   statusCode?: string}} filters
 */

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getMyManagerAnalytics } from '../../../api/managers.js';
import managersKeys from '../constants/queryKeys.js';

export function useMyManagerAnalyticsQuery(filters = {}) {
  const { i18n } = useTranslation();
  return useQuery({
    // The listing names come in the interface language.
    queryKey: managersKeys.mine.analytics(filters, i18n.language),
    queryFn: () => getMyManagerAnalytics(filters).then((res) => res.data),
    placeholderData: keepPreviousData,
  });
}

export default useMyManagerAnalyticsQuery;
