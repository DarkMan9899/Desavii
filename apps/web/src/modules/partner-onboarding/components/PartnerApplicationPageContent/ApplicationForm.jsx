/**
 * What a company tells about itself before it is approved. A draft needs
 * only the public name; sending it for review needs every field marked as
 * required, and says which are missing.
 */

import PropTypes from 'prop-types';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Textarea } from '@desavii/ui/components/form-controls';
import { Button } from '@desavii/ui/components/primitives';
import { Stack } from '@desavii/ui/components/layout';
import FormTextField from '../../../../components/FormTextField/FormTextField.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import useFormRefusal from '../../../../hooks/useFormRefusal.js';
import useLeaveWarning from '../../../../hooks/useLeaveWarning.js';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import {
  isEmailAddress,
  isWebAddress,
} from '../../../../utils/contactFormat.js';
import {
  APPLICATION_TEXT_LIMITS,
  REQUIRED_TO_SUBMIT,
  toFormValues,
} from '../../constants/applicationForm.js';
import useSaveApplication from '../../hooks/useSaveApplication.js';
import styles from './ApplicationForm.module.scss';

const PREFIX = 'partnerOnboarding';
const DESCRIPTION_ROWS = 5;

export default function ApplicationForm({ application = null }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const runAction = useWorkspaceAction();
  const { running, saveDraft, sendForReview } = useSaveApplication(
    application?.id,
  );
  const {
    control,
    getValues,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isDirty },
  } = useForm({ defaultValues: toFormValues(application, locale) });
  const showRefusal = useFormRefusal(setError);
  useLeaveWarning(isDirty);

  const text = (key) => t(`${PREFIX}.${key}`);
  const isEmptyOr = (isValid, message) => (value) =>
    !value.trim() || isValid(value) || message;

  async function perform(action, values, successMessage) {
    const isDone = await runAction({
      perform: () => action(values),
      successMessage,
      errorMessage: showRefusal,
    });
    if (isDone) reset(values);
  }

  const save = (values) =>
    perform(
      saveDraft,
      values,
      text(application ? 'toast.draftSaved' : 'toast.createSuccess'),
    );

  /** Marks what a review still needs; the first of it gets the cursor. */
  function markMissing(values) {
    const missing = REQUIRED_TO_SUBMIT.filter((name) => !values[name].trim());
    missing.forEach((name) =>
      setError(name, { message: text('fields.requiredToSubmit') }),
    );
    if (missing.length > 0) setFocus(missing[0]);
    return missing.length > 0;
  }

  const send = (values) =>
    !markMissing(values) &&
    perform(sendForReview, values, text('toast.submitSuccess'));

  const field = (name) => ({
    control,
    name,
    label: text(`fields.${name}Label`),
    limit: APPLICATION_TEXT_LIMITS[name],
    required: REQUIRED_TO_SUBMIT.includes(name),
  });

  /* eslint-disable react/jsx-props-no-spreading -- `field` names a field once for its label, limit and value */
  return (
    <form onSubmit={handleSubmit(save)} noValidate>
      <Stack gap="6">
        <Panel
          title={text('sections.company')}
          description={text('sections.companyHint')}
        >
          <div className={styles.fields}>
            <FormTextField
              {...field('displayName')}
              validate={(value) =>
                Boolean(value.trim()) || text('fields.displayNameRequired')
              }
            />
            <FormTextField
              {...field('legalName')}
              helperText={text('fields.legalNameHelper')}
            />
          </div>
        </Panel>

        <Panel title={text('sections.contact')}>
          <div className={styles.fields}>
            <FormTextField
              {...field('email')}
              type="email"
              validate={isEmptyOr(isEmailAddress, text('fields.emailInvalid'))}
            />
            <FormTextField {...field('phone')} type="tel" />
            <FormTextField
              {...field('website')}
              type="url"
              placeholder="https://"
              validate={isEmptyOr(isWebAddress, text('fields.websiteInvalid'))}
            />
          </div>
        </Panel>

        <Panel
          title={text('fields.descriptionLabel')}
          description={text('sections.aboutHint')}
        >
          <Controller
            name="description"
            control={control}
            rules={{
              maxLength: {
                value: APPLICATION_TEXT_LIMITS.description,
                message: t('apiErrors.issues.tooLong', {
                  maximum: APPLICATION_TEXT_LIMITS.description,
                }),
              },
            }}
            render={({ field: description }) => (
              <Textarea
                aria-label={text('fields.descriptionLabel')}
                rows={DESCRIPTION_ROWS}
                error={errors.description?.message}
                {...description}
              />
            )}
          />
        </Panel>

        <div className={styles.footer}>
          <Button
            type="submit"
            variant="secondary"
            loading={running === 'draft'}
            disabled={running === 'review'}
          >
            {text('actions.saveDraft')}
          </Button>
          <Button
            type="button"
            loading={running === 'review'}
            disabled={running === 'draft'}
            onClick={handleSubmit(send, () => markMissing(getValues()))}
          >
            {text('actions.submitForReview')}
          </Button>
        </div>
      </Stack>
    </form>
  );
  /* eslint-enable react/jsx-props-no-spreading */
}

ApplicationForm.propTypes = {
  // The one in progress (`GET /partners/applications/:id`); none yet for a
  // new company.
  application: PropTypes.shape({ id: PropTypes.number.isRequired }),
};
