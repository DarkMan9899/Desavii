/**
 * `useEndSessionMutation` — signs out one of the user's other devices. The
 * list is read again whatever the outcome: after a failure too, it is the
 * only truthful answer to "is that device still signed in?".
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { endSession } from '../../../api/accountSecurity.js';
import authKeys from '../constants/queryKeys.js';

export function useEndSessionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: endSession,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: authKeys.sessions() }),
  });
}

export default useEndSessionMutation;
