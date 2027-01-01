/**
 * The message to the platform's own team: on the public contact page with
 * the sender's name and address to fill in, in the Customer Account with
 * those of the account.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useForm, Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Input, Select, Textarea } from '@desavii/ui/components/form-controls';
import { Button } from '@desavii/ui/components/primitives';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import { Stack } from '@desavii/ui/components/layout';
import { useSubmitContactInquiryMutation } from '../../mutations/useSubmitContactInquiryMutation.js';
import styles from './ContactInquiryForm.module.scss';

const MESSAGE_MAX_LENGTH = 5000;
const INQUIRY_TYPE_CODES = [
  'GENERAL',
  'BOOKING_SUPPORT',
  'PARTNER_BUSINESS',
  'TECHNICAL',
];

export default function ContactInquiryForm({
  sender = undefined,
  initialType = 'GENERAL',
}) {
  const { t } = useTranslation();
  const [sentToEmail, setSentToEmail] = useState(null);
  const { mutateAsync, isPending, isError } = useSubmitContactInquiryMutation();

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    defaultValues: {
      inquiryType: initialType,
      name: sender?.name ?? '',
      email: sender?.email ?? '',
      subject: '',
      message: '',
    },
  });

  const inquiryTypeOptions = INQUIRY_TYPE_CODES.map((code) => ({
    value: code,
    label: t(`contact.inquiryTypes.${code}`),
  }));

  async function onSubmit(values) {
    try {
      await mutateAsync(values);
      setSentToEmail(values.email);
      reset();
    } catch {
      // Surfaced below via the mutation's `isError` state; the typed
      // values are deliberately left in place (spec §28).
    }
  }

  if (sentToEmail) {
    return (
      <Stack gap="3">
        <Alert variant="success" title={t('cms.contact.form.successTitle')}>
          {t('cms.contact.form.successBody', { email: sentToEmail })}
        </Alert>
        <Button
          type="button"
          variant="secondary"
          onClick={() => setSentToEmail(null)}
        >
          {t('cms.contact.form.sendAnotherAction')}
        </Button>
      </Stack>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack gap="4">
        {isError && (
          <Alert variant="danger" title={t('cms.contact.form.errorTitle')}>
            {t('cms.contact.form.errorBody')}
          </Alert>
        )}

        {!sender && (
          <>
            <Controller
              name="name"
              control={control}
              rules={{
                required: t('cms.contact.form.validation.nameRequired'),
              }}
              render={({ field }) => (
                <Input
                  label={t('cms.contact.form.nameLabel')}
                  required
                  error={errors.name?.message}
                  // eslint-disable-next-line react/jsx-props-no-spreading
                  {...field}
                />
              )}
            />

            <Controller
              name="email"
              control={control}
              rules={{
                required: t('cms.contact.form.validation.emailRequired'),
                pattern: {
                  value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                  message: t('cms.contact.form.validation.emailInvalid'),
                },
              }}
              render={({ field }) => (
                <Input
                  type="email"
                  label={t('cms.contact.form.emailLabel')}
                  required
                  error={errors.email?.message}
                  // eslint-disable-next-line react/jsx-props-no-spreading
                  {...field}
                />
              )}
            />
          </>
        )}

        <Controller
          name="inquiryType"
          control={control}
          render={({ field }) => (
            <Select
              label={t('cms.contact.form.inquiryTypeLabel')}
              options={inquiryTypeOptions}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />

        <Controller
          name="subject"
          control={control}
          rules={{
            required: t('cms.contact.form.validation.subjectRequired'),
          }}
          render={({ field }) => (
            <Input
              label={t('cms.contact.form.subjectLabel')}
              required
              error={errors.subject?.message}
              // eslint-disable-next-line react/jsx-props-no-spreading
              {...field}
            />
          )}
        />

        <Controller
          name="message"
          control={control}
          rules={{
            required: t('cms.contact.form.validation.messageRequired'),
            maxLength: {
              value: MESSAGE_MAX_LENGTH,
              message: t('cms.contact.form.validation.messageTooLong', {
                max: MESSAGE_MAX_LENGTH,
              }),
            },
          }}
          render={({ field }) => (
            <Textarea
              label={t('cms.contact.form.messageLabel')}
              required
              rows={6}
              error={errors.message?.message}
              // eslint-disable-next-line react/jsx-props-no-spreading
              {...field}
            />
          )}
        />

        <Button type="submit" variant="primary" loading={isPending}>
          {isPending
            ? t('cms.contact.form.submitting')
            : t('cms.contact.form.submitAction')}
        </Button>

        <p className={styles.responseNote}>
          {t('cms.contact.form.responseNote')}
        </p>
      </Stack>
    </form>
  );
}

ContactInquiryForm.propTypes = {
  // Who writes, when the site knows; asked for otherwise.
  sender: PropTypes.shape({
    name: PropTypes.string.isRequired,
    email: PropTypes.string.isRequired,
  }),
  initialType: PropTypes.oneOf(INQUIRY_TYPE_CODES),
};
