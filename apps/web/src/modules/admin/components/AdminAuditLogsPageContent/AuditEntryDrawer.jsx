/**
 * One entry of the audit history in full, and from it the two questions
 * that usually follow: what else this person did, and what else happened
 * to this record.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import { Button } from '@desavii/ui/components/primitives';
import { Drawer } from '@desavii/ui/components/feedback-overlays';
import useAdminFormat, { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import AdminPanel from '../shared/AdminPanel.jsx';
import DetailList from '../shared/DetailList.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import snapshotChanges from './snapshotChanges.js';
import styles from './AuditEntryDrawer.module.scss';

const PREFIX = 'admin.auditLogs';

export default function AuditEntryDrawer({
  entry,
  actionLabel,
  targetLabel,
  onFilter,
  onClose,
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useAdminFormat();
  const text = (key) => t(`${PREFIX}.detail.${key}`);
  const changes = snapshotChanges(
    entry.before_snapshot,
    entry.after_snapshot,
    text('hidden'),
  );
  const filterBy = (filters) => {
    onFilter(filters);
    onClose();
  };

  return (
    <Drawer
      isOpen
      onClose={onClose}
      title={actionLabel}
      closeLabel={t('common.close')}
    >
      <Stack gap="4">
        <DetailList
          items={[
            {
              label: text('actorLabel'),
              value: entry.actor_id ? (
                <RecordLink kind="user" id={entry.actor_id}>
                  {`${entry.actor_name || EMPTY_VALUE} (#${entry.actor_id})`}
                </RecordLink>
              ) : (
                t(`${PREFIX}.systemActor`)
              ),
            },
            {
              label: text('targetLabel'),
              value: (
                <RecordLink kind={entry.target_type} id={entry.target_id}>
                  {targetLabel}
                </RecordLink>
              ),
            },
            {
              label: text('timestampLabel'),
              value: formatDateTime(entry.created_at),
            },
            { label: text('ipLabel'), value: entry.ip_address },
            {
              label: text('actionCodeLabel'),
              value: <code>{entry.action}</code>,
            },
          ]}
        />
        <div className={styles.links}>
          {entry.actor_id && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => filterBy({ actorId: String(entry.actor_id) })}
            >
              {text('sameActorAction')}
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              filterBy({
                targetType: entry.target_type,
                targetId: String(entry.target_id),
              })
            }
          >
            {text('sameTargetAction')}
          </Button>
        </div>
        <AdminPanel
          title={text('changesHeading')}
          emptyText={changes.length === 0 ? text('noSnapshot') : undefined}
        >
          <dl className={styles.changes}>
            {changes.map(({ field, before, after }) => (
              <div key={field} className={styles.change}>
                <dt className={styles.field}>
                  <code>{field}</code>
                </dt>
                {entry.before_snapshot && (
                  <dd className={styles.value}>
                    <span className={styles.side}>{text('beforeLabel')}</span>
                    <span className={styles.text}>{before ?? EMPTY_VALUE}</span>
                  </dd>
                )}
                {entry.after_snapshot && (
                  <dd className={styles.value}>
                    <span className={styles.side}>{text('afterLabel')}</span>
                    <span className={styles.text}>{after ?? EMPTY_VALUE}</span>
                  </dd>
                )}
              </div>
            ))}
          </dl>
        </AdminPanel>
      </Stack>
    </Drawer>
  );
}

AuditEntryDrawer.propTypes = {
  entry: PropTypes.shape({
    actor_id: PropTypes.number,
    actor_name: PropTypes.string,
    action: PropTypes.string.isRequired,
    target_type: PropTypes.string.isRequired,
    target_id: PropTypes.number.isRequired,
    ip_address: PropTypes.string,
    created_at: PropTypes.string.isRequired,
    // eslint-disable-next-line react/forbid-prop-types -- whatever the action recorded
    before_snapshot: PropTypes.object,
    // eslint-disable-next-line react/forbid-prop-types -- whatever the action recorded
    after_snapshot: PropTypes.object,
  }).isRequired,
  actionLabel: PropTypes.string.isRequired,
  targetLabel: PropTypes.string.isRequired,
  // Narrows the list behind the drawer.
  onFilter: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
