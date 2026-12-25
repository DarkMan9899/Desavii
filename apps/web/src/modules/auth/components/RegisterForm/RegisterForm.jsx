/**
 * RegisterForm — real, working registration form wired to `POST
 * /auth/register`, mirroring `LoginForm.jsx`'s pattern. Field-level
 * validation mirrors `registerSchema` (apps/api's auth validators)
 * field-for-field per FRONTEND_ARCHITECTURE.md §15.2 (`registerFieldRules.js`),
 * including the password-strength policy (`schemas/passwordPolicy.js`).
 *
 * Auth entry cleanup: one form, two entry points, never mixed.
 *  - `variant="customer"` (navbar "Register", `/auth/register`): a
 *    customer account. Its "Log in" link keeps a safe `?redirect=`
 *    (`getSafeRedirectPath`) — e.g. a staff-invitation link
 *    (`partner/invitations/:token`) opened by someone with no account yet.
 *  - `variant="partner"` (Partner "Start", `/partner/register`): the same
 *    personal account, then on to the partner application at
 *    `/partner/apply`. Its "Log in" link keeps that intent for someone who
 *    already has an account.
 *
 * Phase 1.8 closure: submitting creates no account yet. The API sends an
 * email, `onRequested` opens the "check your email" step
 * (`RegistrationFlow`), and the destination is kept for the page the email
 * links to (`utils/registrationReturn.js`). A rejected attempt keeps every
 * value; its problems are shown translated (never the API's English
 * `message`): field problems inline on their fields, the rest in the error
 * summary, which takes focus so keyboard and screen-reader users land on it.
 */

import PropTypes from 'prop-types';
import { useForm, Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { Input } from '@desavii/ui/components/form-controls';
import { Button } from '@desavii/ui/components/primitives';
import { Stack, Inline } from '@desavii/ui/components/layout';
import PasswordField from '../../../../components/PasswordField/PasswordField.jsx';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import { useRegisterMutation } from '../../mutations/useRegisterMutation.js';
import {
  REGISTER_FIELDS,
  buildRegisterFieldRules,
  toRegistrationRequest,
} from './registerFieldRules.js';
import { describePasswordRule } from '../../schemas/passwordPolicy.js';
import useRegisterServerErrors from './useRegisterServerErrors.js';
import {
  getSafeRedirectPath,
  partnerApplicationPath,
} from '../../../../utils/authDestinations.js';
import { setRegistrationReturn } from '../../../../utils/registrationReturn.js';

const VARIANTS = ['customer', 'partner'];
const EMPTY_VALUES = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  password: '',
};

export default function RegisterForm({
  variant = 'customer',
  initialValues = undefined,
  onRequested,
}) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const [searchParams] = useSearchParams();
  const { mutateAsync, isPending, error } = useRegisterMutation();
  const loginReturn =
    variant === 'partner'
      ? partnerApplicationPath(locale)
      : getSafeRedirectPath(searchParams.get('redirect'));
  const loginPath = loginReturn
    ? `/${locale}/auth/login?redirect=${encodeURIComponent(loginReturn)}`
    : `/${locale}/auth/login`;
  const rules = buildRegisterFieldRules(t);

  const {
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({ defaultValues: { ...EMPTY_VALUES, ...initialValues } });

  const errorSummaryRef = useRegisterServerErrors(error, setError);

  async function onSubmit(values) {
    try {
      const fields = toRegistrationRequest(values);
      const { data } = await mutateAsync({ ...fields, locale });
      setRegistrationReturn(loginReturn);
      onRequested(fields, data.resend_token);
    } catch {
      // Rendered from the mutation's own `error` (summary + fields).
    }
  }

  function renderInput(name, props) {
    return (
      <Controller
        name={name}
        control={control}
        rules={rules[name]}
        render={({ field }) => (
          // React Hook Form's own documented Controller pattern
          // (FRONTEND_ARCHITECTURE.md §15.1).
          <Input
            label={t(`auth.register.${name}`)}
            error={errors[name]?.message}
            // eslint-disable-next-line react/jsx-props-no-spreading
            {...props}
            // eslint-disable-next-line react/jsx-props-no-spreading
            {...field}
          />
        )}
      />
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack gap="4">
        {error && (
          <div ref={errorSummaryRef} tabIndex={-1}>
            <ApiErrorAlert error={error} inlinePaths={REGISTER_FIELDS} />
          </div>
        )}

        <Inline gap="4" wrap>
          {renderInput('firstName', {
            autoComplete: 'given-name',
            required: true,
          })}
          {renderInput('lastName', {
            autoComplete: 'family-name',
            required: true,
          })}
        </Inline>

        {renderInput('email', {
          type: 'email',
          autoComplete: 'email',
          required: true,
        })}

        {renderInput('phone', { type: 'tel', autoComplete: 'tel' })}

        <Controller
          name="password"
          control={control}
          rules={rules.password}
          render={({ field }) => (
            <PasswordField
              autoComplete="new-password"
              label={t('auth.register.password')}
              required
              helperText={errors.password ? undefined : describePasswordRule(t)}
              error={errors.password?.message}
              // eslint-disable-next-line react/jsx-props-no-spreading
              {...field}
            />
          )}
        />

        <Button type="submit" variant="primary" fullWidth loading={isPending}>
          {t('auth.register.submit')}
        </Button>

        <p>
          {t('auth.register.haveAccount')}{' '}
          <Link to={loginPath}>{t('auth.register.loginLink')}</Link>
        </p>
      </Stack>
    </form>
  );
}

/* eslint-disable react/require-default-props -- inline ES6 default above */
RegisterForm.propTypes = {
  // Which entry point this form serves (see the file header).
  variant: PropTypes.oneOf(VARIANTS),
  // What was typed before, when someone comes back to change it.
  initialValues: PropTypes.shape({
    firstName: PropTypes.string,
    lastName: PropTypes.string,
    email: PropTypes.string,
    phone: PropTypes.string,
  }),
  // Receives the submitted fields and the token that sends the email again.
  onRequested: PropTypes.func.isRequired,
};
/* eslint-enable react/require-default-props */
