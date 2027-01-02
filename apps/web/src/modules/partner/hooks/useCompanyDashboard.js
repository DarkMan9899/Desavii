/**
 * The selected company's day and its activity over the period kept in the
 * address (`?range=…`).
 */

import { useMemo } from 'react';
import { usePartnerContext } from '../../../contexts/PartnerContext.jsx';
import { useListFilters } from '../../../hooks/useListFilters.js';
import {
  DEFAULT_RANGE,
  resolveDashboardRequest,
} from '../../../utils/dashboardPeriod.js';
import { usePartnerDashboardQuery } from '../queries/usePartnerDashboardQuery.js';

const DEFAULT_PERIOD = { range: DEFAULT_RANGE, from: '', to: '' };

export default function useCompanyDashboard() {
  const { activePartnerId } = usePartnerContext();
  const { filters: period, updateFilters } = useListFilters(DEFAULT_PERIOD);
  const { request, isTooLong } = useMemo(
    () => resolveDashboardRequest(period),
    [period],
  );
  const query = usePartnerDashboardQuery(activePartnerId, request);

  return {
    query,
    period,
    isTooLong,
    choosePeriod: (change) => updateFilters(change, { replace: true }),
  };
}
