/**
 * `useListingCatalogMutations` — Phase B5: every write of the Partner
 * catalog editor. Each one refreshes all catalog reads of the listing (the
 * editor's and the public page's), so a hidden or re-priced item never
 * lingers on screen.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createListingCatalogItem,
  createListingCatalogSection,
  deleteListingCatalogItem,
  deleteListingCatalogSection,
  reorderListingCatalogItems,
  reorderListingCatalogSections,
  updateListingCatalogItem,
  updateListingCatalogSection,
} from '../../../api/listings.js';
import listingKeys from '../constants/queryKeys.js';

export function useListingCatalogMutations(listingId) {
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: listingKeys.catalogs(listingId),
    });
  const withRefresh = (mutationFn) => ({ mutationFn, onSettled: refresh });

  return {
    createSection: useMutation(
      withRefresh((body) => createListingCatalogSection(listingId, body)),
    ),
    updateSection: useMutation(
      withRefresh(({ sectionId, ...body }) =>
        updateListingCatalogSection(sectionId, body),
      ),
    ),
    deleteSection: useMutation(
      withRefresh(({ sectionId }) => deleteListingCatalogSection(sectionId)),
    ),
    reorderSections: useMutation(
      withRefresh(({ orderedIds }) =>
        reorderListingCatalogSections(listingId, orderedIds),
      ),
    ),
    createItem: useMutation(
      withRefresh(({ sectionId, ...body }) =>
        createListingCatalogItem(sectionId, body),
      ),
    ),
    updateItem: useMutation(
      withRefresh(({ itemId, ...body }) =>
        updateListingCatalogItem(itemId, body),
      ),
    ),
    deleteItem: useMutation(
      withRefresh(({ itemId }) => deleteListingCatalogItem(itemId)),
    ),
    reorderItems: useMutation(
      withRefresh(({ sectionId, orderedIds }) =>
        reorderListingCatalogItems(sectionId, orderedIds),
      ),
    ),
  };
}

export default useListingCatalogMutations;
