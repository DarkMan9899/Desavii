/** `useConfirmEnrollmentMutation` — wraps `AuthContext.confirmTwoFactorEnrollment`. */

import { useMutation } from '@tanstack/react-query';
import { useAuth } from '../../../contexts/AuthContext.jsx';

export function useConfirmEnrollmentMutation() {
  const { confirmTwoFactorEnrollment } = useAuth();
  return useMutation({ mutationFn: confirmTwoFactorEnrollment });
}

export default useConfirmEnrollmentMutation;
