/** ModeratorNotificationsContent — `/:locale/moderator/notifications`. */

import { useTranslation } from 'react-i18next';
import { NotificationsPageContent } from '../../../notifications/index.js';
import useModeratorHref from '../../hooks/useModeratorHref.js';

export default function ModeratorNotificationsContent() {
  const { t } = useTranslation();
  const href = useModeratorHref();

  return (
    <NotificationsPageContent
      audience="moderator"
      breadcrumbs={[
        { label: t('moderator.nav.dashboard'), href: href() },
        {
          label: t('notifications.page.heading'),
          href: href('notifications'),
        },
      ]}
    />
  );
}
