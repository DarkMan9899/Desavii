/** `useSessionsQuery` — where the signed-in user is logged in now. */

import { useQuery } from '@tanstack/react-query';
import { listSessions } from '../../../api/accountSecurity.js';
import authKeys from '../constants/queryKeys.js';

export function useSessionsQuery() {
  return useQuery({
    queryKey: authKeys.sessions(),
    queryFn: async () => {
      const { data } = await listSessions();
      return data;
    },
  });
}

export default useSessionsQuery;
