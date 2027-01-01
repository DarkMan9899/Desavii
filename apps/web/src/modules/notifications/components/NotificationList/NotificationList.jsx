/** Notifications in a workspace, with what can be done with each. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import { useArchiveNotificationMutation } from '../../mutations/useArchiveNotificationMutation.js';
import { useDeleteNotificationMutation } from '../../mutations/useDeleteNotificationMutation.js';
import { useMarkNotificationReadMutation } from '../../mutations/useMarkNotificationReadMutation.js';
import NotificationRow from '../NotificationRow/NotificationRow.jsx';
import styles from './NotificationList.module.scss';

export default function NotificationList({
  notifications,
  audience,
  hasActions = true,
}) {
  const { t } = useTranslation();
  const runAction = useWorkspaceAction();
  const markRead = useMarkNotificationReadMutation();
  const archive = useArchiveNotificationMutation();
  const remove = useDeleteNotificationMutation();

  // The row itself changes or leaves; only a failure needs words.
  const change = (mutation, id) =>
    runAction({
      perform: () => mutation.mutateAsync(id),
      errorMessage: t('notifications.actions.error'),
    });

  return (
    <ul className={styles.rows}>
      {notifications.map((notification) => (
        <NotificationRow
          key={notification.id}
          notification={notification}
          audience={audience}
          onMarkRead={(id) => change(markRead, id)}
          onArchive={(id) => change(archive, id)}
          onDelete={(id) => change(remove, id)}
          isReadOnOpen={audience === 'customer'}
          isStackable={audience === 'customer'}
          hasActions={hasActions}
        />
      ))}
    </ul>
  );
}

NotificationList.propTypes = {
  notifications: PropTypes.arrayOf(
    PropTypes.shape({ id: PropTypes.number.isRequired }),
  ).isRequired,
  audience: PropTypes.oneOf([
    'customer',
    'partner',
    'employee',
    'manager',
    'moderator',
    'admin',
  ]).isRequired,
  hasActions: PropTypes.bool,
};
