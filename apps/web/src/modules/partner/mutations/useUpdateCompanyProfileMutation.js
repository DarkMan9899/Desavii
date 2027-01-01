/**
 * Saves the company profile. The API takes one language's description per
 * request, so the first request carries the details with the first changed
 * description and each further language follows on its own. Repeating the
 * whole save after a failure is safe: every request states the final text.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateMyCompanyProfile } from '../../../api/partners.js';
import partnerKeys from '../constants/queryKeys.js';

export function useUpdateCompanyProfileMutation(partnerId) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ details, descriptions }) => {
      const [first, ...others] = descriptions;
      await updateMyCompanyProfile(partnerId, { ...details, ...first });
      await others.reduce(
        (previous, description) =>
          previous.then(() => updateMyCompanyProfile(partnerId, description)),
        Promise.resolve(),
      );
    },
    // Also after a failure: some of it may have been saved.
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: partnerKeys.profile(partnerId),
      }),
  });
}

export default useUpdateCompanyProfileMutation;
