import { useMutation, useQueryClient } from '@tanstack/react-query';
import { submitPartnerApplication } from '../../../api/partners.js';
import onboardingKeys from '../constants/queryKeys.js';

export function useSubmitApplicationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id) => submitPartnerApplication(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: onboardingKeys.all });
    },
  });
}

export default useSubmitApplicationMutation;
