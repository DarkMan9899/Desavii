/**
 * Who reported a review and why, and whether a decision has answered the
 * report, for the Admin and the Moderator Workspace. A report's reason is
 * translated from its code: the `reason_name` the API also returns is
 * English only.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Badge } from '@desavii/ui/components/primitives';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import AdminPanel from '../shared/AdminPanel.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import Timeline from '../shared/Timeline.jsx';

export default function ReviewReportsPanel({ reports }) {
  const { t } = useTranslation();
  const { formatDateTime } = useAdminFormat();

  return (
    <AdminPanel
      title={t('admin.reviewDetail.reports.heading')}
      emptyText={
        reports.length === 0 ? t('admin.reviewDetail.reports.empty') : undefined
      }
    >
      <Timeline
        entries={reports.map((report) => ({
          id: report.id,
          title: (
            <>
              {t(`admin.reviewModeration.reportReason.${report.reason}`, {
                defaultValue: report.reason,
              })}
              <Badge
                size="sm"
                variant={report.resolved_at ? 'neutral' : 'warning'}
                label={t(
                  report.resolved_at
                    ? 'moderator.review.reportAnswered'
                    : 'moderator.review.reportOpen',
                )}
              />
            </>
          ),
          time: formatDateTime(report.created_at),
          actor: (
            <RecordLink kind="user" id={report.reporter_user_id}>
              {t('admin.reviewDetail.userLink', {
                id: report.reporter_user_id,
              })}
            </RecordLink>
          ),
          note: report.details,
        }))}
      />
    </AdminPanel>
  );
}

ReviewReportsPanel.propTypes = {
  reports: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.number.isRequired,
      reason: PropTypes.string.isRequired,
      reporter_user_id: PropTypes.number,
      details: PropTypes.string,
      created_at: PropTypes.string,
      resolved_at: PropTypes.string,
    }),
  ).isRequired,
};
