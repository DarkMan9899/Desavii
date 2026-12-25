/**
 * ConfirmRegistrationForm — opened from the registration email
 * (`auth/verify-email/:token`). The link proves the mailbox; the password
 * proves this is the person who registered, so nobody can have an account
 * opened for them by a click in someone else's email. Only submitting
 * changes anything — merely opening the link does not.
 *
 * Where the new customer goes next is decided by the route's
 * `RedirectIfAuthenticated destination="confirmed"` once the session exists.
 */

import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@desavii/ui/components/primitives';
import { Stack } from '@desavii/ui/components/layout';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import PasswordField from '../../../../components/PasswordField/PasswordField.jsx';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import { getApiErrorSummary } from '../../../../utils/apiErrorFeedback.js';
import { useConfirmRegistrationMutation } from '../../mutations/useConfirmRegistrationMutation.js';
import text from '../../styles/text.module.scss';

const WRONG_PASSWORD = 'REGISTRATION_PASSWORD_INCORRECT';
// Nothing typed here can help any more; the way on is another page.
const DEAD_END_LINKS = {
  VERIFICATION_LINK_INVALID: {
    path: 'auth/register',
    label: 'auth.verifyEmail.registerAgain',
  },
  EMAIL_ALREADY_EXISTS: {
    path: 'auth/login',
    label: 'auth.verifyEmail.logIn',
  },
};

export default function ConfirmRegistrationForm() {
  const { t } = useTranslation();
  const { locale, token } = useParams();
  const { showToast } = useToast();
  const passwordRef = useRef(null);
  const [password, setPassword] = useState('');
  const [isMissing, setIsMissing] = useState(false);
  const { mutateAsync, isPending, error } = useConfirmRegistrationMutation();
  const deadEnd = DEAD_END_LINKS[error?.code];
  const isWrongPassword = error?.code === WRONG_PASSWORD;

  async function handleSubmit(event) {
    event.preventDefault();
    setIsMissing(password === '');
    if (password !== '') {
      try {
        await mutateAsync({ token, password });
        showToast(t('auth.register.success'), { variant: 'success' });
        return;
      } catch {
        // Rendered from the mutation's own `error`.
      }
    }
    passwordRef.current?.focus();
  }

  if (deadEnd) {
    return (
      <Stack gap="4">
        <ApiErrorAlert error={error} />
        <p>
          <Link className={text.link} to={`/${locale}/${deadEnd.path}`}>
            {t(deadEnd.label)}
          </Link>
        </p>
      </Stack>
    );
  }

  let passwordError;
  if (isMissing) passwordError = t('auth.validation.passwordRequired');
  else if (isWrongPassword) passwordError = getApiErrorSummary(t, error);

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Stack gap="4">
        <p className={text.text}>{t('auth.verifyEmail.lead')}</p>
        {error && !isWrongPassword && <ApiErrorAlert error={error} />}
        <PasswordField
          ref={passwordRef}
          name="password"
          autoComplete="current-password"
          label={t('auth.login.password')}
          required
          value={password}
          error={passwordError}
          onChange={(event) => {
            setPassword(event.target.value);
            setIsMissing(false);
          }}
        />
        <Button type="submit" fullWidth loading={isPending}>
          {t('auth.register.submit')}
        </Button>
      </Stack>
    </form>
  );
}
