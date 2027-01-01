/** What changed in a traveller's bookings lately, on the account's Overview. */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { useNotificationsQuery } from '../../queries/useNotificationsQuery.js';
import NotificationList from '../NotificationList/NotificationList.jsx';

const SHOWN = 4;

export default function BookingNewsPanel() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const query = useNotificationsQuery({
    status: 'all',
    category: 'BOOKING',
    limit: SHOWN,
  });
  const notifications = query.data?.pages[0].results ?? [];
  const isEmpty = notifications.length === 0;

  return (
    <Panel
      title={t('dashboard.changes.heading')}
      actions={
        <TextLink href={`/${locale}/account/notifications`}>
          {t('notifications.panel.viewAll')}
        </TextLink>
      }
      isLoading={query.isPending}
      isError={query.isError}
      onRetry={query.refetch}
      emptyText={isEmpty ? t('dashboard.changes.empty') : undefined}
      isFlush={!isEmpty}
    >
      <NotificationList
        notifications={notifications}
        audience="customer"
        hasActions={false}
      />
    </Panel>
  );
}
