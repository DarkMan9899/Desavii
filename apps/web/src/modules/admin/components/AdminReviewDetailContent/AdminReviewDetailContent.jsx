/**
 * AdminReviewDetailContent — `/:locale/admin/reviews/:id`. What the guest
 * wrote, who reported it and why, and the current decision. A review keeps
 * only its latest decision, so there is no history to show.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import useReviewModeration from '../../hooks/useReviewModeration.jsx';
import { useAdminReviewDetailQuery } from '../../queries/useAdminReviewDetailQuery.js';
import ActionButtons from '../shared/ActionButtons.jsx';
import AdminRecordFallback from '../shared/AdminRecordFallback.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import DetailColumns from '../shared/DetailColumns.jsx';
import DetailList from '../shared/DetailList.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import ReviewContentPanel from './ReviewContentPanel.jsx';
import ReviewReportsPanel from './ReviewReportsPanel.jsx';

export default function AdminReviewDetailContent() {
  const { t } = useTranslation();
  const { id } = useParams();
  const { formatDateTime } = useAdminFormat();
  const { getActions, dialog } = useReviewModeration();
  const query = useAdminReviewDetailQuery(Number(id));
  const review = query.data;
  const trail = [
    { label: t('admin.reviewModeration.heading'), path: 'reviews' },
  ];

  if (!review) {
    return (
      <AdminRecordFallback
        trail={trail}
        query={query}
        errorTitle={t('admin.reviewModeration.error.title')}
      />
    );
  }

  const userName = (userId) => t('admin.reviewDetail.userLink', { id: userId });

  return (
    <AdminPage
      title={review.title || t('admin.reviewDetail.headingFallback')}
      trail={trail}
      actions={<ActionButtons actions={getActions(review)} size="md" />}
    >
      <DetailColumns
        aside={
          <AdminPanel title={t('admin.reviewDetail.moderation')}>
            <DetailList
              items={[
                {
                  label: t('admin.reviewModeration.table.status'),
                  value: (
                    <AdminStatusBadge kind="review" status={review.status} />
                  ),
                },
                {
                  label: t('admin.reviewDetail.moderatedBy'),
                  value: review.moderated_by && (
                    <RecordLink kind="user" id={review.moderated_by}>
                      {userName(review.moderated_by)}
                    </RecordLink>
                  ),
                },
                {
                  label: t('admin.reviewDetail.moderatedAt'),
                  value: formatDateTime(review.moderated_at),
                },
                {
                  label: t('admin.reviewDetail.moderationNotes'),
                  value: review.moderation_notes,
                  isWide: true,
                },
              ]}
            />
          </AdminPanel>
        }
      >
        <ReviewContentPanel review={review} />
        <ReviewReportsPanel reports={review.reports ?? []} />
      </DetailColumns>
      {dialog}
    </AdminPage>
  );
}
