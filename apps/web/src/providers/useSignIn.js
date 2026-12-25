/**
 * Everything that opens a session in this tab: password sign-in, the
 * second-factor steps that may follow it, and the confirmed registration
 * (Phase 1.8).
 *
 * `login` resolves to `{ challenge }`: `null` when the session is open,
 * otherwise the step the API still requires (`SIGN_IN_STEP`) and the token
 * that authorizes only that step. No session exists until it is done.
 *
 * `confirmTwoFactorEnrollment` hands back the recovery codes together with
 * `completeSignIn`. The guard on the login route leaves the page as soon as
 * the session is hydrated, so the caller completes the sign-in only after
 * the person has saved codes that are shown once.
 */

import { useCallback } from 'react';
import * as authApi from '../api/auth.js';
import { setAccessToken } from '../api/tokenStore.js';

export default function useSignIn({ hydrateFromMe, announceSignIn }) {
  const startSession = useCallback(
    async (accessToken) => {
      setAccessToken(accessToken);
      await hydrateFromMe();
      announceSignIn();
    },
    [hydrateFromMe, announceSignIn],
  );

  const login = useCallback(
    async ({ email, password }) => {
      const { data } = await authApi.login({ email, password });
      if (data.next_step) {
        return {
          challenge: { step: data.next_step, token: data.challenge_token },
        };
      }
      await startSession(data.access_token);
      return { challenge: null };
    },
    [startSession],
  );

  const verifyTwoFactor = useCallback(
    async ({ challengeToken, secondFactor }) => {
      const { data } = await authApi.verifyTwoFactorLogin({
        challengeToken,
        secondFactor,
      });
      await startSession(data.access_token);
      return { recoveryCodesRemaining: data.recovery_codes_remaining };
    },
    [startSession],
  );

  const confirmTwoFactorEnrollment = useCallback(
    async ({ challengeToken, code }) => {
      const { data } = await authApi.confirmTwoFactorEnrollment({
        challengeToken,
        code,
      });
      return {
        recoveryCodes: data.recovery_codes,
        completeSignIn: () => startSession(data.access_token),
      };
    },
    [startSession],
  );

  const confirmRegistration = useCallback(
    async ({ token, password }) => {
      const { data } = await authApi.confirmRegistration({ token, password });
      await startSession(data.access_token);
    },
    [startSession],
  );

  return {
    login,
    verifyTwoFactor,
    confirmTwoFactorEnrollment,
    confirmRegistration,
  };
}
