/**
 * ProfilePageContent — `/:locale/account/profile`: the customer's photo,
 * name, phone and preferences. The email address is shown but not edited:
 * changing it safely needs a flow of its own (TD-098).
 */

import { useTranslation } from 'react-i18next';
import { Badge } from '@desavii/ui/components/primitives';
import AccountPage from '../../../../components/AccountPage/AccountPage.jsx';
import EmailVerificationNotice from '../../../../components/EmailVerificationNotice/EmailVerificationNotice.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import { useUpdateProfileMutation } from '../../mutations/useUpdateProfileMutation.js';
import { useUploadAvatarMutation } from '../../mutations/useUploadAvatarMutation.js';
import AvatarUploader from '../AvatarUploader/AvatarUploader.jsx';
import ProfileForm from '../ProfileForm/ProfileForm.jsx';
import styles from './ProfilePageContent.module.scss';

export default function ProfilePageContent() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const runAction = useWorkspaceAction();
  const updateProfileMutation = useUpdateProfileMutation(user.id);
  const uploadAvatarMutation = useUploadAvatarMutation(user.id);

  const saveProfile = (fields) =>
    runAction({
      perform: () => updateProfileMutation.mutateAsync(fields),
      successMessage: t('profile.form.saveSuccess'),
      errorMessage: t('profile.form.saveError'),
    });

  const uploadAvatar = (file) =>
    runAction({
      perform: () => uploadAvatarMutation.mutateAsync(file),
      successMessage: t('profile.avatar.uploadSuccess'),
      errorMessage: t('profile.avatar.uploadError'),
    });

  return (
    <AccountPage
      title={t('pages.profile.title')}
      description={t('profile.page.description')}
    >
      <EmailVerificationNotice />
      <Panel title={t('profile.sections.personalInfo')}>
        <div className={styles.person}>
          <AvatarUploader
            name={`${user.first_name} ${user.last_name}`.trim()}
            userId={String(user.id)}
            src={user.avatar_url}
            isUploading={uploadAvatarMutation.isPending}
            onUpload={uploadAvatar}
            onValidationError={(message) =>
              showToast(message, { variant: 'danger' })
            }
          />
          <ProfileForm user={user} onSave={saveProfile} />
        </div>
      </Panel>
      <Panel
        title={t('profile.sections.contact')}
        description={t('profile.contact.description')}
      >
        <p className={styles.email}>
          <span>{user.email}</span>
          <Badge
            size="sm"
            variant={user.is_email_verified ? 'success' : 'warning'}
            label={t(
              user.is_email_verified
                ? 'profile.contact.verified'
                : 'profile.contact.unverified',
            )}
          />
        </p>
      </Panel>
    </AccountPage>
  );
}
