/**
 * EmailVerificationNotice — for a signed-in account whose address is not
 * confirmed (accounts created before that was required, Phase 1.8 closure).
 * Shown where a confirmed address is needed — booking, applying as a
 * partner — and in the profile; renders nothing for everyone else. The API
 * enforces the rule (`EMAIL_NOT_VERIFIED`); this explains it beforehand.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import { Button } from '@desavii/ui/components/primitives';
import { Stack } from '@desavii/ui/components/layout';
import { useAuth } from '../../contexts/AuthContext.jsx';
import ApiErrorAlert from '../ApiErrorAlert/ApiErrorAlert.jsx';
import useRequestEmailVerification from './useRequestEmailVerification.js';
import styles from './EmailVerificationNotice.module.scss';

function UnverifiedNotice({ email }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { mutate, isPending, isSuccess, error } = useRequestEmailVerification();

  if (isSuccess) {
    return (
      <Alert variant="success">
        <p className={styles.text}>{t('auth.emailNotice.sent', { email })}</p>
      </Alert>
    );
  }
  return (
    <Stack gap="3">
      <ApiErrorAlert error={error} />
      <Alert variant="warning" title={t('auth.emailNotice.title')}>
        <Stack gap="3">
          <p className={styles.text}>{t('auth.emailNotice.body', { email })}</p>
          <div>
            <Button
              variant="secondary"
              size="sm"
              loading={isPending}
              onClick={() => mutate({ locale })}
            >
              {t('auth.emailNotice.send')}
            </Button>
          </div>
        </Stack>
      </Alert>
    </Stack>
  );
}

UnverifiedNotice.propTypes = {
  email: PropTypes.string.isRequired,
};

export default function EmailVerificationNotice() {
  const { user } = useAuth();
  if (user?.is_email_verified !== false) return null;
  return <UnverifiedNotice email={user.email} />;
}
