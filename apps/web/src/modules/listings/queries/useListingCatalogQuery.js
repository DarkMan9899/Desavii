/**
 * `useListingCatalogQuery` — Phase B5: the public listing catalog
 * (`GET /listings/:id/catalog`): visible food & drinks, services and
 * packages of a non-restaurant listing, one language, empty sections
 * already dropped by the server. Shared by the Listing Detail sections and
 * the reservation panel's optional extras (one request).
 */

import { useQuery } from '@tanstack/react-query';
import { getListingCatalog } from '../../../api/listings.js';
import listingKeys from '../constants/queryKeys.js';

export function useListingCatalogQuery(listingId, locale) {
  return useQuery({
    queryKey: listingKeys.catalog(listingId, locale),
    queryFn: async () => {
      const { data } = await getListingCatalog(listingId, { locale });
      return data;
    },
    enabled: Boolean(listingId),
    staleTime: 60 * 1000,
  });
}

export default useListingCatalogQuery;
