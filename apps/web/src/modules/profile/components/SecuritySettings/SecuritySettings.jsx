/**
 * How the account is protected: the password, the second step of signing
 * in, and the devices signed in now. The same for everyone — in the
 * Customer Account a page of its own, in a workspace part of its account
 * page (`AccountSettings`).
 */

import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import { KeyRound, MonitorSmartphone, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import { ActiveSessions, TwoFactorSettings } from '../../../auth/index.js';
import { useChangePasswordMutation } from '../../mutations/useChangePasswordMutation.js';
import ChangePasswordForm from '../ChangePasswordForm/ChangePasswordForm.jsx';
import SettingsSection from '../SettingsSection/SettingsSection.jsx';

export default function SecuritySettings() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const changePasswordMutation = useChangePasswordMutation(user.id);

  async function handleChangePassword(values) {
    try {
      await changePasswordMutation.mutateAsync(values);
      showToast(t('profile.settings.password.success'), {
        variant: 'success',
      });
      return true;
    } catch {
      return false;
    }
  }

  return (
    <Stack gap="6">
      <SettingsSection
        icon={KeyRound}
        heading={t('profile.settings.password.heading')}
      >
        <ChangePasswordForm
          isPending={changePasswordMutation.isPending}
          error={changePasswordMutation.error}
          onSave={(values) => handleChangePassword(values)}
        />
      </SettingsSection>
      <SettingsSection
        icon={ShieldCheck}
        heading={t('auth.twoFactor.settings.heading')}
      >
        <TwoFactorSettings />
      </SettingsSection>
      <SettingsSection
        icon={MonitorSmartphone}
        heading={t('auth.sessions.heading')}
      >
        <ActiveSessions />
      </SettingsSection>
    </Stack>
  );
}
