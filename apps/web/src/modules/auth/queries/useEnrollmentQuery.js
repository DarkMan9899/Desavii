/**
 * `useEnrollmentQuery` — the authenticator key for a sign-in that must set
 * up a second factor, once its setup code was typed. A query although the
 * endpoint is a POST: the API returns the same key for the same challenge,
 * so asking again is safe. `attempt` counts the submitted setup codes: each
 * one is a new question, and the code itself stays out of the cache keys.
 * The key is a secret: it leaves the cache as soon as the screen does.
 */

import { useQuery } from '@tanstack/react-query';
import { startTwoFactorEnrollment } from '../../../api/auth.js';
import authKeys from '../constants/queryKeys.js';

export function useEnrollmentQuery({ challengeToken, setupCode, attempt }) {
  return useQuery({
    queryKey: authKeys.enrollment(challengeToken, attempt),
    queryFn: async () => {
      const { data } = await startTwoFactorEnrollment({
        challengeToken,
        setupCode,
      });
      return data;
    },
    enabled: setupCode !== null,
    staleTime: Infinity,
    gcTime: 0,
  });
}

export default useEnrollmentQuery;
