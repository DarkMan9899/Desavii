/** The last entries of the audit log, signing in left out. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import useSectionHref from '../../hooks/useSectionHref.js';
import { auditActionLabel, auditTargetLabel } from '../../utils/auditLabels.js';
import AdminLink from '../shared/AdminLink.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import Timeline from '../shared/Timeline.jsx';

const PREFIX = 'admin.dashboard.recentActivity';

export default function RecentActivityPanel({ entries }) {
  const { t } = useTranslation();
  const { formatDateTime } = useAdminFormat();
  const allHref = useSectionHref()('audit-logs');

  return (
    <AdminPanel
      title={t(`${PREFIX}.heading`)}
      actions={
        allHref && <AdminLink href={allHref}>{t(`${PREFIX}.all`)}</AdminLink>
      }
      emptyText={entries.length === 0 ? t(`${PREFIX}.empty`) : undefined}
    >
      <Timeline
        entries={entries.map((entry) => ({
          id: entry.id,
          title: auditActionLabel(t, entry.action),
          time: formatDateTime(entry.created_at),
          actor: entry.actor_name ?? t(`${PREFIX}.systemActor`),
          note: (
            <RecordLink kind={entry.target_type} id={entry.target_id}>
              {auditTargetLabel(t, entry)}
            </RecordLink>
          ),
        }))}
      />
    </AdminPanel>
  );
}

RecentActivityPanel.propTypes = {
  entries: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.number.isRequired,
      action: PropTypes.string.isRequired,
      target_type: PropTypes.string.isRequired,
      target_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      created_at: PropTypes.string.isRequired,
      actor_name: PropTypes.string,
    }),
  ).isRequired,
};
