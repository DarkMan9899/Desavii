/**
 * The company's public details, for those who may change them. A refusal
 * by the server is shown next to the field it concerns.
 */

import PropTypes from 'prop-types';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import { Stack } from '@desavii/ui/components/layout';
import FormTextField from '../../../../components/FormTextField/FormTextField.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import useFormRefusal from '../../../../hooks/useFormRefusal.js';
import CompanyDescriptionField from '../../../../components/CompanyDescriptionField/CompanyDescriptionField.jsx';
import useLeaveWarning from '../../../../hooks/useLeaveWarning.js';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import {
  isEmailAddress,
  isWebAddress,
} from '../../../../utils/contactFormat.js';
import {
  PROFILE_TEXT_LIMITS,
  SOCIAL_PLATFORMS,
  toFormValues,
  toProfileChanges,
} from './profileForm.js';
import styles from './CompanyProfileForm.module.scss';

const PREFIX = 'partner.profile';

export default function CompanyProfileForm({ profile, onSave, isSaving }) {
  const { t } = useTranslation();
  const runAction = useWorkspaceAction();
  const {
    control,
    handleSubmit,
    reset,
    setError,
    formState: { isDirty, defaultValues: saved },
  } = useForm({ defaultValues: toFormValues(profile) });
  const showRefusal = useFormRefusal(setError);
  useLeaveWarning(isDirty);

  const isEmailOrEmpty = (value) =>
    !value.trim() ||
    isEmailAddress(value) ||
    t(`${PREFIX}.validation.emailInvalid`);
  const isWebAddressOrEmpty = (value) =>
    !value.trim() ||
    isWebAddress(value) ||
    t(`${PREFIX}.validation.websiteInvalid`);

  async function save(values) {
    const isDone = await runAction({
      perform: () => onSave(toProfileChanges(values, saved)),
      successMessage: t(`${PREFIX}.saveSuccess`),
      errorMessage: showRefusal,
    });
    if (isDone) reset(values);
  }

  const field = (name, label, limit) => ({ control, name, label, limit });
  const webAddress = {
    type: 'url',
    placeholder: 'https://',
    validate: isWebAddressOrEmpty,
  };

  /* eslint-disable react/jsx-props-no-spreading -- `field` names a field once for its label, limit and value */
  return (
    <form onSubmit={handleSubmit(save)} noValidate>
      <Stack gap="6">
        <Panel
          title={t(`${PREFIX}.sections.identity`)}
          description={t(`${PREFIX}.sections.identityHint`)}
        >
          <div className={styles.fields}>
            <div className={styles.wide}>
              <FormTextField
                {...field(
                  'displayName',
                  t(`${PREFIX}.fields.displayNameLabel`),
                  PROFILE_TEXT_LIMITS.displayName,
                )}
                required
                validate={(value) =>
                  Boolean(value.trim()) ||
                  t(`${PREFIX}.validation.displayNameRequired`)
                }
              />
            </div>
            <FormTextField
              {...field(
                'email',
                t(`${PREFIX}.fields.emailLabel`),
                PROFILE_TEXT_LIMITS.email,
              )}
              type="email"
              validate={isEmailOrEmpty}
            />
            <FormTextField
              {...field(
                'phone',
                t(`${PREFIX}.fields.phoneLabel`),
                PROFILE_TEXT_LIMITS.phone,
              )}
              type="tel"
            />
            <div className={styles.wide}>
              <FormTextField
                {...field(
                  'website',
                  t(`${PREFIX}.fields.websiteLabel`),
                  PROFILE_TEXT_LIMITS.address,
                )}
                {...webAddress}
              />
            </div>
          </div>
        </Panel>

        <Panel title={t(`${PREFIX}.fields.descriptionLabel`)}>
          <CompanyDescriptionField control={control} />
        </Panel>

        <Panel
          title={t(`${PREFIX}.sections.social`)}
          description={t(`${PREFIX}.sections.socialHint`)}
        >
          <div className={styles.fields}>
            {SOCIAL_PLATFORMS.map((platform) => (
              <FormTextField
                key={platform}
                {...field(
                  `socialLinks.${platform}`,
                  t(`${PREFIX}.social.${platform}`),
                  PROFILE_TEXT_LIMITS.address,
                )}
                {...webAddress}
              />
            ))}
          </div>
        </Panel>

        <div className={styles.footer}>
          <p className={styles.state} role="status">
            {isDirty && t(`${PREFIX}.unsaved`)}
          </p>
          <Button type="submit" loading={isSaving} disabled={!isDirty}>
            {t(`${PREFIX}.saveAction`)}
          </Button>
        </div>
      </Stack>
    </form>
  );
  /* eslint-enable react/jsx-props-no-spreading */
}

CompanyProfileForm.propTypes = {
  // eslint-disable-next-line react/forbid-prop-types -- the company as the API returns it
  profile: PropTypes.object.isRequired,
  // Given what `toProfileChanges` returns.
  onSave: PropTypes.func.isRequired,
  isSaving: PropTypes.bool.isRequired,
};
