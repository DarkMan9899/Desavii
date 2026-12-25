/**
 * SignInFlow — everything on the login page (Phase 1.8): the password, then
 * whichever second step the account needs. After an enrollment the recovery
 * codes are shown before the session opens, because the login route's guard
 * leaves the page as soon as it does.
 *
 * Changing step replaces the page's content, so focus moves with it: to the
 * new heading, or straight to the code field where typing is all there is
 * to do.
 */

import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import { SIGN_IN_STEP } from '../../constants/signInStep.js';
import useSignInFlow from '../../hooks/useSignInFlow.js';
import LoginForm from '../LoginForm/LoginForm.jsx';
import RecoveryCodesPanel from '../RecoveryCodesPanel/RecoveryCodesPanel.jsx';
import SessionNotice from '../SessionNotice/SessionNotice.jsx';
import TwoFactorEnrollment from '../TwoFactorEnrollment/TwoFactorEnrollment.jsx';
import TwoFactorVerifyForm from '../TwoFactorVerifyForm/TwoFactorVerifyForm.jsx';

const TITLE_KEYS = {
  [SIGN_IN_STEP.PASSWORD]: 'auth.login.title',
  [SIGN_IN_STEP.VERIFICATION]: 'auth.twoFactor.verifyTitle',
  [SIGN_IN_STEP.ENROLLMENT]: 'auth.twoFactor.enrollTitle',
  [SIGN_IN_STEP.RECOVERY_CODES]: 'auth.twoFactor.recoveryTitle',
};

export default function SignInFlow({ headingClassName }) {
  const { t } = useTranslation();
  const headingRef = useRef(null);
  const flow = useSignInFlow();
  const { step, challengeToken, enrollment, restartError } = flow;
  const previousStepRef = useRef(step);
  const completion = useMutation({
    mutationFn: () => enrollment.completeSignIn(),
  });

  useEffect(() => {
    if (previousStepRef.current === step) return;
    previousStepRef.current = step;
    if (step !== SIGN_IN_STEP.VERIFICATION) headingRef.current?.focus();
  }, [step]);

  return (
    <>
      <h1 ref={headingRef} tabIndex={-1} className={headingClassName}>
        {t(TITLE_KEYS[step])}
      </h1>
      {step === SIGN_IN_STEP.PASSWORD && (
        <Stack gap="4">
          {restartError ? (
            <ApiErrorAlert error={restartError} />
          ) : (
            <SessionNotice />
          )}
          <LoginForm onChallenge={flow.handleChallenge} />
        </Stack>
      )}
      {step === SIGN_IN_STEP.VERIFICATION && (
        <TwoFactorVerifyForm
          challengeToken={challengeToken}
          onRestart={flow.restart}
        />
      )}
      {step === SIGN_IN_STEP.ENROLLMENT && (
        <TwoFactorEnrollment
          challengeToken={challengeToken}
          onEnrolled={flow.handleEnrolled}
          onRestart={flow.restart}
        />
      )}
      {step === SIGN_IN_STEP.RECOVERY_CODES && (
        <Stack gap="4">
          <ApiErrorAlert error={completion.error} />
          <RecoveryCodesPanel
            codes={enrollment.recoveryCodes}
            isPending={completion.isPending}
            onContinue={() => completion.mutate()}
          />
        </Stack>
      )}
    </>
  );
}

SignInFlow.propTypes = {
  headingClassName: PropTypes.string.isRequired,
};
