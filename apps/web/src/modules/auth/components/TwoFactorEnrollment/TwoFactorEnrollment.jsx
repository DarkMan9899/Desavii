/**
 * TwoFactorEnrollment — the login step for an account whose role requires
 * two-factor authentication and has none yet: first the operator's setup
 * code, then the authenticator app. Until it is finished there is no
 * session; the challenge token allows this step only.
 */

import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import { Stack } from '@desavii/ui/components/layout';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import { getApiErrorSummary } from '../../../../utils/apiErrorFeedback.js';
import { isChallengeOver } from '../../constants/signInStep.js';
import { useEnrollmentQuery } from '../../queries/useEnrollmentQuery.js';
import { useConfirmEnrollmentMutation } from '../../mutations/useConfirmEnrollmentMutation.js';
import AuthenticatorSetup from '../AuthenticatorSetup/AuthenticatorSetup.jsx';
import SetupCodeForm from './SetupCodeForm.jsx';
import text from '../../styles/text.module.scss';

const WRONG_SETUP_CODE = 'TWO_FACTOR_SETUP_CODE_INVALID';
const NOT_SUBMITTED = { setupCode: null, attempt: 0 };

export default function TwoFactorEnrollment({
  challengeToken,
  onEnrolled,
  onRestart,
}) {
  const { t } = useTranslation();
  const [submission, setSubmission] = useState(NOT_SUBMITTED);
  const enrollment = useEnrollmentQuery({ challengeToken, ...submission });
  const { mutateAsync, isPending, error } = useConfirmEnrollmentMutation();
  const isWrongSetupCode = enrollment.error?.code === WRONG_SETUP_CODE;

  useEffect(() => {
    if (isChallengeOver(enrollment.error)) onRestart(enrollment.error);
  }, [enrollment.error, onRestart]);

  function submitSetupCode(setupCode) {
    setSubmission(({ attempt }) => ({ setupCode, attempt: attempt + 1 }));
  }

  async function handleConfirm(code) {
    try {
      onEnrolled(await mutateAsync({ challengeToken, code }));
      return true;
    } catch (failure) {
      if (isChallengeOver(failure)) onRestart(failure);
      return false;
    }
  }

  return (
    <Stack gap="4">
      {enrollment.data ? (
        <>
          <p className={text.text}>{t('auth.twoFactor.enrollReason')}</p>
          <AuthenticatorSetup
            secret={enrollment.data.secret}
            otpauthUri={enrollment.data.otpauth_uri}
            isPending={isPending}
            codeError={error && getApiErrorSummary(t, error)}
            onConfirm={(code) => handleConfirm(code)}
          />
        </>
      ) : (
        <>
          {enrollment.isError && !isWrongSetupCode && (
            <ApiErrorAlert error={enrollment.error} />
          )}
          <SetupCodeForm
            isPending={enrollment.isFetching}
            codeError={
              isWrongSetupCode ? getApiErrorSummary(t, enrollment.error) : null
            }
            onSubmit={(setupCode) => submitSetupCode(setupCode)}
          />
        </>
      )}
      <Button variant="ghost" fullWidth onClick={() => onRestart()}>
        {t('auth.twoFactor.startOver')}
      </Button>
    </Stack>
  );
}

TwoFactorEnrollment.propTypes = {
  challengeToken: PropTypes.string.isRequired,
  onEnrolled: PropTypes.func.isRequired,
  onRestart: PropTypes.func.isRequired,
};
