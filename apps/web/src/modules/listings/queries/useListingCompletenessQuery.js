/**
 * `useListingCompletenessQuery` — wraps `GET /listings/:id/completeness`,
 * the publication-readiness read (Phase 18, rebuilt in Phase A1 on the
 * same server evaluator submission enforces —
 * `core/domain/listingPublishReadiness.js`). Never re-derived client-side:
 * required attributes/policies are category-metadata-driven.
 *
 * Practically always fresh: readiness changes with every step save, unit
 * registration and media upload, and the wizard re-reads it on each step
 * change — the app-wide 60 s default would show a requirement as still
 * missing right after it was met. The one second only lets the parts of a
 * page that open together share one answer.
 */

import { useQuery } from '@tanstack/react-query';
import { getListingCompleteness } from '../../../api/listings.js';
import listingKeys from '../constants/queryKeys.js';

const SHARED_ANSWER_MS = 1000;

export function useListingCompletenessQuery(listingId) {
  return useQuery({
    queryKey: listingKeys.completeness(listingId),
    queryFn: async () => {
      const { data } = await getListingCompleteness(listingId);
      return data;
    },
    enabled: Boolean(listingId),
    staleTime: SHARED_ANSWER_MS,
  });
}

export default useListingCompletenessQuery;
