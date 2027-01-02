/** The newest notifications nobody has read yet, on a workspace's dashboard. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { useNotificationsQuery } from '../../queries/useNotificationsQuery.js';
import NotificationList from '../NotificationList/NotificationList.jsx';

const SHOWN = 4;

export default function UnreadNotificationsPanel({ audience, allHref }) {
  const { t } = useTranslation();
  const query = useNotificationsQuery({ status: 'unread', limit: SHOWN });
  const notifications = query.data?.pages[0].results ?? [];
  const isEmpty = notifications.length === 0;

  return (
    <Panel
      title={t('notifications.panel.heading')}
      actions={
        <TextLink href={allHref}>{t('notifications.panel.viewAll')}</TextLink>
      }
      isLoading={query.isPending}
      isError={query.isError}
      onRetry={query.refetch}
      emptyText={isEmpty ? t('notifications.panel.empty') : undefined}
      isFlush={!isEmpty}
    >
      <NotificationList notifications={notifications} audience={audience} />
    </Panel>
  );
}

UnreadNotificationsPanel.propTypes = {
  audience: PropTypes.oneOf([
    'partner',
    'employee',
    'manager',
    'moderator',
    'admin',
  ]).isRequired,
  // The page with every notification.
  allHref: PropTypes.string.isRequired,
};
