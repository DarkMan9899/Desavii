/** `useTwoFactorStatusQuery` — whether the signed-in user's second factor is on. */

import { useQuery } from '@tanstack/react-query';
import { getTwoFactorStatus } from '../../../api/accountSecurity.js';
import authKeys from '../constants/queryKeys.js';

export function useTwoFactorStatusQuery() {
  return useQuery({
    queryKey: authKeys.twoFactorStatus(),
    queryFn: async () => {
      const { data } = await getTwoFactorStatus();
      return data;
    },
  });
}

export default useTwoFactorStatusQuery;
