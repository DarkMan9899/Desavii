/**
 * Asks for the link that confirms the signed-in account's address. When the
 * API answers that the address is confirmed already — done in another tab —
 * the account is reloaded and the notice disappears.
 */

import { useMutation } from '@tanstack/react-query';
import { requestEmailVerification } from '../../api/auth.js';
import { useAuth } from '../../contexts/AuthContext.jsx';

export default function useRequestEmailVerification() {
  const { refreshUser } = useAuth();
  return useMutation({
    mutationFn: async ({ locale }) => {
      const { data } = await requestEmailVerification({ locale });
      if (data.is_verified) await refreshUser();
    },
  });
}
