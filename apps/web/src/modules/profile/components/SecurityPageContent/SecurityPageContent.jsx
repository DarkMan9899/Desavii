/** `/:locale/account/security` — how the customer's account is protected. */

import { useTranslation } from 'react-i18next';
import AccountPage from '../../../../components/AccountPage/AccountPage.jsx';
import SecuritySettings from '../SecuritySettings/SecuritySettings.jsx';

export default function SecurityPageContent() {
  const { t } = useTranslation();
  return (
    <AccountPage
      title={t('account.nav.security')}
      description={t('profile.security.description')}
    >
      <SecuritySettings />
    </AccountPage>
  );
}
