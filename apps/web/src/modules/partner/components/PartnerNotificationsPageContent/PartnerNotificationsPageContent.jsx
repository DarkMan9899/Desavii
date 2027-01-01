/**
 * Notifications (`/:locale/{partner|manager}/notifications`). They are addressed to
 * the person, not to the selected company: someone who works in several
 * companies gets those of all of them here, and the page says so. What is
 * shown is kept in the address, so Back from a booking returns to it.
 */

import { useTranslation } from 'react-i18next';
import useCompanyWorkspace from '../../../../hooks/useCompanyWorkspace.js';
import { NotificationCenter } from '../../../notifications/index.js';
import PartnerPage from '../shared/PartnerPage.jsx';

const CATEGORIES = [
  'BOOKING',
  'MESSAGE',
  'REVIEW',
  'LISTING',
  'PROMOTION',
  'PAYMENT',
  'PARTNER',
  'FAVORITE',
  'ADMIN',
];

export default function PartnerNotificationsPageContent() {
  const { t } = useTranslation();
  return (
    <NotificationCenter
      page={PartnerPage}
      audience={useCompanyWorkspace()}
      description={t('partner.notifications.description')}
      searchPlaceholder={t('partner.notifications.searchPlaceholder')}
      categories={CATEGORIES}
    />
  );
}
