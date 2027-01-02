/**
 * The decisions of the period chosen on the Dashboard. The period is kept in
 * the address, so a reload or a shared link shows the same figures.
 */

import { useMemo } from 'react';
import { useListFilters } from '../../../hooks/useListFilters.js';
import {
  DEFAULT_RANGE,
  resolveDashboardRequest,
} from '../../../utils/dashboardPeriod.js';
import useDecisionSummaryQuery from '../queries/useDecisionSummaryQuery.js';

const DEFAULT_PERIOD = { range: DEFAULT_RANGE, from: '', to: '' };

export default function useDecisionSummary() {
  const { filters: period, updateFilters } = useListFilters(DEFAULT_PERIOD);
  const { request, isTooLong } = useMemo(
    () => resolveDashboardRequest(period),
    [period],
  );

  return {
    period,
    isTooLong,
    changePeriod: (change) => updateFilters(change, { replace: true }),
    query: useDecisionSummaryQuery(request),
  };
}
