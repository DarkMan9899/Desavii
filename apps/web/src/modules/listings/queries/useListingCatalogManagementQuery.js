/**
 * `useListingCatalogManagementQuery` — Phase B5: the Partner catalog
 * editor's read (`GET /listings/:id/catalog/manage`): every section and
 * item (hidden ones included) with every translation, plus the offering
 * types and pricing bases this listing's category allows.
 */

import { useQuery } from '@tanstack/react-query';
import { getListingCatalogForManagement } from '../../../api/listings.js';
import listingKeys from '../constants/queryKeys.js';

export function useListingCatalogManagementQuery(listingId) {
  return useQuery({
    queryKey: listingKeys.catalogManage(listingId),
    queryFn: async () => {
      const { data } = await getListingCatalogForManagement(listingId);
      return data;
    },
    enabled: Boolean(listingId),
  });
}

export default useListingCatalogManagementQuery;
