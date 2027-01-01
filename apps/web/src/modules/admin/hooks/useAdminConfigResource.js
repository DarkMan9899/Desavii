/**
 * One short, complete list of records with its create, update and delete
 * requests: every tab of Configuration and Settings is one of these. The
 * lists are small by design, so none of them is paged.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

// Tabs share lookups (a city's form lists the regions); within this time a
// list already here is not asked for again.
const FRESH_MS = 30 * 1000;

/** A list that only fills a choice in another record's form. */
export function useAdminConfigList(queryKey, list) {
  return useQuery({
    queryKey,
    queryFn: () => list().then((response) => response.data),
    staleTime: FRESH_MS,
  });
}

export function useAdminConfigResource({
  queryKey,
  list,
  create,
  update,
  remove,
}) {
  const queryClient = useQueryClient();
  const listQuery = useAdminConfigList(queryKey, list);
  const onSuccess = () => queryClient.invalidateQueries({ queryKey });

  return {
    listQuery,
    createMutation: useMutation({ mutationFn: create, onSuccess }),
    updateMutation: useMutation({
      mutationFn: ({ id, ...payload }) => update(id, payload),
      onSuccess,
    }),
    deleteMutation: useMutation({ mutationFn: remove, onSuccess }),
  };
}

export default useAdminConfigResource;
