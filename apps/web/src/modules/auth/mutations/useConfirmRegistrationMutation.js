/** `useConfirmRegistrationMutation` — wraps `AuthContext.confirmRegistration`. */

import { useMutation } from '@tanstack/react-query';
import { useAuth } from '../../../contexts/AuthContext.jsx';

export function useConfirmRegistrationMutation() {
  const { confirmRegistration } = useAuth();
  return useMutation({ mutationFn: confirmRegistration });
}

export default useConfirmRegistrationMutation;
