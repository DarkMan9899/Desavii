/**
 * The steps of changing the second factor in the account settings:
 * overview → confirm it's you → (new app) → (recovery codes) → overview.
 * Turning it off ends after the confirmation. The secret and the codes stay
 * in this hook's memory only and are forgotten when the step is left.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../../contexts/ToastContext.jsx';
import { isChallengeOver } from '../constants/signInStep.js';
import { useTwoFactorSettingsMutations } from '../mutations/useTwoFactorSettingsMutations.js';

export const TWO_FACTOR_ACTION = Object.freeze({
  ENABLE: 'enable',
  REPLACE: 'replace',
  REGENERATE: 'regenerate',
  DISABLE: 'disable',
});

const DONE_KEYS = {
  [TWO_FACTOR_ACTION.ENABLE]: 'auth.twoFactor.settings.enabled',
  [TWO_FACTOR_ACTION.REPLACE]: 'auth.twoFactor.settings.enabled',
  [TWO_FACTOR_ACTION.REGENERATE]: 'auth.twoFactor.settings.regenerated',
  [TWO_FACTOR_ACTION.DISABLE]: 'auth.twoFactor.settings.disabled',
};

const OVERVIEW = {
  action: null,
  setup: null,
  recoveryCodes: null,
  error: null,
};

export default function useTwoFactorSettingsFlow() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [state, setState] = useState(OVERVIEW);
  const mutations = useTwoFactorSettingsMutations();
  const { startSetup, confirmSetup, regenerate, disable } = mutations;
  const { action, setup } = state;

  function finish() {
    showToast(t(DONE_KEYS[action]), { variant: 'success' });
    setState(OVERVIEW);
  }

  /** `credentials`: the password, plus the current second factor if one is on. */
  async function reauthenticate(credentials) {
    try {
      if (action === TWO_FACTOR_ACTION.DISABLE) {
        await disable.mutateAsync(credentials);
        finish();
      } else if (action === TWO_FACTOR_ACTION.REGENERATE) {
        const result = await regenerate.mutateAsync(credentials);
        setState({ ...OVERVIEW, action, recoveryCodes: result.recovery_codes });
      } else {
        const result = await startSetup.mutateAsync(credentials);
        setState({
          ...OVERVIEW,
          action,
          setup: {
            challengeToken: result.challenge_token,
            secret: result.secret,
            otpauthUri: result.otpauth_uri,
          },
        });
      }
    } catch (error) {
      setState({ ...OVERVIEW, action, error });
    }
  }

  /** @returns {Promise<boolean>} whether the new app's code was accepted */
  async function confirmApp(code) {
    try {
      const result = await confirmSetup.mutateAsync({
        challengeToken: setup.challengeToken,
        code,
      });
      setState({ ...OVERVIEW, action, recoveryCodes: result.recovery_codes });
      return true;
    } catch (error) {
      setState({
        ...OVERVIEW,
        action,
        setup: isChallengeOver(error) ? null : setup,
        error,
      });
      return false;
    }
  }

  return {
    ...state,
    isReauthenticating:
      startSetup.isPending || regenerate.isPending || disable.isPending,
    isConfirmingApp: confirmSetup.isPending,
    choose: (chosen) => setState({ ...OVERVIEW, action: chosen }),
    cancel: () => setState(OVERVIEW),
    reauthenticate,
    confirmApp,
    finish,
  };
}
