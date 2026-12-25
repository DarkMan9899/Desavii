/**
 * TwoFactorVerifyForm — the second step of a login for an account with
 * two-factor authentication. The login route's guard leaves the page once
 * the session is open, exactly as after a password-only login. When the
 * step itself is over (expired, too many wrong codes) the person starts
 * again from the password (`onRestart`).
 */

import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import { Stack } from '@desavii/ui/components/layout';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import { getApiErrorSummary } from '../../../../utils/apiErrorFeedback.js';
import { isChallengeOver } from '../../constants/signInStep.js';
import useSecondFactor from '../../hooks/useSecondFactor.js';
import { useVerifyTwoFactorMutation } from '../../mutations/useVerifyTwoFactorMutation.js';
import SecondFactorField from '../SecondFactorField/SecondFactorField.jsx';

const WRONG_CODE = 'TWO_FACTOR_CODE_INVALID';

export default function TwoFactorVerifyForm({ challengeToken, onRestart }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const inputRef = useRef(null);
  const secondFactor = useSecondFactor();
  const { mutateAsync, isPending, error } = useVerifyTwoFactorMutation();

  useEffect(() => inputRef.current?.focus(), []);

  async function handleSubmit(event) {
    event.preventDefault();
    const answer = secondFactor.read();
    if (!answer) {
      inputRef.current?.focus();
      return;
    }
    try {
      const { recoveryCodesRemaining } = await mutateAsync({
        challengeToken,
        secondFactor: answer,
      });
      if (recoveryCodesRemaining !== null) {
        showToast(
          t('auth.twoFactor.recoveryCodesLeft', {
            count: recoveryCodesRemaining,
          }),
          { variant: 'warning' },
        );
      }
    } catch (failure) {
      if (isChallengeOver(failure)) {
        onRestart(failure);
      } else if (failure.code === WRONG_CODE) {
        secondFactor.reject(getApiErrorSummary(t, failure));
        inputRef.current?.focus();
      }
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Stack gap="4">
        {error && error.code !== WRONG_CODE && <ApiErrorAlert error={error} />}
        <SecondFactorField
          ref={inputRef}
          // The hook builds exactly this component's props.
          // eslint-disable-next-line react/jsx-props-no-spreading
          {...secondFactor.fieldProps}
        />
        <Button type="submit" fullWidth loading={isPending}>
          {t('auth.twoFactor.verify')}
        </Button>
        <Button variant="ghost" fullWidth onClick={() => onRestart()}>
          {t('auth.twoFactor.startOver')}
        </Button>
      </Stack>
    </form>
  );
}

TwoFactorVerifyForm.propTypes = {
  challengeToken: PropTypes.string.isRequired,
  onRestart: PropTypes.func.isRequired,
};
