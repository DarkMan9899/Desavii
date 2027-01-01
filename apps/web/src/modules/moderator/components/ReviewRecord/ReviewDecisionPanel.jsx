/** Where a review stands, who decided it, and what can be decided now. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import ActionButtons from '../../../../components/workspace/ActionButtons.jsx';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { useReviewModeration } from '../../../admin/index.js';

export default function ReviewDecisionPanel({ review }) {
  const { t } = useTranslation();
  const { formatDateTime } = useWorkspaceFormat();
  const { getActions, dialog } = useReviewModeration();
  const actions = getActions(review);

  return (
    <Panel
      title={t('moderator.common.decision')}
      actions={
        actions.length > 0 && (
          <ActionButtons actions={actions} size="md" align="start" />
        )
      }
    >
      <Stack gap="4">
        {review.open_report_count > 0 && (
          <Alert
            variant="warning"
            title={t('moderator.review.openReports', {
              count: review.open_report_count,
            })}
          >
            {t('moderator.review.openReportsNote')}
          </Alert>
        )}
        <DetailList
          items={[
            {
              label: t('admin.reviewModeration.table.status'),
              value: <StatusBadge kind="review" status={review.status} />,
            },
            ...(review.moderated_at
              ? [
                  {
                    label: t('admin.reviewDetail.moderatedBy'),
                    value: review.moderated_by_name,
                  },
                  {
                    label: t('admin.reviewDetail.moderatedAt'),
                    value: formatDateTime(review.moderated_at),
                  },
                ]
              : []),
            ...(review.moderation_notes
              ? [
                  {
                    label: t('admin.reviewDetail.moderationNotes'),
                    value: review.moderation_notes,
                    isWide: true,
                  },
                ]
              : []),
          ]}
        />
      </Stack>
      {dialog}
    </Panel>
  );
}

ReviewDecisionPanel.propTypes = {
  review: PropTypes.shape({
    id: PropTypes.number.isRequired,
    status: PropTypes.string.isRequired,
    updated_at: PropTypes.string.isRequired,
    open_report_count: PropTypes.number.isRequired,
    moderated_at: PropTypes.string,
    moderated_by_name: PropTypes.string,
    moderation_notes: PropTypes.string,
  }).isRequired,
};
