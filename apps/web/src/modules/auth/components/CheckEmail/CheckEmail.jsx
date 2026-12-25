/**
 * CheckEmail — what to do after registering. It says only what is certain
 * for every address: an email was sent, and it holds the instructions.
 */

import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import { Button } from '@desavii/ui/components/primitives';
import { Stack } from '@desavii/ui/components/layout';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import useCountdown from '../../hooks/useCountdown.js';
import { useResendRegistrationMutation } from '../../mutations/useResendRegistrationMutation.js';
import text from '../../styles/text.module.scss';

const RESEND_AFTER_SECONDS = 60;

export default function CheckEmail({
  email,
  resendToken,
  headingClassName,
  onChangeDetails,
}) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const headingRef = useRef(null);
  const { remaining, restart } = useCountdown(RESEND_AFTER_SECONDS);
  const { mutate, isPending, isSuccess, error } =
    useResendRegistrationMutation();

  useEffect(() => headingRef.current?.focus(), []);

  return (
    <>
      <h1 ref={headingRef} tabIndex={-1} className={headingClassName}>
        {t('auth.checkEmail.title')}
      </h1>
      <Stack gap="4">
        <p className={text.text}>{t('auth.checkEmail.body', { email })}</p>
        <p className={text.text}>{t('auth.checkEmail.help')}</p>
        <ApiErrorAlert error={error} />
        {isSuccess && (
          <Alert variant="success">{t('auth.checkEmail.resent')}</Alert>
        )}
        <Button
          variant="secondary"
          fullWidth
          disabled={remaining > 0}
          loading={isPending}
          onClick={() =>
            mutate({ resendToken, locale }, { onSuccess: restart })
          }
        >
          {remaining > 0
            ? t('auth.checkEmail.resendIn', { seconds: remaining })
            : t('auth.checkEmail.resend')}
        </Button>
        <Button variant="ghost" fullWidth onClick={() => onChangeDetails()}>
          {t('auth.checkEmail.changeDetails')}
        </Button>
      </Stack>
    </>
  );
}

CheckEmail.propTypes = {
  email: PropTypes.string.isRequired,
  resendToken: PropTypes.string.isRequired,
  headingClassName: PropTypes.string.isRequired,
  onChangeDetails: PropTypes.func.isRequired,
};
