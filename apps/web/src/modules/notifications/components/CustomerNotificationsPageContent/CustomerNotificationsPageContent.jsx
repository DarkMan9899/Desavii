/** `/:locale/account/notifications` — news about a traveller's own account. */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import AccountPage from '../../../../components/AccountPage/AccountPage.jsx';
import NotificationCenter from '../NotificationCenter/NotificationCenter.jsx';

// `PARTNER`: the answer to an application to work with the platform.
const CATEGORIES = ['BOOKING', 'MESSAGE', 'REVIEW', 'PARTNER', 'ADMIN'];

export default function CustomerNotificationsPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  return (
    <NotificationCenter
      page={AccountPage}
      audience="customer"
      description={t('notifications.center.description')}
      searchPlaceholder={t('notifications.center.searchPlaceholder')}
      categories={CATEGORIES}
      settingsHref={`/${locale}/account/settings`}
    />
  );
}
