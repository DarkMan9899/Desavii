/**
 * SettingsPageContent — `/:locale/account/settings`: which news the
 * customer gets, and what can be done with the account itself. Deleting it
 * goes through support: there is no way to do it here yet.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Card } from '@desavii/ui/components/primitives';
import AccountPage from '../../../../components/AccountPage/AccountPage.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { NotificationPreferencesSection } from '../../../notifications/index.js';

// `notificationListener.js` sends these to companies only.
const COMPANY_CATEGORIES = ['FAVORITE', 'LISTING', 'PROMOTION'];
const NONE = [];

export default function SettingsPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { partnerships } = useAuth();

  return (
    <AccountPage
      title={t('pages.settings.title')}
      description={t('profile.settings.description')}
    >
      <Card as="div" padding="lg">
        <NotificationPreferencesSection
          hiddenCategories={
            partnerships.length === 0 ? COMPANY_CATEGORIES : NONE
          }
        />
      </Card>
      <Panel
        title={t('account.nav.security')}
        description={t('profile.settings.account.securityHint')}
      >
        <TextLink href={`/${locale}/account/security`}>
          {t('profile.settings.account.openSecurity')}
        </TextLink>
      </Panel>
      <Panel
        title={t('profile.settings.account.heading')}
        description={t('profile.settings.dangerZone.deleteAccountUnavailable')}
      >
        <TextLink href={`/${locale}/account/support`}>
          {t('profile.settings.account.contactSupport')}
        </TextLink>
      </Panel>
    </AccountPage>
  );
}
