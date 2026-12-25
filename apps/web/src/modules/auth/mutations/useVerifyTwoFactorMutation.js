/** `useVerifyTwoFactorMutation` — wraps `AuthContext.verifyTwoFactor`. */

import { useMutation } from '@tanstack/react-query';
import { useAuth } from '../../../contexts/AuthContext.jsx';

export function useVerifyTwoFactorMutation() {
  const { verifyTwoFactor } = useAuth();
  return useMutation({ mutationFn: verifyTwoFactor });
}

export default useVerifyTwoFactorMutation;
