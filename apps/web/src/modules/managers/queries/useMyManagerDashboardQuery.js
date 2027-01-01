/**
 * `GET /managers/mine/dashboard` — every assigned company at once. Always
 * asked again when the page opens and then every minute: a request answered
 * a moment ago must not still be waiting.
 */

import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getMyManagerDashboard } from '../../../api/managers.js';
import managersKeys from '../constants/queryKeys.js';

const REFRESH_INTERVAL_MS = 60 * 1000;

export function useMyManagerDashboardQuery() {
  const { i18n } = useTranslation();
  return useQuery({
    // The listing names come in the interface language.
    queryKey: managersKeys.mine.dashboard(i18n.language),
    queryFn: () => getMyManagerDashboard().then((res) => res.data),
    staleTime: 0,
    refetchInterval: REFRESH_INTERVAL_MS,
  });
}

export default useMyManagerDashboardQuery;
