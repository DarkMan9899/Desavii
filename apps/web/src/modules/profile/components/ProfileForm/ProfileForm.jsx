/**
 * ProfileForm — personal info + language/currency preferences, wired to
 * `PATCH /users/:id` via `useUpdateProfileMutation`. Mirrors
 * `RegisterForm.jsx`'s React Hook Form + `Controller` pattern exactly.
 * Only the fields `updateProfileSchema` actually accepts are editable
 * here — no email (immutable post-registration, no endpoint supports it)
 * and no timezone/bio (no backing columns exist, see the module README).
 */

import { useForm, Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Input, Select } from '@desavii/ui/components/form-controls';
import { Button } from '@desavii/ui/components/primitives';
import { Stack, Inline } from '@desavii/ui/components/layout';
import PropTypes from 'prop-types';
import { SUPPORTED_LOCALES } from '../../../../translations/i18n.js';
import { LANGUAGE_ID_BY_LOCALE } from '../../../listings/constants/languageIds.js';
import { CURRENCY_CODES } from '../../../listings/constants/currencies.js';
import { CURRENCY_ID_BY_CODE } from '../../constants/currencyIds.js';

// `updateProfileSchema` in the API.
const PHONE_MIN_LENGTH = 3;
const PHONE_MAX_LENGTH = 30;

const isPhoneLength = (value) =>
  value.length >= PHONE_MIN_LENGTH && value.length <= PHONE_MAX_LENGTH;

export default function ProfileForm({ user, onSave }) {
  const { t } = useTranslation();

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm({
    defaultValues: {
      firstName: user.first_name ?? '',
      lastName: user.last_name ?? '',
      phone: user.phone ?? '',
      preferredLanguageId: user.preferred_language_id ?? '',
      preferredCurrencyId: user.preferred_currency_id ?? '',
    },
  });

  const languageOptions = SUPPORTED_LOCALES.map((code) => ({
    value: LANGUAGE_ID_BY_LOCALE[code],
    label: t(`profile.form.languageOptions.${code}`),
  }));
  const currencyOptions = CURRENCY_CODES.map((code) => ({
    value: CURRENCY_ID_BY_CODE[code],
    label: t(`profile.form.currencyOptions.${code}`),
  }));

  async function onSubmit(values) {
    const isSaved = await onSave({
      firstName: values.firstName,
      lastName: values.lastName,
      // An emptied field takes the number away.
      phone: values.phone.trim() || null,
      preferredLanguageId: values.preferredLanguageId || undefined,
      preferredCurrencyId: values.preferredCurrencyId || undefined,
    });
    if (isSaved) reset(values);
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack gap="4">
        <Inline gap="4" wrap>
          <Controller
            name="firstName"
            control={control}
            rules={{ required: t('auth.validation.firstNameRequired') }}
            render={({ field }) => (
              <Input
                label={t('profile.form.firstName')}
                required
                error={errors.firstName?.message}
                // eslint-disable-next-line react/jsx-props-no-spreading
                {...field}
              />
            )}
          />
          <Controller
            name="lastName"
            control={control}
            rules={{ required: t('auth.validation.lastNameRequired') }}
            render={({ field }) => (
              <Input
                label={t('profile.form.lastName')}
                required
                error={errors.lastName?.message}
                // eslint-disable-next-line react/jsx-props-no-spreading
                {...field}
              />
            )}
          />
        </Inline>

        <Controller
          name="phone"
          control={control}
          rules={{
            validate: (value) =>
              value.trim() === '' ||
              isPhoneLength(value.trim()) ||
              t('profile.form.phoneInvalid', {
                min: PHONE_MIN_LENGTH,
                max: PHONE_MAX_LENGTH,
              }),
          }}
          render={({ field }) => (
            <Input
              type="tel"
              autoComplete="tel"
              label={t('profile.form.phone')}
              error={errors.phone?.message}
              // eslint-disable-next-line react/jsx-props-no-spreading
              {...field}
            />
          )}
        />

        <Inline gap="4" wrap>
          <Controller
            name="preferredLanguageId"
            control={control}
            render={({ field }) => (
              <Select
                label={t('profile.form.preferredLanguage')}
                options={languageOptions}
                value={field.value}
                onChange={(value) => field.onChange(value)}
                placeholder={t('profile.form.selectPlaceholder')}
              />
            )}
          />
          <Controller
            name="preferredCurrencyId"
            control={control}
            render={({ field }) => (
              <Select
                label={t('profile.form.preferredCurrency')}
                options={currencyOptions}
                value={field.value}
                onChange={(value) => field.onChange(value)}
                placeholder={t('profile.form.selectPlaceholder')}
              />
            )}
          />
        </Inline>

        <div>
          <Button
            type="submit"
            variant="primary"
            disabled={!isDirty}
            loading={isSubmitting}
          >
            {t('profile.form.save')}
          </Button>
        </div>
      </Stack>
    </form>
  );
}

ProfileForm.propTypes = {
  user: PropTypes.shape({
    first_name: PropTypes.string,
    last_name: PropTypes.string,
    phone: PropTypes.string,
    preferred_language_id: PropTypes.number,
    preferred_currency_id: PropTypes.number,
  }).isRequired,
  // Resolves to whether the changes were saved.
  onSave: PropTypes.func.isRequired,
};
