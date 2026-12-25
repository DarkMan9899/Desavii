/**
 * `useConfirmEmailMutation` — confirms the address of the signed-in account
 * and reloads the account, so everything that waited for it opens at once.
 */

import { useMutation } from '@tanstack/react-query';
import { confirmEmailVerification } from '../../../api/auth.js';
import { useAuth } from '../../../contexts/AuthContext.jsx';

export function useConfirmEmailMutation() {
  const { refreshUser } = useAuth();
  return useMutation({
    mutationFn: async ({ token }) => {
      await confirmEmailVerification({ token });
      await refreshUser();
    },
  });
}

export default useConfirmEmailMutation;
