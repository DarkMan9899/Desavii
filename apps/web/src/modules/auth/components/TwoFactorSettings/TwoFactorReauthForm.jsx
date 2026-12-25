/**
 * TwoFactorReauthForm — "confirm it's you" before the second factor
 * changes: the password, and the current factor when there is one, so an
 * unattended screen is not enough.
 */

import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import { Stack, Inline } from '@desavii/ui/components/layout';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import PasswordField from '../../../../components/PasswordField/PasswordField.jsx';
import { getApiErrorSummary } from '../../../../utils/apiErrorFeedback.js';
import useSecondFactor from '../../hooks/useSecondFactor.js';
import { TWO_FACTOR_ACTION } from '../../hooks/useTwoFactorSettingsFlow.js';
import SecondFactorField from '../SecondFactorField/SecondFactorField.jsx';
import text from '../../styles/text.module.scss';

const WRONG_PASSWORD = 'INVALID_CREDENTIALS';
const WRONG_CODE = 'TWO_FACTOR_CODE_INVALID';

export default function TwoFactorReauthForm({
  action,
  needsSecondFactor,
  isPending,
  error = null,
  onSubmit,
  onCancel,
}) {
  const { t } = useTranslation();
  const passwordRef = useRef(null);
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState(null);
  const secondFactor = useSecondFactor();
  const { reject } = secondFactor;
  const isDisabling = action === TWO_FACTOR_ACTION.DISABLE;

  useEffect(() => {
    if (error?.code === WRONG_PASSWORD) {
      setPasswordError(t('auth.twoFactor.settings.wrongPassword'));
      passwordRef.current?.focus();
    } else if (error?.code === WRONG_CODE) {
      reject(getApiErrorSummary(t, error));
    }
    // `reject` only sets state and is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error, t]);

  function handleSubmit(event) {
    event.preventDefault();
    const answer = needsSecondFactor ? secondFactor.read() : {};
    if (password === '') {
      setPasswordError(t('auth.validation.passwordRequired'));
      passwordRef.current?.focus();
      return;
    }
    if (answer) onSubmit({ password, secondFactor: answer });
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Stack gap="4">
        <p className={text.text}>
          {t(`auth.twoFactor.settings.${action}Hint`)}
        </p>
        {error && ![WRONG_PASSWORD, WRONG_CODE].includes(error.code) && (
          <ApiErrorAlert error={error} />
        )}
        <PasswordField
          ref={passwordRef}
          name="password"
          autoComplete="current-password"
          label={t('auth.twoFactor.settings.password')}
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setPasswordError(null);
          }}
          error={passwordError ?? undefined}
          required
        />
        {needsSecondFactor && (
          <SecondFactorField
            // The hook builds exactly this component's props.
            // eslint-disable-next-line react/jsx-props-no-spreading
            {...secondFactor.fieldProps}
          />
        )}
        <Inline gap="3">
          <Button
            type="submit"
            variant={isDisabling ? 'destructive' : 'primary'}
            loading={isPending}
          >
            {t(
              isDisabling
                ? 'auth.twoFactor.settings.disable'
                : 'auth.twoFactor.continue',
            )}
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        </Inline>
      </Stack>
    </form>
  );
}

/* eslint-disable react/require-default-props -- inline ES6 defaults above */
TwoFactorReauthForm.propTypes = {
  action: PropTypes.oneOf(Object.values(TWO_FACTOR_ACTION)).isRequired,
  needsSecondFactor: PropTypes.bool.isRequired,
  isPending: PropTypes.bool.isRequired,
  error: PropTypes.shape({ code: PropTypes.string }),
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
/* eslint-enable react/require-default-props */
