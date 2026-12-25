/**
 * SettingsPageContent — `/:locale/account/settings`. Password, two-factor
 * authentication and active sessions (both owned by the `auth` module,
 * Phase 1.8), notification preferences (the `notifications` module's own
 * section) and a Danger Zone (account deletion, honestly not available
 * yet). Every signed-in user has this page, whatever their role.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Section, Stack } from '@desavii/ui/components/layout';
import { Card } from '@desavii/ui/components/primitives';
import { KeyRound, MonitorSmartphone, ShieldCheck } from 'lucide-react';
import PageHeader from '../../../../components/PageHeader/PageHeader.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import { ActiveSessions, TwoFactorSettings } from '../../../auth/index.js';
import { NotificationPreferencesSection } from '../../../notifications/index.js';
import { useChangePasswordMutation } from '../../mutations/useChangePasswordMutation.js';
import ChangePasswordForm from '../ChangePasswordForm/ChangePasswordForm.jsx';
import DangerZone from '../DangerZone/DangerZone.jsx';
import SettingsSection from '../SettingsSection/SettingsSection.jsx';
import styles from './SettingsPageContent.module.scss';

export default function SettingsPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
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
    <Section spacing="default">
      <PageHeader
        title={t('pages.settings.title')}
        breadcrumbs={[
          { label: t('nav.account'), href: `/${locale}/account` },
          {
            label: t('pages.settings.title'),
            href: `/${locale}/account/settings`,
          },
        ]}
      />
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
        <Card as="div" padding="lg">
          <NotificationPreferencesSection />
        </Card>
        <Card as="div" padding="lg" className={styles.dangerZoneCard}>
          <DangerZone />
        </Card>
      </Stack>
    </Section>
  );
}
