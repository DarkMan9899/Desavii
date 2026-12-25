/**
 * The changes a signed-in user can make to their second factor. Each one
 * that takes effect also changes what the settings page shows: the status,
 * and the session list, because the API ends the other sessions.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  confirmTwoFactorSetup,
  disableTwoFactor,
  regenerateRecoveryCodes,
  startTwoFactorSetup,
} from '../../../api/accountSecurity.js';
import authKeys from '../constants/queryKeys.js';

const unwrapData = (request) => (variables) =>
  request(variables).then(({ data }) => data);

export function useTwoFactorSettingsMutations() {
  const queryClient = useQueryClient();
  const onSuccess = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: authKeys.twoFactorStatus() }),
      queryClient.invalidateQueries({ queryKey: authKeys.sessions() }),
    ]);

  return {
    startSetup: useMutation({ mutationFn: unwrapData(startTwoFactorSetup) }),
    confirmSetup: useMutation({
      mutationFn: unwrapData(confirmTwoFactorSetup),
      onSuccess,
    }),
    regenerate: useMutation({
      mutationFn: unwrapData(regenerateRecoveryCodes),
      onSuccess,
    }),
    disable: useMutation({
      mutationFn: unwrapData(disableTwoFactor),
      onSuccess,
    }),
  };
}

export default useTwoFactorSettingsMutations;
