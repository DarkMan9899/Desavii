import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invitePartnerStaff } from '../../../api/partners.js';
import partnerKeys from '../constants/queryKeys.js';

export function useInviteStaffMutation(partnerId) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (invitee) => {
      const { data } = await invitePartnerStaff(partnerId, invitee);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: partnerKeys.staffInvitations(partnerId),
      });
    },
  });
}

export default useInviteStaffMutation;
