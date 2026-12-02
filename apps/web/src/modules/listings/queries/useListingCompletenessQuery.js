/**
 * `useListingCompletenessQuery` — wraps `GET /listings/:id/completeness`,
 * the publication-readiness read (Phase 18, rebuilt in Phase A1 on the
 * same server evaluator submission enforces —
 * `core/domain/listingPublishReadiness.js`). Never re-derived client-side:
 * required attributes/policies are category-metadata-driven.
 *
 * Always fresh (`staleTime: 0`): readiness changes with every step save,
 * unit registration and media upload, and the wizard re-reads it on each
 * step change — the app-wide 60 s default would show a requirement as
 * still missing right after it was met.
 */

import { useQuery } from '@tanstack/react-query';
import { getListingCompleteness } from '../../../api/listings.js';
import listingKeys from '../constants/queryKeys.js';

export function useListingCompletenessQuery(listingId) {
  return useQuery({
    queryKey: listingKeys.completeness(listingId),
    queryFn: async () => {
      const { data } = await getListingCompleteness(listingId);
      return data;
    },
    enabled: Boolean(listingId),
    staleTime: 0,
  });
}

export default useListingCompletenessQuery;
