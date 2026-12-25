/**
 * `useRegisterMutation` — asks for an account (Phase 1.8 closure). It opens
 * no session: the account is created once the emailed link is confirmed
 * (`useConfirmRegistrationMutation`).
 */

import { useMutation } from '@tanstack/react-query';
import { register } from '../../../api/auth.js';

export function useRegisterMutation() {
  return useMutation({ mutationFn: register });
}

export default useRegisterMutation;
