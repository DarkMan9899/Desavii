/** `useResendRegistrationMutation` — sends the email of a registration again. */

import { useMutation } from '@tanstack/react-query';
import { resendRegistrationEmail } from '../../../api/auth.js';

export function useResendRegistrationMutation() {
  return useMutation({ mutationFn: resendRegistrationEmail });
}

export default useResendRegistrationMutation;
