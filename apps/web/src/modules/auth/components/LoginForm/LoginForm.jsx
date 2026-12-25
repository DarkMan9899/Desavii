/**
 * LoginForm — the module's real, working login form
 * (FRONTEND_ARCHITECTURE.md §15.1: React Hook Form + `Controller`
 * wrapping the platform's controlled `ui/` `Input`). Connects to the
 * real `POST /auth/login` endpoint via `useLoginMutation`.
 *
 * Post-login destination (D07, Phase 1.1): this form only signs in. The
 * login route's `RedirectIfAuthenticated destination="login"` guard sees
 * the hydrated session on the next render and makes the one and only
 * navigation — back to the page that sent the user here (`?redirect=`,
 * set by `RequireAuth`) when it is a safe in-app path they may open, in
 * the language they are using now, otherwise the public homepage
 * (`resolvePostLoginPath` in `authDestinations.js`). A role never picks
 * the destination on its own. Navigating here as well used to move the
 * user twice per login, with a form and a guard that could disagree.
 *
 * A failed login stays on this URL, so the intended destination is still
 * in `?redirect=` for the next attempt. The "Sign up" link keeps the
 * visitor's intent: someone sent here on the way to the partner
 * application goes to partner registration; any other return target rides
 * along to customer registration.
 *
 * Phase 1.8: a correct password may not be enough. `onChallenge` receives
 * the step the account still needs (`SignInFlow`); no session exists yet, so
 * the guard stays on this page. An account whose registration email was not
 * confirmed does not exist yet; the API answers as for any unknown address,
 * so the hint about it follows every refused password.
 */

import PropTypes from 'prop-types';
import { useForm, Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { Input } from '@desavii/ui/components/form-controls';
import { Button } from '@desavii/ui/components/primitives';
import { Stack } from '@desavii/ui/components/layout';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import PasswordField from '../../../../components/PasswordField/PasswordField.jsx';
import text from '../../styles/text.module.scss';
import { useLoginMutation } from '../../mutations/useLoginMutation.js';
import {
  getSafeRedirectPath,
  partnerApplicationPath,
} from '../../../../utils/authDestinations.js';

export default function LoginForm({ onChallenge = undefined }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const [searchParams] = useSearchParams();
  const { mutateAsync, isPending, error } = useLoginMutation();
  const safeRedirect = getSafeRedirectPath(searchParams.get('redirect'));
  let registerPath = `/${locale}/auth/register`;
  if (safeRedirect === partnerApplicationPath(locale)) {
    registerPath = `/${locale}/partner/register`;
  } else if (safeRedirect) {
    registerPath += `?redirect=${encodeURIComponent(safeRedirect)}`;
  }

  const {
    control,
    handleSubmit,
    setFocus,
    formState: { errors },
  } = useForm({ defaultValues: { email: '', password: '' } });

  async function onSubmit(values) {
    try {
      const result = await mutateAsync(values);
      if (result?.challenge) onChallenge?.(result.challenge);
    } catch {
      // Surfaced below via the mutation's `error` state — no further
      // action needed here (FRONTEND_ARCHITECTURE.md §15.3's server-error
      // path doesn't apply to login: 401 on bad credentials isn't a
      // per-field VALIDATION_FAILED response, it's a single top-level
      // failure). The submit button, disabled meanwhile, has lost the
      // keyboard focus: put it where the next attempt starts (TD-050).
      setFocus('password');
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack gap="4">
        <ApiErrorAlert error={error} />
        {error?.code === 'INVALID_CREDENTIALS' && (
          <p className={text.text}>{t('auth.login.unconfirmedHint')}</p>
        )}

        <Controller
          name="email"
          control={control}
          rules={{
            required: t('auth.validation.emailRequired'),
            pattern: {
              value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
              message: t('auth.validation.emailInvalid'),
            },
          }}
          render={({ field }) => (
            // React Hook Form's own documented Controller pattern
            // (FRONTEND_ARCHITECTURE.md §15.1) — `field` is the
            // value/onChange/onBlur/name/ref bundle this control needs.
            <Input
              type="email"
              autoComplete="email"
              label={t('auth.login.email')}
              required
              error={errors.email?.message}
              // eslint-disable-next-line react/jsx-props-no-spreading
              {...field}
            />
          )}
        />

        <Controller
          name="password"
          control={control}
          rules={{ required: t('auth.validation.passwordRequired') }}
          render={({ field }) => (
            <PasswordField
              autoComplete="current-password"
              label={t('auth.login.password')}
              required
              error={errors.password?.message}
              // eslint-disable-next-line react/jsx-props-no-spreading
              {...field}
            />
          )}
        />

        <p>
          <Link to={`/${locale}/auth/forgot-password`}>
            {t('auth.login.forgotPasswordLink')}
          </Link>
        </p>

        <Button type="submit" variant="primary" fullWidth loading={isPending}>
          {t('auth.login.submit')}
        </Button>

        <p>
          {t('auth.login.noAccount')}{' '}
          <Link to={registerPath}>{t('auth.login.registerLink')}</Link>
        </p>
      </Stack>
    </form>
  );
}

/* eslint-disable react/require-default-props -- inline ES6 default above */
LoginForm.propTypes = {
  onChallenge: PropTypes.func,
};
/* eslint-enable react/require-default-props */
